'use client'

import * as React from 'react'
import { MotionConfig } from 'framer-motion'
import { ThemeProvider as NextThemesProvider } from 'next-themes'
import { LanguageProvider } from '@/lib/i18n-provider'
import type { Lang } from '@/lib/i18n'

export function Providers({ children, defaultLanguage }: { children: React.ReactNode; defaultLanguage: Lang }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      enableColorScheme
    >
      <LanguageProvider defaultLanguage={defaultLanguage}>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </LanguageProvider>
    </NextThemesProvider>
  )
}
