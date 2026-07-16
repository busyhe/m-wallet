'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { translations, type Lang, type TranslationKey } from './i18n'

const LANGUAGE_KEY = 'm-wallet:language'

interface LanguageContextValue {
  lang: Lang
  setLang: (language: Lang) => void
  t: (key: TranslationKey | string) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children, defaultLanguage }: { children: React.ReactNode; defaultLanguage: Lang }) {
  const [lang, setLanguage] = useState<Lang>(defaultLanguage)

  useEffect(() => {
    const stored = localStorage.getItem(LANGUAGE_KEY)
    if (stored === 'en' || stored === 'zh') queueMicrotask(() => setLanguage(stored))
  }, [])

  const value = useMemo<LanguageContextValue>(() => {
    const setLang = (language: Lang) => {
      setLanguage(language)
      localStorage.setItem(LANGUAGE_KEY, language)
      document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN'
    }
    return {
      lang,
      setLang,
      t: (key) => (translations[lang] as Record<string, string>)[key] || key
    }
  }, [lang])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useTranslation(): LanguageContextValue {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useTranslation must be used within LanguageProvider')
  return context
}
