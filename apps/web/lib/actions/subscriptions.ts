'use server'

import type {
  CreatePageParameters,
  PageObjectResponse,
  QueryDataSourceResponse
} from '@notionhq/client/build/src/api-endpoints'
import { z } from 'zod'
import { unstable_cache, updateTag } from 'next/cache'
import { actionFailure, actionSuccess, type ActionResult } from '@/lib/action-result'
import { AuthenticationError, requireAuth } from '@/lib/auth/require-auth'
import { getNotionConfig } from '@/lib/notion'
import type { BundledService, Subscription, SubscriptionFormData } from '@/lib/types'
import {
  BundledServiceSchema,
  OrderedIdsSchema,
  SubscriptionFormSchema,
  SubscriptionSchema
} from '@/lib/validation/subscription'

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

function parseSubscription(page: PageObjectResponse): Subscription {
  const props = page.properties
  return SubscriptionSchema.parse({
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

async function retrieveOwnedPage(id: string): Promise<PageObjectResponse | null> {
  const { client, databaseId } = getNotionConfig()
  const page = await client.pages.retrieve({ page_id: id })
  if (!('properties' in page) || !pageBelongsToDatabase(page, databaseId)) return null
  return page
}

async function fetchSubscriptions(): Promise<Subscription[]> {
  const { client, databaseId } = getNotionConfig()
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
      const parsed = SubscriptionSchema.safeParse({
        id: page.id,
        name: getTitleText(page.properties.Name),
        icon: getUrl(page.properties.Icon),
        price: getNumber(page.properties.Price),
        currency: getSelectName(page.properties.Currency) || 'CNY',
        cycle: getSelectName(page.properties.Cycle) || 'monthly',
        customCycleDays: getNumber(page.properties.CustomCycleDays) || undefined,
        startDate: getDateStart(page.properties.StartDate),
        endDate: getDateStart(page.properties.EndDate) || undefined,
        description: getRichText(page.properties.Description),
        category: getSelectName(page.properties.Category),
        position: getNumber(page.properties.Position),
        color: getSelectName(page.properties.Color) || '#6366f1',
        bundledServices: parseBundledServices(getRichText(page.properties.BundledServices))
      })
      if (parsed.success) subscriptions.push(parsed.data)
      else console.error('Skipping invalid subscription record', { pageId: page.id, issues: parsed.error.issues })
    }

    if (!response.has_more || !response.next_cursor) return subscriptions
    cursor = response.next_cursor
  }

  throw new Error('Notion pagination exceeded the safety limit')
}

const getCachedSubscriptions = unstable_cache(fetchSubscriptions, ['subscriptions'], {
  revalidate: 60,
  tags: ['subscriptions']
})

function propertiesFromForm(data: Partial<SubscriptionFormData>, clearMissing = false): Record<string, unknown> {
  const properties: Record<string, unknown> = {}
  if (data.name !== undefined) properties.Name = { title: [{ text: { content: data.name } }] }
  if (data.icon !== undefined) properties.Icon = { url: data.icon || null }
  if (data.price !== undefined) properties.Price = { number: data.price }
  if (data.currency !== undefined) properties.Currency = { select: { name: data.currency } }
  if (data.cycle !== undefined) properties.Cycle = { select: { name: data.cycle } }
  if (data.customCycleDays !== undefined || clearMissing) {
    properties.CustomCycleDays = { number: data.customCycleDays ?? null }
  }
  if (data.startDate !== undefined) properties.StartDate = { date: { start: data.startDate } }
  if (data.endDate !== undefined || clearMissing)
    properties.EndDate = { date: data.endDate ? { start: data.endDate } : null }
  if (data.description !== undefined) properties.Description = { rich_text: [{ text: { content: data.description } }] }
  if (data.category !== undefined) properties.Category = { select: { name: data.category || 'Other' } }
  if (data.color !== undefined) properties.Color = { select: { name: data.color } }
  if (data.bundledServices !== undefined || clearMissing) {
    const content = data.bundledServices?.length ? JSON.stringify(data.bundledServices) : ''
    properties.BundledServices = { rich_text: content ? [{ text: { content } }] : [] }
  }
  return properties
}

function toActionFailure<T>(error: unknown): ActionResult<T> {
  if (error instanceof AuthenticationError) return actionFailure('UNAUTHORIZED', 'Authentication required')
  if (error instanceof z.ZodError) return actionFailure('INVALID_INPUT', error.issues[0]?.message ?? 'Invalid input')
  if (error instanceof Error && error.message.includes('required')) {
    return actionFailure('CONFIGURATION_ERROR', error.message)
  }
  console.error('Subscription data source operation failed', error)
  return actionFailure('DATA_SOURCE_ERROR', 'The subscription data source is unavailable')
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function isRateLimitError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 429
}

async function updatePositionWithRetry(id: string, position: number): Promise<void> {
  const { client } = getNotionConfig()
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await client.pages.update({
        page_id: id,
        properties: { Position: { number: position } } as WriteProperties
      })
      return
    } catch (error) {
      if (!isRateLimitError(error) || attempt === 3) throw error
      await delay(500 * 2 ** attempt)
    }
  }
}

