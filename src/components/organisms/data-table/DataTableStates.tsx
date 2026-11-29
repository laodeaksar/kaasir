import type { ReactNode } from 'react'
import { AlertCircle, RotateCcw, SearchX } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import { EmptyState } from '@/components/molecules/EmptyState'

export interface DataTableLoadingStateProps {
  columnsCount: number
  rowsCount?: number
}

export function DataTableLoadingState({
  columnsCount,
  rowsCount = 5,
}: DataTableLoadingStateProps) {
  return (
    <>
      <div className="hidden md:block">
        <Skeleton
          variant="table-rows"
          columns={Math.max(2, Math.min(columnsCount, 6))}
          rows={rowsCount}
        />
      </div>
      <div className="md:hidden">
        <Skeleton variant="cards" rows={Math.min(rowsCount, 4)} />
      </div>
    </>
  )
}

export interface DataTableEmptyConfig {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}

export interface DataTableEmptyStateProps {
  hasActiveSearch: boolean
  empty: DataTableEmptyConfig
  searchEmpty?: {
    title?: string
    description?: string
    onResetSearch?: () => void
  }
}

export function DataTableEmptyState({
  hasActiveSearch,
  empty,
  searchEmpty,
}: DataTableEmptyStateProps) {
  if (hasActiveSearch) {
    return (
      <EmptyState
        icon={<SearchX className="size-6" aria-hidden="true" />}
        title={searchEmpty?.title ?? 'Data tidak ditemukan'}
        description={
          searchEmpty?.description ??
          'Tidak ada data yang cocok dengan kata kunci atau filter yang dipilih.'
        }
        action={
          searchEmpty?.onResetSearch ? (
            <Button variant="outline" onClick={searchEmpty.onResetSearch}>
              Reset Pencarian
            </Button>
          ) : undefined
        }
      />
    )
  }

  return (
    <EmptyState
      icon={empty.icon}
      title={empty.title}
      description={empty.description}
      action={empty.action}
    />
  )
}

export interface DataTableErrorStateProps {
  title?: string
  message?: string
  onRetry?: () => void
}

export function DataTableErrorState({
  title = 'Gagal memuat data',
  message = 'Terjadi gangguan saat mengambil data. Silakan coba lagi.',
  onRetry,
}: DataTableErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-box border border-error/30 bg-base-100 px-6 py-12 text-center"
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-box bg-error/15 text-error">
        <AlertCircle className="size-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-base-content">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-base-content/70 leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <div className="mt-5">
          <Button
            variant="outline"
            onClick={onRetry}
            leftIcon={<RotateCcw className="size-4" aria-hidden="true" />}
          >
            Coba Lagi
          </Button>
        </div>
      )}
    </div>
  )
}
