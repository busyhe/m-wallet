import {
  addDays,
  differenceInCalendarMonths,
  eachDayOfInterval,
  eachMonthOfInterval,
  eachYearOfInterval,
  startOfDay,
  startOfMonth,
  startOfYear
} from 'date-fns'
import { billingSchedule } from './billing.ts'
import { t, translateCategory } from './i18n.ts'
import type { Currency, Subscription } from './types.ts'

export type StatsPeriod = 'monthly' | 'yearly' | 'all'

interface CategoryTotal {
  name: string
  amount: number
  subs: { sub: Subscription; amount: number }[]
}

function periodStarts(period: StatsPeriod, today: Date, earliest: Date) {
  if (period === 'monthly') return eachDayOfInterval({ start: startOfMonth(today), end: today })
  if (period === 'yearly') return eachMonthOfInterval({ start: startOfYear(today), end: today })
  // Retain at least five calendar years in the all-time chart.
  const year = Math.min(today.getFullYear() - 4, earliest.getFullYear())
  return eachYearOfInterval({ start: new Date(year, 0, 1), end: today })
}

export function calculatePeriodStats(
  subscriptions: Subscription[],
  currency: Currency,
  period: StatsPeriod,
  now: Date,
  translate: (key: string) => string = t
) {
  const today = startOfDay(now)
  let earliest = today
  let count = 0
  const entries = []
  for (const sub of subscriptions) {
    if (sub.currency !== currency) continue
    const schedule = billingSchedule(sub)
    if (!schedule) continue
    if (schedule.activeOn(today)) count++
    if (schedule.start < earliest) earliest = schedule.start
    entries.push({ sub, schedule })
  }

  const starts = periodStarts(period, today, earliest)
  const before = addDays(starts[0]!, -1)
  const buckets = starts.map((date, i) => {
    const next = starts[i + 1]
    return { date, end: next ? addDays(next, -1) : today, value: 0 }
  })
  const categories = new Map<string, CategoryTotal>()
  let total = 0
  for (const { sub, schedule } of entries) {
    if (schedule.start > today || (schedule.end && schedule.end <= before)) continue
    let previous = schedule.through(before)
    let charges = 0
    // Differences between cumulative counts assign each charge to exactly one bucket.
    for (const bucket of buckets) {
      if (bucket.end < schedule.start) continue
      const cumulative = schedule.through(bucket.end)
      const delta = cumulative - previous
      if (delta) {
        bucket.value += delta * sub.price
        charges += delta
      }
      previous = cumulative
      if ((schedule.end && bucket.end >= schedule.end) || sub.cycle === 'one-time') break
    }
    if (!charges) continue
    const amount = charges * sub.price
    total += amount
    const name = translateCategory(sub.category || 'Other', translate)
    const category: CategoryTotal = categories.get(name) ?? { name, amount: 0, subs: [] }
    category.amount += amount
    category.subs.push({ sub, amount })
    categories.set(name, category)
  }
  const sorted = [...categories.values()].sort((a, b) => b.amount - a.amount)
  for (const category of sorted) category.subs.sort((a, b) => b.amount - a.amount)
  return {
    total,
    count,
    categories: sorted,
    buckets,
    elapsedMonthsAll: differenceInCalendarMonths(today, earliest) + 1
  }
}
