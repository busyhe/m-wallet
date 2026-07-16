'use client'

import { useState, useEffect } from 'react'
import { Icon, loadIcon, type IconifyIcon } from '@iconify/react'

interface ServiceIconProps {
  icon?: string | null
  name: string
  color: string
  size?: number
  className?: string
}

/**
 * Unified service icon component.
 * Supports both iconify slug (e.g. 'simple-icons:netflix') and legacy URL formats.
 * Falls back to the first character of the service name when icon is unavailable or fails to load.
 */
export function ServiceIcon({ icon, name, color, size = 20, className }: ServiceIconProps) {
  const [failedIcon, setFailedIcon] = useState<string | null>(null)
  const [loadedIcon, setLoadedIcon] = useState<{ source: string; data: IconifyIcon } | null>(null)

  // Use the first letter of the name as a fallback. Default to '?' if name is missing.
  const fallbackLetter = (name?.trim()?.[0] || '?').toUpperCase()

  useEffect(() => {
    let active = true
    if (!icon || icon.startsWith('http')) return
    loadIcon(icon)
      .then((data) => {
        if (!active) return
        setLoadedIcon({ source: icon, data })
      })
      .catch(() => {
        if (active) setFailedIcon(icon)
      })
    return () => {
      active = false
    }
  }, [icon])

  const renderFallback = () => (
    <span
      className={`font-semibold flex items-center justify-center ${className || ''}`}
      style={{
        color,
        fontSize: `${Math.round(size * 0.8)}px`,
        width: size,
        height: size,
        lineHeight: 1
      }}
    >
      {fallbackLetter}
    </span>
  )

  // If there's an error or no icon, show the fallback letter
  if (failedIcon === icon || !icon || typeof icon !== 'string') {
    return renderFallback()
  }

  // Legacy URL format: render as img tag for backward compatibility
  if (icon.startsWith('http')) {
    return (
      // Arbitrary legacy URLs come from the user's private Notion database and cannot be allow-listed for next/image.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={icon}
        alt={name}
        width={size}
        height={size}
        className={`object-contain ${className || ''}`}
        loading="lazy"
        decoding="async"
        onError={() => setFailedIcon(icon)}
      />
    )
  }

  if (loadedIcon?.source !== icon) return renderFallback()

  return <Icon icon={loadedIcon.data} width={size} height={size} style={{ color }} className={className} />
}
