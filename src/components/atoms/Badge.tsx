import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type BadgeTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'

export interface BadgeProps {
  tone?: BadgeTone
  soft?: boolean
  size?: 'sm' | 'md'
  className?: string
  children: ReactNode
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'badge-neutral',
  primary: 'badge-primary',
  success: 'badge-success',
  warning: 'badge-warning',
  error: 'badge-error',
  info: 'badge-info',
}

export function Badge({
  tone = 'neutral',
  soft = true,
  size = 'sm',
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'badge font-medium whitespace-nowrap shrink-0',
        soft && 'badge-soft',
        size === 'sm' ? 'badge-sm py-2.5 px-2.5 text-xs' : 'badge-md py-3 px-3 text-xs',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
