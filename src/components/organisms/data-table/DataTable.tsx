import type { ReactNode } from 'react'
import { flexRender, useTable } from '@tanstack/react-table'
import type { RowData } from '@tanstack/react-table'
import { cn } from '@/lib/cn'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'
import { DataTablePagination } from './DataTablePagination'
import {
  DataTableEmptyState,
  DataTableErrorState,
  DataTableLoadingState,
} from './DataTableStates'
import type { DataTableEmptyConfig } from './DataTableStates'
import { dataTableFeatures } from './types'
import type { DataTableColumnDef, DataTableColumnMeta } from './types'

export interface DataTableProps<TData extends RowData> {
  columns: ReadonlyArray<DataTableColumnDef<TData>>
  data: ReadonlyArray<TData>
  total: number
  page: number
  pageSize?: number
  onPageChange: (nextPage: number) => void
  getRowId?: (row: TData, index: number) => string
  toolbar?: ReactNode
  isLoading?: boolean
  isError?: boolean
  errorMessage?: string
  onRetry?: () => void
  hasActiveSearch?: boolean
  emptyState: DataTableEmptyConfig
  searchEmptyState?: {
    title?: string
    description?: string
    onResetSearch?: () => void
  }
  skeletonRows?: number
  className?: string
}

function getAlignClass(align?: DataTableColumnMeta['align']): string {
  if (align === 'right') return 'text-right'
  if (align === 'center') return 'text-center'
  return 'text-left'
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  total,
  page,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
  getRowId,
  toolbar,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
  hasActiveSearch = false,
  emptyState,
  searchEmptyState,
  skeletonRows = 5,
  className,
}: DataTableProps<TData>) {
  const table = useTable({
    features: dataTableFeatures,
    columns: columns as Array<DataTableColumnDef<TData>>,
    data: data as Array<TData>,
    getRowId,
  })

  const rows = table.getCoreRowModel().rows
  const headerGroups = table.getHeaderGroups()

  return (
    <div className={cn('space-y-4', className)}>
      {toolbar}

      {isLoading ? (
        <DataTableLoadingState
          columnsCount={columns.length}
          rowsCount={skeletonRows}
        />
      ) : isError ? (
        <DataTableErrorState message={errorMessage} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <DataTableEmptyState
          hasActiveSearch={hasActiveSearch}
          empty={emptyState}
          searchEmpty={searchEmptyState}
        />
      ) : (
        <>
          {/* Tampilan tabel di desktop */}
          <div className="hidden md:block overflow-x-auto rounded-box border border-base-300 bg-base-100">
            <table className="table w-full">
              <thead className="bg-base-200/80 text-xs font-semibold text-base-content/75">
                {headerGroups.map((headerGroup) => (
                  <tr key={headerGroup.id} className="border-b border-base-300">
                    {headerGroup.headers.map((header) => {
                      const meta = header.column.columnDef.meta as
                        | DataTableColumnMeta
                        | undefined
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          className={cn(
                            'px-4 py-3 whitespace-nowrap',
                            getAlignClass(meta?.align),
                            meta?.headerClassName,
                          )}
                        >
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                        </th>
                      )
                    })}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-base-300 text-sm">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-base-200/50 transition-colors"
                  >
                    {row.getAllCells().map((cell) => {
                      const meta = cell.column.columnDef.meta as
                        | DataTableColumnMeta
                        | undefined
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'px-4 py-3 align-middle',
                            getAlignClass(meta?.align),
                            meta?.cellClassName,
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tampilan kartu di HP */}
          <div className="space-y-3 md:hidden">
            {rows.map((row) => {
              const cells = row.getAllCells()
              const titleCell =
                cells.find(
                  (c) =>
                    (c.column.columnDef.meta as DataTableColumnMeta | undefined)
                      ?.mobileRole === 'title',
                ) ?? cells[0]

              const primaryCells = cells.filter(
                (c) =>
                  c.id !== titleCell?.id &&
                  (c.column.columnDef.meta as DataTableColumnMeta | undefined)
                    ?.mobileRole === 'primary',
              )

              const actionsCell = cells.find(
                (c) =>
                  (c.column.columnDef.meta as DataTableColumnMeta | undefined)
                    ?.mobileRole === 'actions',
              )

              const detailCells = cells.filter((c) => {
                if (c.id === titleCell?.id || c.id === actionsCell?.id) {
                  return false
                }
                const role = (
                  c.column.columnDef.meta as DataTableColumnMeta | undefined
                )?.mobileRole
                return role !== 'primary' && role !== 'hidden'
              })

              return (
                <article
                  key={row.id}
                  className="rounded-box border border-base-300 bg-base-100 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      {titleCell && (
                        <div className="text-base font-semibold text-base-content leading-snug">
                          {flexRender(
                            titleCell.column.columnDef.cell,
                            titleCell.getContext(),
                          )}
                        </div>
                      )}
                      {primaryCells.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-base-content">
                          {primaryCells.map((cell) => (
                            <div key={cell.id}>
                              {flexRender(
                                cell.column.columnDef.cell,
                                cell.getContext(),
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {actionsCell && (
                      <div className="shrink-0">
                        {flexRender(
                          actionsCell.column.columnDef.cell,
                          actionsCell.getContext(),
                        )}
                      </div>
                    )}
                  </div>

                  {detailCells.length > 0 && (
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-base-300 pt-2.5 text-xs">
                      {detailCells.map((cell) => {
                        const meta = cell.column.columnDef.meta as
                          | DataTableColumnMeta
                          | undefined
                        const headerLabel =
                          meta?.mobileLabel ??
                          (typeof cell.column.columnDef.header === 'string'
                            ? cell.column.columnDef.header
                            : cell.column.id)

                        return (
                          <div key={cell.id} className="space-y-0.5 min-w-0">
                            <dt className="text-base-content/60 truncate">
                              {headerLabel}
                            </dt>
                            <dd className="text-base-content font-medium">
                              {flexRender(
                                cell.column.columnDef.cell,
                                cell.getContext(),
                              )}
                            </dd>
                          </div>
                        )
                      })}
                    </dl>
                  )}
                </article>
              )
            })}
          </div>

          <DataTablePagination
            page={page}
            total={total}
            pageSize={pageSize}
            onPageChange={onPageChange}
          />
        </>
      )}
    </div>
  )
}
