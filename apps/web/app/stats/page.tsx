import { connection } from 'next/server'
import { StatsPageView } from '@/components/stats-page-view'
import { getSubscriptions } from '@/lib/actions/subscriptions'

export default async function StatsPage() {
  await connection()
  return <StatsPageView initialResult={await getSubscriptions()} />
}
