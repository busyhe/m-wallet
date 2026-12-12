import { addDays, differenceInCalendarDays, format, startOfDay, startOfMonth } from 'date-fns'
import type { Currency, Subscription, SubscriptionCycle } from './types.ts'
import { CURRENCY_SYMBOLS } from './types.ts'
import { t } from './i18n.ts'
import { billingSchedule, getNextBillingDate } from './billing.ts'
export { getNextBillingDate, getBillingDatesInPeriod, getCostInPeriod } from './billing.ts'

type Translate = (key: string) => string

export function isActiveAt(subscription: Subscription, referenceDate = new Date()): boolean {
  return billingSchedule(subscription)?.activeOn(startOfDay(referenceDate)) ?? false
}

export function isExpired(subscription: Subscription, referenceDate = new Date()): boolean {
  const end = billingSchedule(subscription)?.end
  return subscription.cycle !== 'one-time' && !!end && startOfDay(referenceDate) > end
}

function formatDateByCycle(date: Date, cycle: SubscriptionCycle): string {
  return format(date, cycle === 'yearly' || cycle === 'quarterly' ? 'yyyy/MM/dd' : 'MM/dd')
}

export function formatNextBilling(subscription: Subscription, translate: Translate = t, today = new Date()): string {
  if (subscription.cycle === 'one-time') return translate('common.oneTime')
  if (isExpired(subscription, today)) return translate('common.expired')
  const next = getNextBillingDate(subscription, today)
  if (!next) return translate('common.noFurtherCharges')
  const days = differenceInCalendarDays(next, today)
  if (days === 0) return translate('common.today')
  if (days === 1) return translate('common.tomorrow')
  if (days <= 7) return translate('common.daysAfter').replace('{days}', String(days))
  return formatDateByCycle(next, subscription.cycle)
}

export function getMonthlyEquivalent(subscription: Subscription): number {
  switch (subscription.cycle) {
    case 'monthly':
      return subscription.price
    case 'quarterly':
      return subscription.price / 3
    case 'yearly':
      return subscription.price / 12
    case 'one-time':
      return 0
    case 'custom':
      return subscription.customCycleDays ? (subscription.price / subscription.customCycleDays) * 30.436875 : 0
  }
}

const prices = {
  CNY: new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' }),
  USD: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
}

export function formatPrice(amount: number, currency: Currency = 'CNY'): string {
  return prices[currency].format(amount)
}

export interface CurrencyStats {
  monthlyActual: number
  yearlyRemaining: number
}

export function calculateStats(subscriptions: Subscription[], now = new Date()) {
  const today = startOfDay(now)
  const beforeMonth = addDays(startOfMonth(today), -1)
  const yearEnd = new Date(today.getFullYear(), 11, 31)
  const byCurrency: Record<Currency, CurrencyStats> = {
    CNY: { monthlyActual: 0, yearlyRemaining: 0 },
    USD: { monthlyActual: 0, yearlyRemaining: 0 }
  }
  let count = 0
  for (const subscription of subscriptions) {
    const schedule = billingSchedule(subscription)
    if (!schedule) continue
    const paid = schedule.through(today)
    const totals = byCurrency[subscription.currency]
    totals.monthlyActual += (paid - schedule.through(beforeMonth)) * subscription.price
    totals.yearlyRemaining += (schedule.through(yearEnd) - paid) * subscription.price
    if (schedule.activeOn(today)) count++
  }
  return {
    byCurrency,
    currencies: (Object.keys(byCurrency) as Currency[]).filter(
      (currency) => byCurrency[currency].monthlyActual > 0 || byCurrency[currency].yearlyRemaining > 0
    ),
    count
  }
}

export function getCycleLabel(cycle: SubscriptionCycle, translate: Translate = t): string {
  return translate(`cycle.short.${cycle}`)
}

export function getCurrencySymbol(currency: Currency): string {
  return CURRENCY_SYMBOLS[currency]
}
