import { HomeView } from '@/components/home-view'
import { getSubscriptions } from '@/lib/actions/subscriptions'

export default async function HomePage() {
  return <HomeView initialResult={await getSubscriptions()} />
}