export async function getSubscriptions(): Promise<ActionResult<Subscription[]>> {
  try {
    await requireAuth()
    return actionSuccess(await getCachedSubscriptions())
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function getSubscription(id: string): Promise<ActionResult<Subscription | null>> {
  try {
    await requireAuth()
    const validId = z.string().uuid().parse(id)
    const page = await retrieveOwnedPage(validId)
    return actionSuccess(page ? parseSubscription(page) : null)
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function createSubscription(data: SubscriptionFormData): Promise<ActionResult<Subscription>> {
  try {
    await requireAuth()
    const validData = SubscriptionFormSchema.parse(data)
    const existing = await fetchSubscriptions()
    const maxPosition = existing.reduce((max, subscription) => Math.max(max, subscription.position), -1)
    const randomSuffix = crypto.getRandomValues(new Uint16Array(1))[0]!
    const uniquePosition = Math.max(maxPosition + 1, Date.now() * 1000 + randomSuffix)
    const { client, databaseId } = getNotionConfig()
    const response = await client.pages.create({
      parent: { database_id: databaseId },
      properties: {
        ...propertiesFromForm(validData, true),
        Position: { number: uniquePosition }
      } as WriteProperties
    })
    updateTag('subscriptions')
    return actionSuccess(parseSubscription(response as PageObjectResponse))
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function updateSubscription(id: string, data: SubscriptionFormData): Promise<ActionResult<null>> {
  try {
    await requireAuth()
    const validId = z.string().uuid().parse(id)
    const validData = SubscriptionFormSchema.parse(data)
    if (!(await retrieveOwnedPage(validId))) return actionFailure('NOT_FOUND', 'Subscription not found')
    const { client } = getNotionConfig()
    await client.pages.update({ page_id: validId, properties: propertiesFromForm(validData, true) as WriteProperties })
    updateTag('subscriptions')
    return actionSuccess(null)
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function deleteSubscription(id: string): Promise<ActionResult<null>> {
  try {
    await requireAuth()
    const validId = z.string().uuid().parse(id)
    if (!(await retrieveOwnedPage(validId))) return actionFailure('NOT_FOUND', 'Subscription not found')
    const { client } = getNotionConfig()
    await client.pages.update({ page_id: validId, archived: true })
    updateTag('subscriptions')
    return actionSuccess(null)
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function reorderSubscriptions(orderedIds: string[]): Promise<ActionResult<null>> {
  try {
    await requireAuth()
    const validIds = OrderedIdsSchema.parse(orderedIds)
    const existing = await fetchSubscriptions()
    const existingById = new Map(existing.map((subscription) => [subscription.id, subscription]))
    if (validIds.length !== existing.length || validIds.some((id) => !existingById.has(id))) {
      return actionFailure('INVALID_INPUT', 'The ordered IDs must exactly match the configured database')
    }

    const updated: { id: string; previousPosition: number }[] = []
    try {
      for (const [index, id] of validIds.entries()) {
        const previousPosition = existingById.get(id)!.position
        if (previousPosition === index) continue
        await updatePositionWithRetry(id, index)
        updated.push({ id, previousPosition })
        await delay(350)
      }
    } catch (error) {
      for (const item of updated.reverse()) {
        try {
          await updatePositionWithRetry(item.id, item.previousPosition)
        } catch (rollbackError) {
          console.error('Failed to roll back subscription order', { pageId: item.id, rollbackError })
        }
      }
      throw error
    }
    updateTag('subscriptions')
    return actionSuccess(null)
  } catch (error) {
    return toActionFailure(error)
  }
}
