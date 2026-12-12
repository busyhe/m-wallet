'use client'

import { useToday } from '@/lib/today'
import { motion } from 'framer-motion'
import type { Subscription } from '@/lib/types'
import { formatPrice, formatNextBilling, getCycleLabel, isExpired } from '@/lib/subscription-utils'
import { ServiceIcon } from './service-icon'
import { useTranslation } from '@/lib/i18n-provider'

interface SubscriptionCardProps {
  subscription: Subscription
  onClick?: () => void
  index?: number
}

export function SubscriptionCard({ subscription, onClick, index = 0 }: SubscriptionCardProps) {
  const { t } = useTranslation()
  const { name, icon, price, currency, cycle, color } = subscription
  const today = useToday()
  const nextBilling = formatNextBilling(subscription, t, today)
  const expired = isExpired(subscription, today)

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: 'spring',
        stiffness: 400,
        damping: 30,
        delay: Math.min(index, 8) * 0.04
      }}
      whileHover={{ y: -2, transition: { duration: 0.2 } }}
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      className={`group flex w-full items-center gap-3.5 p-3.5 text-left rounded-xl bg-card border border-border/50 hover:border-border hover:shadow-md transition-[border-color,box-shadow,background-color] duration-200 cursor-pointer ${expired ? 'bg-muted/60' : ''}`}
    >
      {/* Service icon */}
      <div
        className={`flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-lg ${expired ? 'grayscale opacity-40' : ''}`}
        style={{ backgroundColor: `${color}15` }}
      >
        <ServiceIcon icon={icon} name={name} color={color} size={20} />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className={`text-sm font-medium truncate ${expired ? 'text-muted-foreground/50' : 'text-foreground'}`}>
          {name}
        </p>
        {subscription.bundledServices && subscription.bundledServices.length > 0 ? (
          <div className="flex items-center mt-1 -space-x-1.5">
            {subscription.bundledServices.slice(0, 5).map((bs, i) => (
              <div
                key={`${bs.name}-${i}`}
                className="flex items-center justify-center w-5 h-5 rounded-full border-2 border-card"
                style={{ backgroundColor: `${bs.color}20`, zIndex: 5 - i }}
                title={bs.name}
              >
                <ServiceIcon icon={bs.icon} name={bs.name} color={bs.color} size={10} />
              </div>
            ))}
            {subscription.bundledServices.length > 5 && (
              <span className="text-[10px] text-muted-foreground ml-1.5">
                +{subscription.bundledServices.length - 5}
              </span>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground mt-0.5"></p>
        )}
      </div>

      {/* Price */}
      <div className="flex-shrink-0 text-right">
        <p className={`text-sm font-semibold ${expired ? 'text-muted-foreground/50' : 'text-foreground'}`}>
          {formatPrice(price, currency)}
          <span className={`text-[10px] ${expired ? 'text-muted-foreground/50' : 'text-muted-foreground'}`}>
            {' '}
            /{getCycleLabel(cycle, t)}
          </span>
        </p>
        <p className={`text-[10px] ${expired ? 'text-muted-foreground/50' : 'text-muted-foreground'}`}>{nextBilling}</p>
      </div>
    </motion.button>
  )
}
