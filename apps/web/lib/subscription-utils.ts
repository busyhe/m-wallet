import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInDays,
  format,
  isAfter,
  isBefore,
  isValid,
  parseISO,
  startOfDay
} from 'date-fns'
import type { Currency, Subscription, SubscriptionCycle } from './types.ts'
import { CURRENCY_SYMBOLS } from './types.ts'
import { t } from './i18n.ts'

const MAX_BILLING_ITERATIONS = 10_000
type Translate = (key: string) => string

function parseDate(value: string | undefined): Date | null {
  if (!value) return null
  const date = parseISO(value)
  return isValid(date) ? startOfDay(date) : null
}

function getBillingDateAtIndex(subscription: Subscription, index: number): Date | null {
  const start = parseDate(subscription.startDate)
  if (!start || index < 0) return null

  switch (subscription.cycle) {
    case 'monthly':
      return addMonths(start, index)
    case 'quarterly':
      return addMonths(start, index * 3)
    case 'yearly':
      return addMonths(start, index * 12)
    case 'custom':
      return subscription.customCycleDays && subscription.customCycleDays > 0
        ? addDays(start, index * subscription.customCycleDays)
        : null
    case 'one-time':
      return index === 0 ? start : null
  }
}

function estimateBillingIndex(subscription: Subscription, target: Date): number {
  const start = parseDate(subscription.startDate)
  if (!start || !isAfter(target, start)) return 0

  switch (subscription.cycle) {
    case 'monthly':
      return Math.max(0, differenceInCalendarMonths(target, start) - 1)
    case 'quarterly':
      return Math.max(0, Math.floor(differenceInCalendarMonths(target, start) / 3) - 1)
    case 'yearly':
      return Math.max(0, Math.floor(differenceInCalendarMonths(target, start) / 12) - 1)
    case 'custom':
      return subscription.customCycleDays && subscription.customCycleDays > 0
        ? Math.max(0, Math.floor(differenceInCalendarDays(target, start) / subscription.customCycleDays) - 1)
        : 0
    case 'one-time':
      return 0
  }
}

export function getNextBillingDate(subscription: Subscription, referenceDate = new Date()): Date | null {
  if (subscription.cycle === 'one-time') return null
  const today = startOfDay(referenceDate)
  const endDate = parseDate(subscription.endDate)
  let index = estimateBillingIndex(subscription, today)

  for (let iteration = 0; iteration < MAX_BILLING_ITERATIONS; iteration += 1, index += 1) {
    const billingDate = getBillingDateAtIndex(subscription, index)
    if (!billingDate) return null
    if (endDate && isAfter(billingDate, endDate)) return null
    if (!isBefore(billingDate, today)) return billingDate
  }
  return null
}

export function isActiveAt(subscription: Subscription, referenceDate = new Date()): boolean {
  if (subscription.cycle === 'one-time') return false
  const date = startOfDay(referenceDate)
  const startDate = parseDate(subscription.startDate)
  const endDate = parseDate(subscription.endDate)
  if (!startDate || isBefore(date, startDate)) return false
  if (endDate && isAfter(date, endDate)) return false
  return true
}

export function isExpired(subscription: Subscription, referenceDate = new Date()): boolean {
  if (subscription.cycle === 'one-time') return false
  const startDate = parseDate(subscription.startDate)
  if (!startDate || isBefore(startOfDay(referenceDate), startDate)) return false
  const endDate = parseDate(subscription.endDate)
  return endDate ? isAfter(startOfDay(referenceDate), endDate) : false
}

function formatDateByCycle(date: Date, cycle: SubscriptionCycle): string {
  return format(date, cycle === 'yearly' || cycle === 'quarterly' ? 'yyyy/MM/dd' : 'MM/dd')
}

export function formatNextBilling(subscription: Subscription, translate: Translate = t): string {
  if (subscription.cycle === 'one-time') return translate('common.oneTime')
  if (isExpired(subscription)) {
    const endDate = parseDate(subscription.endDate)
    return endDate
      ? `${formatDateByCycle(endDate, subscription.cycle)} ${translate('common.expired')}`
      : translate('common.expired')
  }

  const endDate = parseDate(subscription.endDate)
  if (endDate) return `${translate('common.expiresAt')} ${formatDateByCycle(endDate, subscription.cycle)}`

  const next = getNextBillingDate(subscription)
  if (!next) return translate('common.expired')
  const days = differenceInDays(next, startOfDay(new Date()))
  if (days === 0) return translate('common.today')
  if (days === 1) return translate('common.tomorrow')
  if (days <= 7) return `${days}${translate('common.daysAfter')}`
  return formatDateByCycle(next, subscription.cycle)
}

export function getBillingDatesInPeriod(subscription: Subscription, rangeStart: Date, rangeEnd: Date): Date[] {
  const start = startOfDay(rangeStart)
  const end = startOfDay(rangeEnd)
  if (isAfter(start, end)) return []

  const subscriptionStart = parseDate(subscription.startDate)
  const subscriptionEnd = parseDate(subscription.endDate)
  if (!subscriptionStart) return []
  if (subscription.cycle === 'one-time') {
    return !isBefore(subscriptionStart, start) && !isAfter(subscriptionStart, end) ? [subscriptionStart] : []
  }

  const dates: Date[] = []
  let index = estimateBillingIndex(subscription, start)
  for (let iteration = 0; iteration < MAX_BILLING_ITERATIONS; iteration += 1, index += 1) {
    const billingDate = getBillingDateAtIndex(subscription, index)
    if (!billingDate || isAfter(billingDate, end)) break
    if (subscriptionEnd && isAfter(billingDate, subscriptionEnd)) break
    if (!isBefore(billingDate, start)) dates.push(billingDate)
  }
  return dates
}

export function getCostInPeriod(subscription: Subscription, start: Date, end: Date): number {
  return getBillingDatesInPeriod(subscription, start, end).length * subscription.price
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

export function formatPrice(amount: number, currency: Currency = 'CNY'): string {
  return new Intl.NumberFormat(currency === 'CNY' ? 'zh-CN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount)
}

export interface CurrencyStats {
  monthlyActual: number
  yearlyRemaining: number
}

export function calculateStats(subscriptions: Subscription[], now = new Date()) {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const yearEnd = new Date(now.getFullYear(), 11, 31)
  const byCurrency: Record<Currency, CurrencyStats> = {
    CNY: { monthlyActual: 0, yearlyRemaining: 0 },
    USD: { monthlyActual: 0, yearlyRemaining: 0 }
  }

  for (const subscription of subscriptions) {
    byCurrency[subscription.currency].monthlyActual += getCostInPeriod(subscription, monthStart, now)
    byCurrency[subscription.currency].yearlyRemaining += getCostInPeriod(
      subscription,
      addDays(startOfDay(now), 1),
      yearEnd
    )
  }

  return {
    byCurrency,
    currencies: (Object.keys(byCurrency) as Currency[]).filter(
      (currency) => byCurrency[currency].monthlyActual > 0 || byCurrency[currency].yearlyRemaining > 0
    ),
    count: subscriptions.filter((subscription) => isActiveAt(subscription, now)).length
  }
}

export function getCycleLabel(cycle: SubscriptionCycle, translate: Translate = t): string {
  return translate(`cycle.short.${cycle}`)
}

export function getCurrencySymbol(currency: Currency): string {
  return CURRENCY_SYMBOLS[currency]
}
