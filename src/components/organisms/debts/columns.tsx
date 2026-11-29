import { Banknote, Eye, Phone } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import {
  DateCell,
  RowActionsCell,
  RupiahCell,
  StatusBadgeCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type { DataTableColumnDef } from '@/components/organisms/data-table'
import { cn } from '@/lib/cn'
import type { DebtSummaryRow } from '@/queries/debts'

const columnHelper = createDataTableColumnHelper<DebtSummaryRow>()

export interface DebtColumnHandlers {
  onOpenDetail: (row: DebtSummaryRow) => void
}

export function createDebtColumns(
  handlers: DebtColumnHandlers,
): Array<DataTableColumnDef<DebtSummaryRow>> {
  return [
    columnHelper.accessor('customerName', {
      header: 'Pembeli',
      meta: {
        mobileRole: 'title',
      },
      cell: (info) => {
        const row = info.row.original
        return (
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => handlers.onOpenDetail(row)}
              className="text-left font-semibold text-base-content hover:text-primary transition-colors cursor-pointer"
            >
              {row.customerName}
            </button>
            {row.customerPhone && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-base-content/65 tabular-nums">
                <Phone className="size-3 shrink-0" aria-hidden="true" />
                <span>{row.customerPhone}</span>
              </p>
            )}
          </div>
        )
      },
    }),
    columnHelper.accessor('totalDebt', {
      header: 'Total Utang',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Total Utang',
      },
      cell: (info) => (
        <RupiahCell
          value={info.getValue()}
          className="text-base-content/80"
        />
      ),
    }),
    columnHelper.accessor('totalPaid', {
      header: 'Sudah Dibayar',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Sudah Dibayar',
      },
      cell: (info) => (
        <RupiahCell
          value={info.getValue()}
          className="text-base-content/75"
        />
      ),
    }),
    columnHelper.accessor('remainingDebt', {
      header: 'Sisa Utang',
      meta: {
        align: 'right',
        mobileRole: 'primary',
      },
      cell: (info) => {
        const value = info.getValue()
        return (
          <RupiahCell
            value={value}
            className={cn(
              'font-bold',
              value > 0 ? 'text-error' : 'text-success',
            )}
          />
        )
      },
    }),
    columnHelper.accessor('status', {
      header: 'Status',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Status',
      },
      cell: (info) => <StatusBadgeCell status={info.getValue()} />,
    }),
    columnHelper.accessor('lastSaleDate', {
      header: 'Utang Terakhir',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Utang Terakhir',
      },
      cell: (info) => <DateCell value={info.getValue()} />,
    }),
    columnHelper.display({
      id: 'actions',
      header: 'Aksi',
      meta: {
        align: 'right',
        mobileRole: 'actions',
      },
      cell: (info) => {
        const row = info.row.original
        const isUnpaid = row.remainingDebt > 0
        return (
          <RowActionsCell>
            <Button
              type="button"
              variant={isUnpaid ? 'primary' : 'outline'}
              size="sm"
              onClick={() => handlers.onOpenDetail(row)}
              leftIcon={
                isUnpaid ? (
                  <Banknote className="size-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="size-3.5" aria-hidden="true" />
                )
              }
            >
              {isUnpaid ? 'Rincian & Bayar' : 'Rincian'}
            </Button>
          </RowActionsCell>
        )
      },
    }),
  ]
}
