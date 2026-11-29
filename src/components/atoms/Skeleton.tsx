import { cn } from '@/lib/cn'

export type SkeletonVariant = 'table-rows' | 'cards' | 'form' | 'text'

export interface SkeletonProps {
  variant?: SkeletonVariant
  rows?: number
  columns?: number
  className?: string
}

export function Skeleton({
  variant = 'text',
  rows = 5,
  columns = 4,
  className,
}: SkeletonProps) {
  if (variant === 'table-rows') {
    return (
      <div
        className={cn('w-full overflow-hidden rounded-box border border-base-300 bg-base-100', className)}
        role="status"
        aria-label="Memuat data tabel"
      >
        <div className="border-b border-base-300 bg-base-200/70 px-4 py-3">
          <div
            className="grid gap-4"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, colIdx) => (
              <div key={colIdx} className="skeleton h-4 w-24" />
            ))}
          </div>
        </div>
        <div className="divide-y divide-base-300">
          {Array.from({ length: rows }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              className="grid items-center gap-4 px-4 py-3.5"
              style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: columns }).map((_, colIdx) => (
                <div
                  key={colIdx}
                  className={cn(
                    'skeleton h-4',
                    colIdx === 0 ? 'w-3/4' : colIdx === columns - 1 ? 'w-16 justify-self-end' : 'w-2/3',
                  )}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (variant === 'cards') {
    return (
      <div
        className={cn('space-y-3', className)}
        role="status"
        aria-label="Memuat daftar data"
      >
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-box border border-base-300 bg-base-100 p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2 flex-1">
                <div className="skeleton h-4 w-2/3" />
                <div className="skeleton h-3.5 w-1/3" />
              </div>
              <div className="skeleton h-6 w-20" />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-base-300">
              <div className="skeleton h-3.5 w-24" />
              <div className="skeleton h-3.5 w-20 justify-self-end" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'form') {
    return (
      <div
        className={cn('space-y-5 rounded-box border border-base-300 bg-base-100 p-5', className)}
        role="status"
        aria-label="Memuat formulir"
      >
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="space-y-2">
            <div className="skeleton h-4 w-32" />
            <div className="skeleton h-11 w-full" />
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-2">
          <div className="skeleton h-11 w-24" />
          <div className="skeleton h-11 w-32" />
        </div>
      </div>
    )
  }

  return (
    <div className={cn('space-y-2.5', className)} role="status" aria-label="Memuat konten">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className={cn('skeleton h-4', idx === rows - 1 ? 'w-2/3' : 'w-full')}
        />
      ))}
    </div>
  )
}
