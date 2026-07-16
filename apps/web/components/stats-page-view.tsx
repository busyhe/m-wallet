'use client'

import { motion } from 'framer-motion'
import type { ActionResult } from '@/lib/action-result'
import type { Subscription } from '@/lib/types'
import { useTranslation } from '@/lib/i18n-provider'
import { StatsView } from './stats-view'

export function StatsPageView({ initialResult }: { initialResult: ActionResult<Subscription[]> }) {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-lg px-4">
      <div className="pb-4 pt-6">
        <motion.h1
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-lg font-semibold text-foreground"
        >
          {t('nav.stats')}
        </motion.h1>
      </div>
      {initialResult.ok ? (
        <StatsView subscriptions={initialResult.data} />
      ) : (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {initialResult.error.message}
        </p>
      )}
    </div>
  )
}
