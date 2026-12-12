import { addDays, addMonths, differenceInCalendarDays, isValid, parseISO, startOfDay } from 'date-fns'
import type { Subscription } from './types.ts'

const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 }

// Each charge is anchored to the original start day. Counts let charts aggregate
// intervals without materializing every historical billing date.
export function billingSchedule(subscription: Subscription) {
  const { cycle, customCycleDays } = subscription
  const start = parseISO(subscription.startDate)
  const end = subscription.endDate ? parseISO(subscription.endDate) : null
  if (!isValid(start) || (end && (!isValid(end) || end < start))) return null
  const days = cycle === 'custom' ? customCycleDays : undefined
  if (cycle === 'custom' && (!days || !Number.isSafeInteger(days) || days < 1)) return null
  const months = cycle === 'one-time' || cycle === 'custom' ? 0 : MONTHS[cycle]

  function at(index: number) {
    if (days) return addDays(start, index * days)
    return addMonths(start, index * months)
  }

  function through(date: Date) {
    const cutoff = end && date > end ? end : date
    if (cutoff < start) return 0
    if (cycle === 'one-time') return 1
    if (days) return Math.floor(differenceInCalendarDays(cutoff, start) / days) + 1
    const elapsed = (cutoff.getFullYear() - start.getFullYear()) * 12 + cutoff.getMonth() - start.getMonth()
    const index = Math.floor(elapsed / months)
    // The anniversary in this month may still be ahead, including short months.
    return elapsed % months === 0 && cutoff < at(index) ? index : index + 1
  }

  function activeOn(day: Date) {
    return cycle !== 'one-time' && start <= day && (!end || day <= end)
  }

  return { start, end, at, through, activeOn }
}

export function getNextBillingDate(subscription: Subscription, referenceDate = new Date()): Date | null {
  if (subscription.cycle === 'one-time') return null
  const schedule = billingSchedule(subscription)
  if (!schedule) return null
  const index = schedule.through(addDays(startOfDay(referenceDate), -1))
  const next = schedule.at(index)
  return schedule.end && next > schedule.end ? null : next
}

export function getBillingDatesInPeriod(subscription: Subscription, rangeStart: Date, rangeEnd: Date): Date[] {
  const schedule = billingSchedule(subscription)
  if (!schedule) return []
  const first = schedule.through(addDays(startOfDay(rangeStart), -1))
  const last = schedule.through(rangeEnd)
  return Array.from({ length: Math.max(0, last - first) }, (_, i) => schedule.at(first + i))
}

export function getCostInPeriod(subscription: Subscription, start: Date, end: Date): number {
  const schedule = billingSchedule(subscription)
  if (!schedule) return 0
  const count = schedule.through(end) - schedule.through(addDays(startOfDay(start), -1))
  return Math.max(0, count) * subscription.price
}
