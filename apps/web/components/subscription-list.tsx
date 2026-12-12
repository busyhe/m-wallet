'use client'

import { useState, useMemo, useCallback, useRef } from 'react'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
  sortableKeyboardCoordinates
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { motion, AnimatePresence } from 'framer-motion'
import { GripVertical } from 'lucide-react'
import type { Subscription } from '@/lib/types'
import { reorderSubscriptions } from '@/lib/actions/subscriptions'
import { useSortMode } from '@/lib/hooks/use-sort-mode'
import { SubscriptionCard } from './subscription-card'
import { useTranslation } from '@/lib/i18n-provider'

interface SubscriptionListProps {
  subscriptions: Subscription[]
  onSelect: (sub: Subscription) => void
  onReload: () => Promise<void>
}

// Sortable wrapper for subscription card
function SortableSubscriptionCard({
  subscription,
  onClick,
  index,
  dragMode,
  saving
}: {
  subscription: Subscription
  onClick: () => void
  index: number
  dragMode: boolean
  saving: boolean
}) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: subscription.id,
    disabled: !dragMode || saving
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition
  }

  return (
    <div ref={setNodeRef} style={style} className={`relative ${isDragging ? 'opacity-40' : ''}`}>
      <div className="flex items-center gap-1">
        {dragMode && (
          <button
            type="button"
            aria-label={`${t('home.reorder')} · ${subscription.name}`}
            disabled={saving}
            className="touch-none disabled:cursor-wait disabled:opacity-40 rounded-lg p-2 text-muted-foreground hover:bg-secondary"
            onClick={(event) => event.stopPropagation()}
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <SubscriptionCard subscription={subscription} onClick={onClick} index={index} />
        </div>
      </div>
    </div>
  )
}

export function SubscriptionList({ subscriptions: initialSubs, onSelect, onReload }: SubscriptionListProps) {
  const { t } = useTranslation()
  const savingRef = useRef(false)
  const [saving, setSaving] = useState(false)
  const [localOrder, setLocalOrder] = useState<{ source: Subscription[]; items: Subscription[] } | null>(null)
  const subscriptions = localOrder?.source === initialSubs ? localOrder.items : initialSubs
  const { sortMode } = useSortMode()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [reorderError, setReorderError] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 }
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const sortedSubscriptions = useMemo(() => {
    const items = [...subscriptions]
    switch (sortMode) {
      case 'price-desc':
        return items.sort((a, b) => b.price - a.price)
      case 'price-asc':
        return items.sort((a, b) => a.price - b.price)
      case 'name-asc':
        return items.sort((a, b) => a.name.localeCompare(b.name))
      case 'name-desc':
        return items.sort((a, b) => b.name.localeCompare(a.name))
      default:
        return items
    }
  }, [subscriptions, sortMode])

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(String(event.active.id))
  }, [])

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      setActiveId(null)
      const { active, over } = event
      if (savingRef.current || !over || active.id === over.id) return

      const oldIndex = subscriptions.findIndex((s) => s.id === active.id)
      const newIndex = subscriptions.findIndex((s) => s.id === over.id)
      if (oldIndex < 0 || newIndex < 0 || sortMode !== 'custom') return
      savingRef.current = true
      setSaving(true)
      setLocalOrder({ source: initialSubs, items: arrayMove(subscriptions, oldIndex, newIndex) })
      setReorderError(null)
      try {
        const result = await reorderSubscriptions(
          subscriptions.map((s) => s.id),
          oldIndex,
          newIndex
        )
        if (!result.ok) throw new Error(result.error.code)
      } catch {
        // Restore the previous confirmed order immediately, then reconcile a
        // changed list or partial rollback with the server before another drag.
        setLocalOrder({ source: initialSubs, items: subscriptions })
        setReorderError(t('home.reorderFailed'))
        try {
          await onReload()
        } catch {
          setReorderError(t('home.reloadFailed'))
        }
      } finally {
        savingRef.current = false
        setSaving(false)
      }
    },
    [initialSubs, onReload, sortMode, subscriptions, t]
  )

  const activeSub = activeId ? subscriptions.find((s) => s.id === activeId) : null
  const isDragMode = sortMode === 'custom'

  return (
    <div className="space-y-3">
      {saving && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('home.savingOrder')}
        </p>
      )}
      {reorderError && (
        <p role="alert" className="text-sm text-destructive">
          {reorderError}
        </p>
      )}
      {/* Subscription list */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragCancel={() => setActiveId(null)}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={sortedSubscriptions.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            <AnimatePresence mode="popLayout">
              {sortedSubscriptions.map((sub, i) => (
                <SortableSubscriptionCard
                  key={sub.id}
                  subscription={sub}
                  onClick={() => onSelect(sub)}
                  index={i}
                  dragMode={isDragMode}
                  saving={saving}
                />
              ))}
            </AnimatePresence>
          </div>
        </SortableContext>

        <DragOverlay>
          {activeSub && (
            <div className="opacity-90 shadow-xl rounded-xl">
              <SubscriptionCard subscription={activeSub} />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {sortedSubscriptions.length === 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-12 text-muted-foreground text-sm"
        >
          {t('home.empty')}
        </motion.div>
      )}
    </div>
  )
}
