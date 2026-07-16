'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { verifyPassword } from '@/lib/actions/auth'
import { Lock, Eye, EyeOff } from 'lucide-react'
import { useTranslation } from '@/lib/i18n-provider'

interface LockScreenProps {
  onUnlocked: () => void
}

export function LockScreen({ onUnlocked }: LockScreenProps) {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!password || loading) return
    setLoading(true)
    setError(false)
    try {
      if (await verifyPassword(password)) {
        onUnlocked()
      } else {
        setError(true)
        setPassword('')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-background"
    >
      <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-primary/5 blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] rounded-full bg-chart-2/5 blur-3xl" />
      </div>

      <form onSubmit={handleSubmit} className="relative z-10 flex w-full max-w-xs flex-col items-center gap-8 px-4">
        <motion.div
          animate={error ? { x: [-12, 12, -8, 8, -4, 4, 0] } : {}}
          className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10"
        >
          <Lock className="h-7 w-7 text-primary" aria-hidden="true" />
        </motion.div>

        <div className="text-center">
          <h1 className="text-xl font-semibold text-foreground">{t('auth.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('auth.enterPassword')}</p>
        </div>

        <div className="relative w-full">
          <label htmlFor="unlock-password" className="sr-only">
            {t('auth.enterPassword')}
          </label>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary/60 px-4 py-3">
            <input
              id="unlock-password"
              autoFocus
              autoComplete="current-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              maxLength={128}
              onChange={(event) => {
                setPassword(event.target.value)
                setError(false)
              }}
              className="flex-1 bg-transparent text-center text-lg tracking-widest text-foreground outline-none"
            />
            <button
              type="button"
              aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              onClick={() => setShowPassword((visible) => !visible)}
              className="p-1 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <AnimatePresence>
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                role="alert"
                className="absolute -bottom-6 left-0 right-0 text-center text-xs text-destructive"
              >
                {t('auth.incorrect')}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          type="submit"
          disabled={loading || !password}
          className="w-full rounded-xl bg-primary py-3 text-sm font-medium text-primary-foreground disabled:opacity-40"
        >
          {loading ? t('auth.unlocking') : t('auth.unlock')}
        </motion.button>
      </form>
    </motion.main>
  )
}
