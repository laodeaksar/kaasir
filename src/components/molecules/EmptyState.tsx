import type { ReactNode } from 'react'
import { Inbox } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
  className?: string
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center rounded-box border border-base-300 bg-base-100 px-6 py-12',
        className,
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-box bg-base-200 text-base-content/70">
        {icon ?? <Inbox className="size-6" aria-hidden="true" />}
      </div>
      <h3 className="text-base font-semibold text-base-content">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-base-content/70 leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
