'use client'

import { useToday } from '@/lib/today'
import { useCallback, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Plus, Wallet } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { ActionResult } from '@/lib/action-result'
import { getSubscriptions } from '@/lib/actions/subscriptions'
import { calculateStats, formatPrice } from '@/lib/subscription-utils'
import type { Currency, Subscription } from '@/lib/types'
import { useTranslation } from '@/lib/i18n-provider'
import { AnimatedNumber } from './animated-number'
import { SubscriptionDetail } from './subscription-detail'
import { SubscriptionList } from './subscription-list'

export function HomeView({ initialResult }: { initialResult: ActionResult<Subscription[]> }) {
  const { t, lang } = useTranslation()
  const router = useRouter()
  const [subscriptions, setSubscriptions] = useState(initialResult.ok ? initialResult.data : [])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState(initialResult.ok ? null : initialResult.error.message)
  const [selectedSub, setSelectedSub] = useState<Subscription | null>(null)

  const loadData = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true)
    const result = await getSubscriptions()
    if (result.ok) {
      setSubscriptions(result.data)
      setLoadError(null)
    } else {
      setLoadError(result.error.message)
    }
    setLoading(false)
  }, [])

  const today = useToday()
  const stats = useMemo(() => calculateStats(subscriptions, today), [subscriptions, today])
  const displayedCurrencies: Currency[] = stats.currencies.length > 0 ? stats.currencies : ['CNY']

  return (
    <div className="mx-auto max-w-lg px-4">
      <div className="pb-4 pt-6">
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
              <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-semibold text-foreground">Wallet</h1>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={() => router.push('/new')}
            aria-label={t('home.new')}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/25"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </motion.button>
        </motion.div>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-primary/10 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-5"
        >
          <p className="mb-1 text-xs text-muted-foreground">{t('home.monthlyActual')}</p>
          <div className="space-y-0.5">
            {displayedCurrencies.map((currency) => (
              <AnimatedNumber
                key={currency}
                value={stats.byCurrency[currency].monthlyActual}
                format={(amount) => formatPrice(amount, currency)}
                className="block text-3xl font-bold tabular-nums text-foreground"
              />
            ))}
          </div>
          <div className="mt-3 flex gap-4">
            <div>
              <p className="text-[10px] text-muted-foreground">{t('home.yearlyRemaining')}</p>
              {displayedCurrencies.map((currency) => (
                <AnimatedNumber
                  key={currency}
                  value={stats.byCurrency[currency].yearlyRemaining}
                  format={(amount) => formatPrice(amount, currency)}
                  className="block text-sm font-medium tabular-nums text-foreground"
                />
              ))}
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground">{t('stats.activeCount')}</p>
              <AnimatedNumber
                value={stats.count}
                format={(amount) => (lang === 'en' ? String(Math.round(amount)) : `${Math.round(amount)} 个`)}
                className="text-sm font-medium tabular-nums text-foreground"
              />
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground">{t('home.costPerDay')}</p>
              {displayedCurrencies.map((currency) => (
                <AnimatedNumber
                  key={currency}
                  value={stats.byCurrency[currency].monthlyActual / today.getDate()}
                  format={(amount) => formatPrice(amount, currency)}
                  className="block text-sm font-medium tabular-nums text-foreground"
                />
              ))}
            </div>
          </div>
        </motion.section>
      </div>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-foreground">{t('home.subscriptionList')}</h2>
        <span className="text-xs text-muted-foreground">
          {subscriptions.length} {t('home.items')}
        </span>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          <p>{loadError}</p>
          <button type="button" className="mt-2 font-medium underline" onClick={() => loadData()}>
            {t('common.retry')}
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-16 animate-pulse rounded-xl bg-secondary/50" />
          ))}
        </div>
      ) : (
        <SubscriptionList subscriptions={subscriptions} onSelect={setSelectedSub} onReload={() => loadData(false)} />
      )}

      {selectedSub && (
        <SubscriptionDetail
          subscription={selectedSub}
          open
          onClose={() => setSelectedSub(null)}
          onEdit={(subscription) => {
            router.push(`/edit/${subscription.id}`)
            setSelectedSub(null)
          }}
          onDeleted={() => loadData(false)}
        />
      )}
    </div>
  )
}
