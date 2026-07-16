'use client'

import { useEffect } from 'react'
import { useTranslation } from '@/lib/i18n-provider'

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useTranslation()
  useEffect(() => {
    console.error('Application route failed', { message: error.message, digest: error.digest })
  }, [error])

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p role="alert" className="text-sm text-destructive">
        {t('common.unexpectedError')}
      </p>
      <button
        type="button"
        onClick={reset}
        className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
      >
        {t('common.retry')}
      </button>
    </main>
  )
}
