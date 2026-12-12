import type { Subscription } from './types.ts'

type Row = Pick<Subscription, 'id' | 'position'>
type Change = Row & { previousPosition: number }
const GAP = 1024

export function appendPosition(maximum: number): number {
  if (!Number.isSafeInteger(maximum) || maximum < -1 || maximum >= Number.MAX_SAFE_INTEGER) {
    throw new Error('Invalid or exhausted subscription order')
  }
  const suffix = crypto.getRandomValues(new Uint16Array(1))[0]!
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(maximum + GAP, Date.now() * 1000) + suffix)
}

// The client sends its pre-drag order, never trusted positions. Reject stale snapshots.
export function planMove(rows: Row[], expected: string[], from: number, to: number): Change[] | null {
  if (
    expected.length !== rows.length ||
    rows.some((row, i) => row.id !== expected[i]) ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    !rows[from] ||
    !rows[to]
  )
    return null
  if (from === to) return []

  const ordered = rows.slice()
  const [moved] = ordered.splice(from, 1)
  ordered.splice(to, 0, moved!)

  // Try a single midpoint first. In dense legacy lists, look for the closest
  // free integer on either side before expanding the write window.
  function fit(first: number, last: number): Change[] | undefined {
    const lower = ordered[first - 1]?.position ?? -1
    const upper = ordered[last + 1]?.position ?? Number.MAX_SAFE_INTEGER
    const count = last - first + 1
    if (upper - lower <= count) return
    const step = Math.min(GAP, Math.floor((upper - lower) / (count + 1)))
    const changes: Change[] = []
    for (let i = first; i <= last; i++) {
      const row = ordered[i]!
      const position = lower + step * (i - first + 1)
      if (position !== row.position) changes.push({ id: row.id, position, previousPosition: row.position })
    }
    return changes
  }

  for (let distance = 0; distance < ordered.length; distance++) {
    const left = to - distance >= 0 && fit(to - distance, to)
    if (left) return left
    const right = distance > 0 && to + distance < ordered.length && fit(to, to + distance)
    if (right) return right
  }
  // Tied legacy values can require space on both sides.
  return fit(0, ordered.length - 1) ?? null
}

type Write = (id: string, position: number) => Promise<unknown>
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export async function persistPositions(changes: Change[], write: Write, wait = delay) {
  let first = true
  async function update(id: string, position: number) {
    if (!first) await wait(350)
    first = false
    for (let attempt = 0; ; attempt++) {
      try {
        await write(id, position)
        return
      } catch (error) {
        if (attempt >= 3 || !(error && typeof error === 'object' && 'status' in error && error.status === 429))
          throw error
        await wait(500 * 2 ** attempt)
      }
    }
  }

  const written: Change[] = []
  try {
    for (const change of changes) {
      await update(change.id, change.position)
      written.push(change)
    }
  } catch (error) {
    for (const change of written.reverse()) {
      try {
        await update(change.id, change.previousPosition)
      } catch {
        console.error('Failed to restore subscription position', { pageId: change.id })
      }
    }
    throw error
  }
}
