'use client'

import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { Currency, Subscription } from '@/lib/types'
import { getCostInPeriod, formatPrice, getCycleLabel, getCurrencySymbol, isActiveAt } from '@/lib/subscription-utils'
import { StatsCard } from './stats-card'
import { BarChart } from './bar-chart'
import { ServiceIcon } from './service-icon'
import {
  startOfMonth as startOfMonthFn,
  endOfMonth as endOfMonthFn,
  eachDayOfInterval,
  format,
  startOfYear as startOfYearFn,
  eachMonthOfInterval,
  eachYearOfInterval,
  startOfDay,
  endOfDay,
  parseISO,
  differenceInCalendarMonths
} from 'date-fns'
import { zhCN, enUS } from 'date-fns/locale'
import { useTranslation } from '@/lib/i18n-provider'
import { translateCategory } from '@/lib/i18n'

type StatsPeriod = 'monthly' | 'yearly' | 'all'

interface StatsViewProps {
  subscriptions: Subscription[]
}

export function StatsView({ subscriptions }: StatsViewProps) {
  const [period, setPeriod] = useState<StatsPeriod>('monthly')
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>('CNY')
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null)
  const now = useMemo(() => new Date(), [])
  const { t, lang } = useTranslation()
  const dateLocale = lang === 'en' ? enUS : zhCN
  const availableCurrencies = useMemo(() => {
    const currencies = Array.from(new Set(subscriptions.map((subscription) => subscription.currency)))
    return currencies.length > 0 ? currencies : (['CNY'] as Currency[])
  }, [subscriptions])
  const activeCurrency = availableCurrencies.includes(selectedCurrency) ? selectedCurrency : availableCurrencies[0]!
  const currencySubscriptions = useMemo(
    () => subscriptions.filter((subscription) => subscription.currency === activeCurrency),
    [activeCurrency, subscriptions]
  )

  const stats = useMemo(() => {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    const startOfYear = new Date(now.getFullYear(), 0, 1)
    const beginningOfTime = currencySubscriptions.reduce((earliest, subscription) => {
      const start = parseISO(subscription.startDate)
      return start < earliest ? start : earliest
    }, now)

    const totalMonthly = currencySubscriptions.reduce((sum, s) => sum + getCostInPeriod(s, startOfMonth, now), 0)
    const totalYearly = currencySubscriptions.reduce((sum, s) => sum + getCostInPeriod(s, startOfYear, now), 0)
    const totalAll = currencySubscriptions.reduce((sum, s) => sum + getCostInPeriod(s, beginningOfTime, now), 0)

    // Group by category based on selected period
    const [periodStart, periodEnd] =
      period === 'monthly' ? [startOfMonth, now] : period === 'yearly' ? [startOfYear, now] : [beginningOfTime, now]

    // Track subscriptions per category with their amounts
    const byCategorySubs = new Map<string, { amount: number; subs: { sub: Subscription; amount: number }[] }>()
    currencySubscriptions.forEach((s) => {
      const cat = s.category ? translateCategory(s.category, t) : t('category.other')
      const amount = getCostInPeriod(s, periodStart, periodEnd)
      if (amount > 0) {
        const entry = byCategorySubs.get(cat) || { amount: 0, subs: [] }
        entry.amount += amount
        entry.subs.push({ sub: s, amount })
        byCategorySubs.set(cat, entry)
      }
    })

    const categories = Array.from(byCategorySubs.entries())
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([name, data]) => ({
        name,
        amount: data.amount,
        subs: data.subs.sort((a, b) => b.amount - a.amount)
      }))

    const activeCount = subscriptions.filter((subscription) => isActiveAt(subscription, now)).length

    // Calculate chart data based on period
    let chartData: { label: string; value: number; fullLabel?: string }[] = []

    if (period === 'monthly') {
      const days = eachDayOfInterval({ start: startOfMonthFn(now), end: startOfDay(now) })
      chartData = days.map((day) => {
        // Actual transaction amount on this day
        const actualAmount = currencySubscriptions.reduce(
          (sum, s) => sum + getCostInPeriod(s, startOfDay(day), endOfDay(day)),
          0
        )

        return {
          label: format(day, 'd'),
          fullLabel: format(day, lang === 'en' ? 'MMM d, yyyy' : 'yyyy年MM月dd日', { locale: dateLocale }),
          value: actualAmount
        }
      })
    } else if (period === 'yearly') {
      const months = eachMonthOfInterval({ start: startOfYearFn(now), end: now })
      chartData = months.map((month) => {
        const monthStart = month
        const monthEnd = endOfMonthFn(month)
        const cappedMonthEnd = month.getMonth() === now.getMonth() ? now : monthEnd
        const amount = currencySubscriptions.reduce((sum, s) => sum + getCostInPeriod(s, monthStart, cappedMonthEnd), 0)
        return {
          label: format(month, lang === 'en' ? 'MMM' : 'M月', { locale: dateLocale }),
          fullLabel: format(month, lang === 'en' ? 'MMM yyyy' : 'yyyy年MM月', { locale: dateLocale }),
          value: amount
        }
      })
    } else {
      // 'all' - show last 5 years or from first sub
      const firstSubDate = currencySubscriptions.reduce((min, s) => {
        const start = parseISO(s.startDate)
        return start < min ? start : min
      }, now)
      const startYear = Math.min(now.getFullYear() - 4, firstSubDate.getFullYear())
      const years = eachYearOfInterval({ start: new Date(startYear, 0, 1), end: now })
      chartData = years.map((year) => {
        const yearStart = startOfYearFn(year)
        // For the current year, cap at today instead of end of year
        const yearEnd =
          year.getFullYear() === now.getFullYear() ? now : new Date(year.getFullYear(), 11, 31, 23, 59, 59)
        const amount = currencySubscriptions.reduce((sum, s) => sum + getCostInPeriod(s, yearStart, yearEnd), 0)
        return {
          label: format(year, 'yyyy'),
          fullLabel: format(year, lang === 'en' ? 'yyyy' : 'yyyy年'),
          value: amount
        }
      })
    }

    // Calculate default active index for current date
    let defaultActiveIndex: number | undefined
    if (period === 'monthly') {
      defaultActiveIndex = now.getDate() - 1
    } else if (period === 'yearly') {
      defaultActiveIndex = now.getMonth()
    } else {
      defaultActiveIndex = chartData.length - 1
    }

    return {
      totalMonthly,
      totalYearly: totalYearly,
      totalAll: totalAll,
      count: activeCount,
      categories,
      chartData,
      defaultActiveIndex,
      elapsedMonthsAll: Math.max(differenceInCalendarMonths(now, beginningOfTime) + 1, 1)
    }
  }, [subscriptions, currencySubscriptions, period, now, t, dateLocale, lang])

  const totalAmount =
    period === 'monthly' ? stats.totalMonthly : period === 'yearly' ? stats.totalYearly : stats.totalAll
  const maxCategoryAmount = stats.categories[0]?.amount ?? 0

  const periods: { key: StatsPeriod; label: string }[] = [
    { key: 'monthly', label: t('stats.monthly') },
    { key: 'yearly', label: t('stats.yearly') },
    { key: 'all', label: t('stats.all') }
  ]

  return (
    <div className="space-y-6">
      {availableCurrencies.length > 1 && (
        <div className="flex gap-2" aria-label={t('settings.currency')}>
          {availableCurrencies.map((currency) => (
            <button
              key={currency}
              onClick={() => setSelectedCurrency(currency)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${activeCurrency === currency ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}
            >
              {currency}
            </button>
          ))}
        </div>
      )}
      {/* Period tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-secondary/60">
        {periods.map((p) => (
          <button
            key={p.key}
            onClick={() => {
              setPeriod(p.key)
              setExpandedCategory(null)
            }}
            className={`relative flex-1 py-2 text-xs font-medium rounded-lg transition-colors ${
              period === p.key ? 'text-foreground' : 'text-muted-foreground'
            }`}
          >
            {period === p.key && (
              <motion.div
                layoutId="statsPeriod"
                className="absolute inset-0 bg-card rounded-lg shadow-sm"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10">{p.label}</span>
          </button>
        ))}
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <StatsCard
          label={
            period === 'monthly'
              ? t('stats.monthlyActual')
              : period === 'yearly'
                ? t('stats.yearlyActual')
                : t('stats.allActual')
          }
          amount={totalAmount}
          prefix={getCurrencySymbol(activeCurrency)}
          delay={0}
        />
        <StatsCard
          label={t('stats.activeCount')}
          amount={stats.count}
          prefix=""
          suffix={lang === 'en' ? '' : '个'}
          isInteger
          delay={0.04}
        />
        <StatsCard
          label={
            period === 'monthly'
              ? t('stats.dailyAverage')
              : period === 'yearly'
                ? t('stats.monthlyAverage')
                : t('stats.monthlyEstimate')
          }
          amount={
            period === 'monthly'
              ? totalAmount / Math.max(now.getDate(), 1)
              : period === 'yearly'
                ? totalAmount / (now.getMonth() + 1)
                : totalAmount / stats.elapsedMonthsAll
          }
          prefix={getCurrencySymbol(activeCurrency)}
          delay={0.08}
        />
      </div>

      {/* Category breakdown */}
      <div>
        <h3 className="text-sm font-medium text-foreground mb-3">{t('stats.categories')}</h3>
        <div className="space-y-3 p-4 rounded-xl bg-card border border-border/50">
          {stats.categories.map((cat, i) => {
            const percentage = totalAmount > 0 ? (cat.amount / totalAmount) * 100 : 0
            const percentageStr = percentage > 0 && percentage < 0.1 ? '<0.1%' : `${percentage.toFixed(1)}%`
            const isExpanded = expandedCategory === cat.name

            return (
              <motion.div
                key={cat.name}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
              >
                {/* Clickable category header */}
                <button className="w-full text-left" onClick={() => setExpandedCategory(isExpanded ? null : cat.name)}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <motion.svg
                        animate={{ rotate: isExpanded ? 90 : 0 }}
                        transition={{ duration: 0.2 }}
                        className="text-muted-foreground"
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M9 18l6-6-6-6" />
                      </motion.svg>
                      <span className="text-foreground">{cat.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground tabular-nums">
                        {formatPrice(cat.amount, activeCurrency)}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums w-10 text-right">
                        {percentageStr}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${maxCategoryAmount > 0 ? (cat.amount / maxCategoryAmount) * 100 : 0}%` }}
                      transition={{ duration: 0.6, delay: 0.2 + i * 0.05, ease: 'easeOut' }}
                      className="h-full rounded-full bg-primary"
                    />
                  </div>
                </button>

                {/* Accordion detail: subscription list */}
                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25, ease: 'easeInOut' }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2.5 ml-1 divide-y divide-border/40">
                        {cat.subs.map(({ sub, amount }) => (
                          <div key={sub.id} className="flex items-center gap-3 py-2 px-1">
                            <div
                              className="shrink-0 flex items-center justify-center w-7 h-7 rounded-lg"
                              style={{ backgroundColor: `${sub.color}15` }}
                            >
                              <ServiceIcon icon={sub.icon} name={sub.name} color={sub.color} size={14} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-xs font-medium text-foreground truncate block">{sub.name}</span>
                            </div>
                            <div className="shrink-0 flex items-center gap-1.5">
                              <span className="text-xs font-medium text-foreground tabular-nums">
                                {formatPrice(amount, activeCurrency)}
                              </span>
                              <span className="text-[10px] text-muted-foreground">/{getCycleLabel(sub.cycle, t)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )
          })}
          {stats.categories.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">{t('stats.noData')}</p>
          )}
        </div>
      </div>

      {/* Chart */}
      <div>
        <h3 className="text-sm font-medium text-foreground mb-3">{t('stats.spendingTrend')}</h3>
        <div className="p-4 rounded-xl bg-card border border-border/50">
          <BarChart
            key={`${period}-${activeCurrency}`}
            data={stats.chartData}
            currency={activeCurrency}
            defaultActiveIndex={stats.defaultActiveIndex}
          />
        </div>
      </div>
    </div>
  )
}
