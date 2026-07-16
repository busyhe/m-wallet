'use client'

import { GoogleAnalytics } from '@next/third-parties/google'
import { usePathname } from 'next/navigation'

export function Analytics() {
  const gaId = process.env.NEXT_PUBLIC_GA_ID
  const pathname = usePathname()

  if (!gaId || process.env.NEXT_PUBLIC_ANALYTICS_ENABLED !== 'true' || pathname === '/unlock') {
    return null
  }

  return <GoogleAnalytics gaId={gaId} />
}
