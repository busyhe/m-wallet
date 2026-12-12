import { connection } from 'next/server'
import { HomeView } from '@/components/home-view'
import { getSubscriptions } from '@/lib/actions/subscriptions'

export default async function HomePage() {
  await connection()
  return <HomeView initialResult={await getSubscriptions()} />
}
