import { notFound } from 'next/navigation'
import { SubscriptionForm } from '@/components/subscription-form'
import { getSubscription } from '@/lib/actions/subscriptions'

interface EditSubscriptionPageProps {
  params: Promise<{ id: string }>
}

export default async function EditSubscriptionPage({ params }: EditSubscriptionPageProps) {
  const { id } = await params
  const result = await getSubscription(id)

  if (!result.ok) {
    throw new Error(result.error.message)
  }

  if (!result.data) {
    notFound()
  }

  return <SubscriptionForm editData={result.data} />
}
