import assert from 'node:assert/strict'
import test from 'node:test'
import { format } from 'date-fns'
import {
  calculateStats,
  getBillingDatesInPeriod,
  getCostInPeriod,
  getNextBillingDate,
  isActiveAt
} from '../lib/subscription-utils.ts'
import type { Subscription } from '../lib/types.ts'

function subscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: '123e4567-e89b-42d3-a456-426614174000',
    name: 'Example',
    icon: '',
    price: 10,
    currency: 'CNY',
    cycle: 'monthly',
    startDate: '2025-01-31',
    description: '',
    category: 'Other',
    position: 0,
    color: '#6366f1',
    ...overrides
  }
}

test('monthly billing remains anchored to the original day', () => {
  const dates = getBillingDatesInPeriod(subscription(), new Date(2025, 0, 1), new Date(2025, 2, 31))
  assert.deepEqual(
    dates.map((date) => format(date, 'yyyy-MM-dd')),
    ['2025-01-31', '2025-02-28', '2025-03-31']
  )
})

test('end date is inclusive and prevents later charges', () => {
  const value = subscription({ endDate: '2025-02-28' })
  assert.equal(getCostInPeriod(value, new Date(2025, 0, 1), new Date(2025, 2, 31)), 20)
})

test('next billing includes a charge due today', () => {
  const next = getNextBillingDate(subscription({ startDate: '2025-07-16' }), new Date(2025, 6, 16, 18))
  assert.equal(next && format(next, 'yyyy-MM-dd'), '2025-07-16')
})

test('invalid custom interval fails safely', () => {
  const invalid = subscription({ cycle: 'custom', customCycleDays: -1 })
  assert.deepEqual(getBillingDatesInPeriod(invalid, new Date(2025, 0, 1), new Date(2025, 11, 31)), [])
})

test('statistics never mix currencies and actual month stops at today', () => {
  const values = [
    subscription({ price: 100, currency: 'CNY', startDate: '2025-07-01' }),
    subscription({ price: 20, currency: 'USD', startDate: '2025-07-01' }),
    subscription({ price: 999, currency: 'CNY', cycle: 'one-time', startDate: '2025-07-20' })
  ]
  const stats = calculateStats(values, new Date(2025, 6, 16, 12))
  assert.equal(stats.byCurrency.CNY.monthlyActual, 100)
  assert.equal(stats.byCurrency.USD.monthlyActual, 20)
  assert.equal(stats.count, 2)
})

test('future and one-time records are not active subscriptions', () => {
  assert.equal(isActiveAt(subscription({ startDate: '2099-01-01' }), new Date(2025, 0, 1)), false)
  assert.equal(isActiveAt(subscription({ cycle: 'one-time' }), new Date(2025, 0, 1)), false)
})
