import assert from 'node:assert/strict'
import test from 'node:test'
import { appendPosition, persistPositions, planMove } from '../lib/subscription-order.ts'
import { OrderedIdsSchema } from '../lib/validation/subscription.ts'

function rowsAt(positions: number[]) {
  return positions.map((position, i) => ({ id: String(i).padStart(3, '0'), position }))
}

test('appending leaves space and never returns an unsafe or non-increasing value', () => {
  const first = appendPosition(-1)
  const next = appendPosition(first)
  assert.ok(first > 0 && next - first >= 1024 && Number.isSafeInteger(next))
  assert.equal(appendPosition(Number.MAX_SAFE_INTEGER - 1), Number.MAX_SAFE_INTEGER)
  for (const invalid of [Number.MAX_SAFE_INTEGER, NaN, 0.3, -2]) assert.throws(() => appendPosition(invalid))
})

test('one move in a sparse 100-item list makes a single write with no trailing delay', async () => {
  const rows = rowsAt(Array.from({ length: 100 }, (_, i) => (i + 1) * 1024))
  const changes = planMove(
    rows,
    rows.map((row) => row.id),
    99,
    1
  )!
  const writes: [string, number][] = []
  await persistPositions(
    changes,
    async (id, value) => writes.push([id, value]),
    async () => assert.fail('unexpected delay')
  )
  assert.deepEqual(writes, [['099', 1536]])
})

test('dense neighbors are adjusted only as far as the nearest available gap', () => {
  const rows = rowsAt([0, 1, 2, 10, 20])
  const changes = planMove(
    rows,
    rows.map((row) => row.id),
    4,
    2
  )!
  assert.deepEqual(
    changes.map((change) => change.id),
    ['004', '002']
  )
})

test('every move reloads in the intended order across dense, tied, sparse and boundary positions', () => {
  for (const positions of [
    [0, 1, 2, 3, 4],
    [0, 0, 0, 0, 0],
    [0, 1, 1, 1, 20],
    [400, 500, 800, 802, 900],
    [0, 0, 1, Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER]
  ]) {
    const rows = rowsAt(positions)
    const ids = rows.map((row) => row.id)
    for (let from = 0; from < rows.length; from++) {
      for (let to = 0; to < rows.length; to++) {
        const expected = [...ids]
        expected.splice(to, 0, ...expected.splice(from, 1))
        const changes = planMove(rows, ids, from, to)!
        const updated = new Map(changes.map((c) => [c.id, c.position]))
        const reloaded = rows.map((row) => ({ ...row, position: updated.get(row.id) ?? row.position }))
        assert.ok(reloaded.every((row) => Number.isSafeInteger(row.position) && row.position >= 0))
        reloaded.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
        assert.deepEqual(
          reloaded.map((row) => row.id),
          expected
        )
      }
    }
    assert.deepEqual(rows, rowsAt(positions))
  }
})

test('rejects stale, incomplete, duplicated or invalid drag inputs before writing', () => {
  const rows = rowsAt([10, 20])
  const ids = rows.map((row) => row.id)
  assert.equal(planMove(rows, [...ids].reverse(), 1, 0), null)
  assert.equal(planMove(rows, ids.slice(1), 1, 0), null)
  assert.equal(planMove(rows, ids, 0, 2), null)
  assert.equal(planMove(rows, ids, 0.5, 1), null)
  assert.deepEqual(planMove(rows, ids, 1, 1), [])
  const id = '123e4567-e89b-42d3-a456-426614174000'
  assert.equal(OrderedIdsSchema.safeParse([id, id]).success, false)
})

const changes = rowsAt([100, 200, 300]).map((row) => ({ ...row, previousPosition: row.position / 10 }))

test('rate limits are retried with backoff and ordinary writes are spaced', async () => {
  const waits: number[] = []
  let attempts = 0
  await persistPositions(
    changes.slice(0, 2),
    async () => {
      if (++attempts <= 2) throw { status: 429 }
    },
    async (ms) => {
      waits.push(ms)
    }
  )
  assert.equal(attempts, 4)
  assert.deepEqual(waits, [500, 1000, 350])
})

test('exhausted retries roll back confirmed writes in reverse order', async () => {
  const writes: number[] = []
  const error = Object.assign(new Error('rate limit'), { status: 429 })
  await assert.rejects(
    persistPositions(
      changes,
      async (_, position) => {
        writes.push(position)
        if (position === 300) throw error
      },
      async () => {}
    ),
    error
  )
  assert.deepEqual(writes, [100, 200, 300, 300, 300, 300, 20, 10])
})

test('a failed restore does not prevent other restores or mask the original error', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const writes: number[] = []
  await assert.rejects(
    persistPositions(
      changes,
      async (_, position) => {
        writes.push(position)
        if (position === 300) throw new Error('write failed')
        if (position === 20) throw new Error('restore failed')
      },
      async () => {}
    ),
    /write failed/
  )
  assert.deepEqual(writes, [100, 200, 300, 20, 10])
  assert.equal(log.mock.callCount(), 1)
})
