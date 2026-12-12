import { Metadata, Viewport } from 'next'
import '@workspace/ui/globals.css'
import { Providers } from '@/components/providers'
import { Analytics } from '@/components/analytics'
import { siteConfig } from '@/config/site'
import { localDayKey } from '@/lib/calendar'
import { TodayProvider } from '@/lib/today'
import { AppShell } from '@/components/app-shell'
import { getDefaultLanguage, t } from '@/lib/i18n'

export const metadata: Metadata = {
  title: {
    default: t('meta.title'),
    template: `%s - ${t('meta.title')}`
  },
  metadataBase: new URL(siteConfig.url),
  description: t('meta.description'),
  keywords: [
    'subscription manager',
    'wallet',
    '订阅管理',
    '费用追踪',
    'Notion',
    'expense tracker',
    '订阅费用',
    'M-Wallet'
  ],
  authors: [{ name: 'busyhe', url: 'https://github.com/busyhe' }],
  creator: 'busyhe',
  openGraph: {
    type: 'website',
    locale: t('settings.language') === 'Language' ? 'en_US' : 'zh_CN',
    url: siteConfig.url,
    title: t('meta.title'),
    description: t('meta.ogDescription'),
    siteName: siteConfig.name
  },
  twitter: {
    card: 'summary',
    title: t('meta.title'),
    description: t('meta.twitterDescription'),
    creator: '@busyhe_'
  },
  icons: {
    icon: '/icon-192.png',
    shortcut: '/icon-192.png',
    apple: '/apple-touch-icon.png'
  },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'M-Wallet'
  },
  formatDetection: {
    telephone: false
  },
  robots: {
    index: false,
    follow: false
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f9fa' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0b' }
  ]
}

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  const language = getDefaultLanguage()
  return (
    <html lang={language === 'en' ? 'en' : 'zh-CN'} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <Providers defaultLanguage={language}>
          <TodayProvider initialDay={localDayKey()}>
            <AppShell>{children}</AppShell>
          </TodayProvider>
        </Providers>
        <Analytics />
      </body>
    </html>
  )
}
