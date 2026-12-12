import assert from 'node:assert/strict'
import test from 'node:test'
import type { NotionConfig } from '../lib/notion.ts'
import {
  createNotionSubscription,
  fetchSubscriptions,
  parseSubscription,
  retrieveOwnedPage
} from '../lib/notion-subscriptions.ts'
import type { SubscriptionFormData } from '../lib/types.ts'

const db = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const form: SubscriptionFormData = {
  name: 'Example',
  price: 15,
  currency: 'CNY',
  cycle: 'monthly',
  startDate: '2026-01-31',
  icon: '',
  description: '',
  category: 'Other',
  color: '#6366f1'
}

function page(n: number, position: number, databaseId = db) {
  return {
    object: 'page',
    id: `123e4567-e89b-42d3-a456-${String(n).padStart(12, '0')}`,
    created_time: '2026-01-31T00:00:00Z',
    parent: { type: 'database_id', database_id: databaseId },
    properties: {
      Name: { type: 'title', title: [{ plain_text: 'Ex' }, { plain_text: 'ample' }] },
      Price: { type: 'number', number: form.price },
      StartDate: { type: 'date', date: { start: form.startDate } },
      Category: { type: 'select', select: { name: 'Other' } },
      Position: { type: 'number', number: position }
    }
  }
}

function fixture(client: object): NotionConfig {
  return { databaseId: db.replaceAll('-', '').toUpperCase(), client: client as NotionConfig['client'] }
}

test('creating a subscription queries only the largest position and appends one page', async () => {
  for (const last of [undefined, page(1, 3_000_000_000_000_000)]) {
    let queries = 0,
      writes = 0
    const config = fixture({
      request: async ({ body }: { body: unknown }) => {
        queries++
        assert.deepEqual(body, {
          page_size: 1,
          filter: { property: 'Position', number: { is_not_empty: true } },
          sorts: [{ property: 'Position', direction: 'descending' }]
        })
        return { results: last ? [last] : [], has_more: !!last, next_cursor: 'unused' }
      },
      pages: {
        create: async ({
          parent,
          properties
        }: {
          parent: unknown
          properties: { Position: { number: number }; StartDate: unknown }
        }) => {
          writes++
          assert.deepEqual(parent, { database_id: config.databaseId })
          assert.ok(properties.Position.number > (last?.properties.Position.number ?? -1))
          assert.deepEqual(properties.StartDate, { date: { start: form.startDate } })
        }
      }
    })
    await createNotionSubscription(config, form)
    assert.deepEqual([queries, writes], [1, 1])
  }
})

test('list and detail share decoding, follow cursors and skip foreign, partial or invalid pages', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const invalid = page(3, 0)
  invalid.properties.Price.number = -1
  const valid = page(1, 10)
  const other = page(2, 0)
  const cursors: (string | undefined)[] = []
  const config = fixture({
    request: async ({ body }: { body: { start_cursor?: string } }) => {
      cursors.push(body.start_cursor)
      return body.start_cursor
        ? { results: [other, invalid], has_more: false }
        : { results: [valid, page(4, 0, 'foreign'), { object: 'page' }], has_more: true, next_cursor: 'second' }
    },
    pages: { retrieve: async () => valid }
  })
  const subscriptions = await fetchSubscriptions(config)
  assert.deepEqual(cursors, [undefined, 'second'])
  assert.deepEqual(
    subscriptions.map((sub) => sub.id),
    [other.id, valid.id]
  )
  const detail = await retrieveOwnedPage(config, valid.id)
  assert.ok(detail)
  assert.deepEqual(subscriptions[1], parseSubscription(detail))
  assert.deepEqual(
    { ...subscriptions[1] },
    { ...form, id: valid.id, position: 10, customCycleDays: undefined, endDate: undefined, bundledServices: undefined }
  )
  assert.equal(log.mock.callCount(), 1)
})

test('foreign pages cannot be treated as owned records or used to plan creation', async () => {
  const foreign = page(1, 1, 'another-database')
  const config = fixture({
    request: async () => ({ results: [foreign] }),
    pages: { retrieve: async () => foreign, create: async () => assert.fail('must not write') }
  })
  assert.equal(await retrieveOwnedPage(config, foreign.id), null)
  await assert.rejects(createNotionSubscription(config, form), /Unexpected subscription parent/)
})

test('missing and repeated cursors fail instead of returning a truncated order', async () => {
  for (const next_cursor of [null, 'repeated']) {
    const config = fixture({ request: async () => ({ results: [], has_more: true, next_cursor }) })
    await assert.rejects(fetchSubscriptions(config), /Incomplete Notion pagination/)
  }
})
