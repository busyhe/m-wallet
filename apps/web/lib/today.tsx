'use client'

import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { parseISO } from 'date-fns'
import { localDayKey, untilNextDay } from './calendar'

function subscribe(onChange: () => void) {
  let timer: number
  const refresh = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(refresh, untilNextDay(new Date()))
    onChange()
  }
  timer = window.setTimeout(refresh, untilNextDay(new Date()))
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('focus', refresh)
  window.addEventListener('pageshow', refresh)
  return () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', refresh)
    window.removeEventListener('focus', refresh)
    window.removeEventListener('pageshow', refresh)
  }
}

const Today = createContext<Date | null>(null)

export function TodayProvider({ initialDay, children }: { initialDay: string; children: React.ReactNode }) {
  // Hydrate using the server's calendar key, then subscribe to the browser's local day.
  const key = useSyncExternalStore(subscribe, localDayKey, () => initialDay)
  const day = useMemo(() => parseISO(key), [key])
  return <Today.Provider value={day}>{children}</Today.Provider>
}

export function useToday() {
  const day = useContext(Today)
  if (!day) throw new Error('useToday requires TodayProvider')
  return day
}
