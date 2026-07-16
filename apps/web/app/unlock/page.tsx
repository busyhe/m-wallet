'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { LockScreen } from '@/components/lock-screen'

function UnlockContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestedPath = searchParams.get('next')
  const nextPath = requestedPath?.startsWith('/') && !requestedPath.startsWith('//') ? requestedPath : '/'

  return (
    <LockScreen
      onUnlocked={() => {
        router.replace(nextPath)
        router.refresh()
      }}
    />
  )
}

export default function UnlockPage() {
  return (
    <Suspense>
      <UnlockContent />
    </Suspense>
  )
}
