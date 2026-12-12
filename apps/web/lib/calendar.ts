import { format } from 'date-fns'

// Stored Notion dates are calendar days. Keep them out of UTC timestamp conversions.
export function localDayKey(date = new Date()): string {
  return format(date, 'yyyy-MM-dd')
}

export function untilNextDay(now: Date): number {
  const next = new Date(now)
  next.setHours(24, 0, 0, 0)
  return next.getTime() - now.getTime()
}
