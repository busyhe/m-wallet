import assert from 'node:assert/strict'
import test from 'node:test'
import { SubscriptionFormSchema } from '../lib/validation/subscription.ts'

const valid = {
  name: 'Example',
  icon: '',
  price: 10,
  currency: 'CNY' as const,
  cycle: 'monthly' as const,
  startDate: '2025-01-01',
  endDate: '',
  description: '',
  category: 'Other',
  color: '#6366f1',
  bundledServices: []
}

test('normalizes an empty optional end date', () => {
  assert.equal(SubscriptionFormSchema.parse(valid).endDate, undefined)
})

test('rejects non-positive prices', () => {
  assert.equal(SubscriptionFormSchema.safeParse({ ...valid, price: -1 }).success, false)
})

test('requires a positive custom interval', () => {
  assert.equal(SubscriptionFormSchema.safeParse({ ...valid, cycle: 'custom' }).success, false)
  assert.equal(SubscriptionFormSchema.safeParse({ ...valid, cycle: 'custom', customCycleDays: -1 }).success, false)
})

test('rejects an end date before the start date', () => {
  assert.equal(
    SubscriptionFormSchema.safeParse({ ...valid, startDate: '2025-02-01', endDate: '2025-01-31' }).success,
    false
  )
})
