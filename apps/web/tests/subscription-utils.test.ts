import assert from 'node:assert/strict'
import test from 'node:test'
import { format } from 'date-fns'
import {
  calculateStats,
  formatNextBilling,
  getBillingDatesInPeriod,
  getCostInPeriod,
  getNextBillingDate,
  isActiveAt
} from '../lib/subscription-utils.ts'
import { localDayKey, untilNextDay } from '../lib/calendar.ts'
import { calculatePeriodStats } from '../lib/period-stats.ts'
import { translations, type TranslationKey } from '../lib/i18n.ts'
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

test('local date keys stay on the same calendar day including near midnight', () => {
  assert.equal(localDayKey(new Date(2026, 11, 12, 0, 30)), '2026-12-12')
  assert.equal(localDayKey(new Date(2026, 11, 12, 23, 59)), '2026-12-12')
  for (const month of [2, 10, 11]) {
    const current = new Date(2026, month, month === 2 ? 8 : 1, 0, 20)
    const next = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1)
    assert.equal(current.getTime() + untilNextDay(current), next.getTime())
  }
})

test('next charge, final charge, expiry and one-time labels are distinct', () => {
  const zh = (key: string) => translations.zh[key as TranslationKey]
  const en = (key: string) => translations.en[key as TranslationKey]
  const plan = subscription({ endDate: '2025-03-31' })
  assert.equal(formatNextBilling(plan, zh, new Date(2025, 1, 27)), '明天')
  assert.equal(formatNextBilling(plan, en, new Date(2025, 1, 25)), 'In 3 days')
  assert.equal(formatNextBilling(plan, zh, new Date(2025, 2, 31, 23)), '今天')
  assert.equal(formatNextBilling(plan, en, new Date(2025, 3, 1)), 'Expired')
  assert.equal(formatNextBilling({ ...plan, endDate: '2025-03-15' }, zh, new Date(2025, 2, 5)), '无后续扣费')
  assert.equal(formatNextBilling({ ...plan, cycle: 'one-time' }, en, new Date(2025, 3, 1)), 'One-time')
})

test('yearly and quarterly cycles preserve the original anchor after clamping', () => {
  const leap = subscription({ cycle: 'yearly', startDate: '2024-02-29' })
  assert.equal(localDayKey(getNextBillingDate(leap, new Date(2027, 2, 1))!), '2028-02-29')
  assert.equal(localDayKey(getNextBillingDate(leap, new Date(2025, 1, 28))!), '2025-02-28')
  const dates = getBillingDatesInPeriod(
    subscription({ cycle: 'quarterly' }),
    new Date(2025, 3, 1),
    new Date(2025, 6, 31)
  )
  assert.deepEqual(
    dates.map((d) => localDayKey(d)),
    ['2025-04-30', '2025-07-31']
  )
})

test('today is never counted in remaining charges and year-end has zero left', () => {
  const daily = subscription({ cycle: 'custom', customCycleDays: 1, startDate: '2025-12-30' })
  assert.deepEqual(calculateStats([daily], new Date(2025, 11, 30)).byCurrency.CNY, {
    monthlyActual: 10,
    yearlyRemaining: 10
  })
  assert.deepEqual(calculateStats([daily], new Date(2025, 11, 31)).byCurrency.CNY, {
    monthlyActual: 20,
    yearlyRemaining: 0
  })
  assert.equal(getCostInPeriod(daily, new Date(2026, 0, 1), new Date(2025, 11, 31)), 0)
})

test('active counts follow currency on the stats page and stay global on the home page', () => {
  const data = [
    subscription({ startDate: '2025-01-31' }),
    subscription({ currency: 'USD', price: 20, startDate: '2025-01-30' }),
    subscription({ currency: 'USD', price: 30, startDate: '2025-02-15', category: 'AI' }),
    subscription({ price: 15, cycle: 'one-time', startDate: '2025-02-20' }),
    subscription({ price: 100, cycle: 'one-time', startDate: '2025-03-01' })
  ]
  const now = new Date(2025, 1, 28, 12)
  assert.equal(calculateStats(data, now).count, 3)
  for (const period of ['monthly', 'yearly', 'all'] as const) {
    for (const currency of ['CNY', 'USD'] as const) {
      const stats = calculatePeriodStats(data, currency, period, now)
      const monthly = period === 'monthly'
      assert.equal(stats.count, currency === 'CNY' ? 1 : 2)
      assert.equal(stats.total, currency === 'CNY' ? (monthly ? 25 : 35) : monthly ? 50 : 70)
      assert.equal(
        stats.categories.reduce((sum, c) => sum + c.amount, 0),
        stats.total
      )
      assert.equal(
        stats.buckets.reduce((sum, b) => sum + b.value, 0),
        stats.total
      )
      assert.ok(stats.categories.every((group) => group.subs.every((row) => row.sub.currency === currency)))
    }
  }
})

test('unbounded history totals include more than 10,000 custom charges', () => {
  const daily = subscription({ cycle: 'custom', customCycleDays: 1, startDate: '1990-01-01', price: 1 })
  const stats = calculatePeriodStats([daily], 'CNY', 'all', new Date(2020, 0, 1))
  assert.equal(stats.total, 10958)
  assert.equal(stats.buckets.at(-1)?.value, 1)
})
