'use client'

import { Calendar } from 'lucide-react'

interface DatePickerProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  min?: string
}

export function DatePicker({ value, onChange, placeholder, min }: DatePickerProps) {
  return (
    <div className="relative">
      <input
        type="date"
        value={value}
        min={min}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-border/50 bg-secondary/60 px-3 py-2.5 pr-9 text-sm text-foreground outline-none transition-colors focus:border-primary/50"
      />
      <Calendar
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}
