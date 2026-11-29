import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'

export interface DataTablePaginationProps {
  page: number
  total: number
  pageSize?: number
  onPageChange: (nextPage: number) => void
  className?: string
}

function getVisiblePages(current: number, totalPages: number): ReadonlyArray<number | 'ellipsis'> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  const pages: Array<number | 'ellipsis'> = [1]

  if (current > 3) {
    pages.push('ellipsis')
  }

  const start = Math.max(2, current - 1)
  const end = Math.min(totalPages - 1, current + 1)

  for (let p = start; p <= end; p++) {
    pages.push(p)
  }

  if (current < totalPages - 2) {
    pages.push('ellipsis')
  }

  pages.push(totalPages)
  return pages
}

export function DataTablePagination({
  page,
  total,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
  className,
}: DataTablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const startRow = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const endRow = Math.min(safePage * pageSize, total)
  const visiblePages = getVisiblePages(safePage, totalPages)

  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-3 text-sm text-base-content/75',
        className,
      )}
    >
      <p className="tabular-nums text-xs sm:text-sm">
        {total === 0 ? (
          'Menampilkan 0 data'
        ) : (
          <>
            Menampilkan <span className="font-semibold text-base-content">{formatNumber(startRow)}–{formatNumber(endRow)}</span> dari{' '}
            <span className="font-semibold text-base-content">{formatNumber(total)}</span> data
          </>
        )}
      </p>

      <nav
        aria-label="Navigasi halaman"
        className="flex items-center justify-between gap-2 sm:justify-end"
      >
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="btn btn-outline border-base-300 btn-sm min-h-10 gap-1 whitespace-nowrap"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span>Sebelumnya</span>
        </button>

        <div className="hidden sm:flex items-center gap-1">
          {visiblePages.map((item, idx) =>
            item === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-2 text-base-content/50"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-current={item === safePage ? 'page' : undefined}
                className={cn(
                  'btn btn-sm min-h-10 min-w-10 tabular-nums',
                  item === safePage
                    ? 'btn-primary'
                    : 'btn-ghost text-base-content',
                )}
              >
                {item}
              </button>
            ),
          )}
        </div>

        <span className="text-xs font-medium tabular-nums sm:hidden">
          Hal. {safePage} / {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="btn btn-outline border-base-300 btn-sm min-h-10 gap-1 whitespace-nowrap"
        >
          <span>Berikutnya</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </nav>
    </div>
  )
}
