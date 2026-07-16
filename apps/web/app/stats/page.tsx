import { StatsPageView } from '@/components/stats-page-view'
import { getSubscriptions } from '@/lib/actions/subscriptions'

export default async function StatsPage() {
  return <StatsPageView initialResult={await getSubscriptions()} />
}
