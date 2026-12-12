'use client'

import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { Currency, Subscription } from '@/lib/types'
import { formatPrice, getCycleLabel, getCurrencySymbol } from '@/lib/subscription-utils'
import { StatsCard } from './stats-card'
import { BarChart } from './bar-chart'
import { ServiceIcon } from './service-icon'
import { format } from 'date-fns'
import { calculatePeriodStats, type StatsPeriod } from '@/lib/period-stats'
import { useToday } from '@/lib/today'
import { zhCN, enUS } from 'date-fns/locale'
import { useTranslation } from '@/lib/i18n-provider'

interface StatsViewProps {
  subscriptions: Subscription[]
}

export function StatsView({ subscriptions }: StatsViewProps) {
  const [period, setPeriod] = useState<StatsPeriod>('monthly')
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>('CNY')
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null)
  const now = useToday()
  const { t, lang } = useTranslation()
  const dateLocale = lang === 'en' ? enUS : zhCN
  const availableCurrencies = useMemo(() => {
    const currencies = Array.from(new Set(subscriptions.map((subscription) => subscription.currency)))
    return currencies.length > 0 ? currencies : (['CNY'] as Currency[])
  }, [subscriptions])
  const activeCurrency = availableCurrencies.includes(selectedCurrency) ? selectedCurrency : availableCurrencies[0]!
  const stats = useMemo(
    () => calculatePeriodStats(subscriptions, activeCurrency, period, now, t),
    [subscriptions, activeCurrency, period, now, t]
  )
  const chartData = useMemo(() => {
    const patterns = {
      monthly: ['d', lang === 'en' ? 'MMM d, yyyy' : 'yyyy年MM月dd日'],
      yearly: [lang === 'en' ? 'MMM' : 'M月', lang === 'en' ? 'MMM yyyy' : 'yyyy年MM月'],
      all: ['yyyy', lang === 'en' ? 'yyyy' : 'yyyy年']
    } as const
    const [short, full] = patterns[period]
    return stats.buckets.map(({ date, value }) => ({
      value,
      label: format(date, short, { locale: dateLocale }),
      fullLabel: format(date, full, { locale: dateLocale })
    }))
  }, [stats.buckets, period, lang, dateLocale])
  const totalAmount = stats.total

  const periods: { key: StatsPeriod; label: string }[] = [
    { key: 'monthly', label: t('stats.monthly') },
    { key: 'yearly', label: t('stats.yearly') },
    { key: 'all', label: t('stats.all') }
  ]

  return (
    <div className="space-y-6">
      {availableCurrencies.length > 1 && (
        <div className="flex gap-2" role="group" aria-label={t('settings.currency')}>
          {availableCurrencies.map((currency) => (
            <button
              key={currency}
              aria-pressed={activeCurrency === currency}
              onClick={() => {
                setSelectedCurrency(currency)
                setExpandedCategory(null)
              }}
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
            aria-pressed={period === p.key}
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
      <div className="grid grid-cols-2 gap-3 [&>*:first-child]:col-span-2">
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
          label={period === 'monthly' ? t('stats.dailyAverage') : t('stats.monthlyAverage')}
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
                transition={{ duration: 0.3, delay: Math.min(i, 8) * 0.05 }}
              >
                {/* Clickable category header */}
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  className="w-full text-left"
                  onClick={() => setExpandedCategory(isExpanded ? null : cat.name)}
                >
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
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
                      <span className="truncate text-foreground">{cat.name}</span>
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
                      animate={{ width: `${percentage}%` }}
                      transition={{ duration: 0.6, delay: 0.2 + Math.min(i, 8) * 0.05, ease: 'easeOut' }}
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
            key={`${period}-${activeCurrency}-${now.getTime()}`}
            data={chartData}
            label={t('stats.spendingTrend')}
            currency={activeCurrency}
            defaultActiveIndex={chartData.length - 1}
          />
        </div>
      </div>
    </div>
  )
}
