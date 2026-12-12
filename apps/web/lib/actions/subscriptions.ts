'use server'

import { z } from 'zod'
import { unstable_cache, updateTag } from 'next/cache'
import { actionFailure, actionSuccess, type ActionResult } from '@/lib/action-result'
import { AuthenticationError, requireAuth } from '@/lib/auth/require-auth'
import { getNotionConfig } from '@/lib/notion'
import type { Subscription, SubscriptionFormData } from '@/lib/types'
import { OrderedIdsSchema, SubscriptionFormSchema } from '@/lib/validation/subscription'
import {
  createNotionSubscription,
  fetchSubscriptions,
  retrieveOwnedPage,
  parseSubscription,
  propertiesFromForm
} from '@/lib/notion-subscriptions'
import { persistPositions, planMove } from '@/lib/subscription-order'

const getCachedSubscriptions = unstable_cache(
  async (databaseId: string) => fetchSubscriptions({ client: getNotionConfig().client, databaseId }),
  ['subscriptions'],
  { revalidate: 60, tags: ['subscriptions'] }
)

function toActionFailure<T>(error: unknown): ActionResult<T> {
  if (error instanceof AuthenticationError) return actionFailure('UNAUTHORIZED', 'Authentication required')
  if (error instanceof z.ZodError) return actionFailure('INVALID_INPUT', error.issues[0]?.message ?? 'Invalid input')
  if (error instanceof Error && error.message.includes('required')) {
    return actionFailure('CONFIGURATION_ERROR', error.message)
  }
  console.error('Subscription data source operation failed', error)
  return actionFailure('DATA_SOURCE_ERROR', 'The subscription data source is unavailable')
}

export async function getSubscriptions(): Promise<ActionResult<Subscription[]>> {
  try {
    await requireAuth()
    return actionSuccess(await getCachedSubscriptions(getNotionConfig().databaseId))
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function getSubscription(id: string): Promise<ActionResult<Subscription | null>> {
  try {
    await requireAuth()
    const validId = z.string().uuid().parse(id)
    const page = await retrieveOwnedPage(getNotionConfig(), validId)
    return actionSuccess(page ? parseSubscription(page) : null)
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function createSubscription(data: SubscriptionFormData): Promise<ActionResult<Subscription>> {
  try {
    await requireAuth()
    const validData = SubscriptionFormSchema.parse(data)
    const response = await createNotionSubscription(getNotionConfig(), validData)
    updateTag('subscriptions')
    if (!('properties' in response)) throw new Error('Incomplete subscription response')
    return actionSuccess(parseSubscription(response))
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function updateSubscription(id: string, data: SubscriptionFormData): Promise<ActionResult<null>> {
  try {
    await requireAuth()
    const validId = z.string().uuid().parse(id)
    const validData = SubscriptionFormSchema.parse(data)
    if (!(await retrieveOwnedPage(getNotionConfig(), validId)))
      return actionFailure('NOT_FOUND', 'Subscription not found')
    const { client } = getNotionConfig()
    await client.pages.update({ page_id: validId, properties: propertiesFromForm(validData) })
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
    if (!(await retrieveOwnedPage(getNotionConfig(), validId)))
      return actionFailure('NOT_FOUND', 'Subscription not found')
    const { client } = getNotionConfig()
    await client.pages.update({ page_id: validId, archived: true })
    updateTag('subscriptions')
    return actionSuccess(null)
  } catch (error) {
    return toActionFailure(error)
  }
}

export async function reorderSubscriptions(
  expectedIds: string[],
  from: number,
  to: number
): Promise<ActionResult<null>> {
  try {
    await requireAuth()
    const expected = OrderedIdsSchema.parse(expectedIds)
    const config = getNotionConfig()
    const existing = await fetchSubscriptions(config)
    const changes = planMove(existing, expected, from, to)
    if (!changes) {
      updateTag('subscriptions')
      return actionFailure('INVALID_INPUT', 'The subscription order changed. Refresh and try again.')
    }
    if (changes.length) {
      try {
        await persistPositions(changes, (id, position) =>
          config.client.pages.update({
            page_id: id,
            properties: { Position: { number: position } }
          })
        )
      } finally {
        // Partial failures can change the source even if rollback was attempted.
        updateTag('subscriptions')
      }
    }
    return actionSuccess(null)
  } catch (error) {
    return toActionFailure(error)
  }
}
