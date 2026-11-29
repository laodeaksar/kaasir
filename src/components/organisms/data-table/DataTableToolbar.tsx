import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface DataTableToolbarProps {
  search?: ReactNode
  filters?: ReactNode
  actions?: ReactNode
  className?: string
}

export function DataTableToolbar({
  search,
  filters,
  actions,
  className,
}: DataTableToolbarProps) {
  if (!search && !filters && !actions) {
    return null
  }

  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
        {search}
        {filters && (
          <div className="flex flex-wrap items-center gap-2">{filters}</div>
        )}
      </div>

      {actions && (
        <div className="flex items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  )
}
