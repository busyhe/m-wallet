import type {
  CreatePageParameters,
  PageObjectResponse,
  QueryDataSourceResponse
} from '@notionhq/client/build/src/api-endpoints'
import { z } from 'zod'
import type { NotionConfig } from './notion.ts'
import type { BundledService, Subscription, SubscriptionFormData } from './types.ts'
import { BundledServiceSchema, SubscriptionSchema } from './validation/subscription.ts'
import { appendPosition } from './subscription-order.ts'

type WriteProperties = CreatePageParameters['properties']
type PageProperties = PageObjectResponse['properties']
type PropertyValue = PageProperties[string]

function getTitleText(prop: PropertyValue | undefined): string {
  return prop?.type === 'title' ? prop.title.map((item) => item.plain_text).join('') : ''
}

function getRichText(prop: PropertyValue | undefined): string {
  return prop?.type === 'rich_text' ? prop.rich_text.map((item) => item.plain_text).join('') : ''
}

function getNumber(prop: PropertyValue | undefined): number {
  return prop?.type === 'number' ? (prop.number ?? 0) : 0
}

function getSelectName(prop: PropertyValue | undefined): string {
  return prop?.type === 'select' ? (prop.select?.name ?? '') : ''
}

function getUrl(prop: PropertyValue | undefined): string {
  return prop?.type === 'url' ? (prop.url ?? '') : ''
}

function getDateStart(prop: PropertyValue | undefined): string {
  return prop?.type === 'date' ? (prop.date?.start ?? '') : ''
}

function parseBundledServices(raw: string): BundledService[] | undefined {
  if (!raw) return undefined
  try {
    const result = z.array(BundledServiceSchema).max(30).safeParse(JSON.parse(raw))
    return result.success && result.data.length > 0 ? result.data : undefined
  } catch {
    return undefined
  }
}

function decodeSubscription(page: PageObjectResponse) {
  const props = page.properties
  return SubscriptionSchema.safeParse({
    id: page.id,
    name: getTitleText(props.Name),
    icon: getUrl(props.Icon),
    price: getNumber(props.Price),
    currency: getSelectName(props.Currency) || 'CNY',
    cycle: getSelectName(props.Cycle) || 'monthly',
    customCycleDays: getNumber(props.CustomCycleDays) || undefined,
    startDate: getDateStart(props.StartDate),
    endDate: getDateStart(props.EndDate) || undefined,
    description: getRichText(props.Description),
    category: getSelectName(props.Category),
    position: getNumber(props.Position),
    color: getSelectName(props.Color) || '#6366f1',
    bundledServices: parseBundledServices(getRichText(props.BundledServices))
  })
}

function normalizeNotionId(id: string): string {
  return id.replaceAll('-', '').toLowerCase()
}

function pageBelongsToDatabase(page: PageObjectResponse, databaseId: string): boolean {
  const parent = page.parent
  return parent.type === 'database_id' && normalizeNotionId(parent.database_id) === normalizeNotionId(databaseId)
}

function isPageObject(value: QueryDataSourceResponse['results'][number]): value is PageObjectResponse {
  return value.object === 'page' && 'parent' in value && 'created_time' in value && 'properties' in value
}

export function parseSubscription(page: PageObjectResponse): Subscription {
  const decoded = decodeSubscription(page)
  if (!decoded.success) throw decoded.error
  return decoded.data
}

export async function retrieveOwnedPage(
  { client, databaseId }: NotionConfig,
  id: string
): Promise<PageObjectResponse | null> {
  const page = await client.pages.retrieve({ page_id: id })
  if (!('properties' in page) || !pageBelongsToDatabase(page, databaseId)) return null
  return page
}

export async function fetchSubscriptions({ client, databaseId }: NotionConfig): Promise<Subscription[]> {
  const subscriptions: Subscription[] = []
  let cursor: string | undefined

  for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
    const response = await client.request<QueryDataSourceResponse>({
      path: `databases/${databaseId}/query`,
      method: 'post',
      body: {
        page_size: 100,
        start_cursor: cursor,
        sorts: [{ property: 'Position', direction: 'ascending' }]
      }
    })

    for (const page of response.results) {
      if (!isPageObject(page) || !pageBelongsToDatabase(page, databaseId)) continue
      const parsed = decodeSubscription(page)
      if (parsed.success) subscriptions.push(parsed.data)
      else console.error('Skipping invalid subscription record', { pageId: page.id, issues: parsed.error.issues })
    }

    if (!response.has_more) return subscriptions.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
    if (!response.next_cursor || cursor === response.next_cursor) throw new Error('Incomplete Notion pagination')
    cursor = response.next_cursor
  }

  throw new Error('Notion pagination exceeded the safety limit')
}

export function propertiesFromForm(data: SubscriptionFormData): WriteProperties {
  const content = data.bundledServices?.length ? JSON.stringify(data.bundledServices) : ''
  return {
    Name: { title: [{ text: { content: data.name } }] },
    Icon: { url: data.icon || null },
    Price: { number: data.price },
    Currency: { select: { name: data.currency } },
    Cycle: { select: { name: data.cycle } },
    CustomCycleDays: { number: data.customCycleDays ?? null },
    StartDate: { date: { start: data.startDate } },
    EndDate: { date: data.endDate ? { start: data.endDate } : null },
    Description: { rich_text: [{ text: { content: data.description } }] },
    Category: { select: { name: data.category || 'Other' } },
    Color: { select: { name: data.color } },
    BundledServices: { rich_text: content ? [{ text: { content } }] : [] }
  }
}

export async function createNotionSubscription({ client, databaseId }: NotionConfig, data: SubscriptionFormData) {
  const response = await client.request<QueryDataSourceResponse>({
    path: `databases/${databaseId}/query`,
    method: 'post',
    body: {
      page_size: 1,
      filter: { property: 'Position', number: { is_not_empty: true } },
      sorts: [{ property: 'Position', direction: 'descending' }]
    }
  })
  const last = response.results[0]
  if (last && (!isPageObject(last) || !pageBelongsToDatabase(last, databaseId))) {
    throw new Error('Unexpected subscription parent')
  }
  const position = appendPosition(last ? getNumber(last.properties.Position) : -1)
  return client.pages.create({
    parent: { database_id: databaseId },
    properties: { ...propertiesFromForm(data), Position: { number: position } }
  })
}
