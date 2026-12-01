import {
  DateCell,
  RupiahCell,
  StatusBadgeCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type { DataTableColumnDef } from '@/components/organisms/data-table'
import { formatRupiah } from '@/lib/format'
import { formatQuantity } from '@/lib/products'
import type { SaleHistoryItem } from '@/queries/sales'

const columnHelper = createDataTableColumnHelper<SaleHistoryItem>()

export function createSaleHistoryColumns(): Array<
  DataTableColumnDef<SaleHistoryItem>
> {
  return [
    columnHelper.accessor('saleDate', {
      header: 'Waktu Transaksi',
      meta: {
        mobileRole: 'title',
      },
      cell: (info) => (
        <DateCell
          value={info.getValue()}
          includeTime
          className="font-semibold text-base-content"
        />
      ),
    }),
    columnHelper.display({
      id: 'itemsSummary',
      header: 'Daftar Barang',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Barang',
      },
      cell: (info) => {
        const items = info.row.original.items
        if (items.length === 0) {
          return <span className="text-base-content/50">-</span>
        }

        const preview = items.slice(0, 2)
        const remaining = items.length - preview.length

        return (
          <div className="space-y-0.5 text-xs sm:text-sm text-base-content/85">
            {preview.map((item, idx) => (
              <p key={`${item.productLabel}-${idx}`} className="leading-snug">
                <span className="font-medium text-base-content">
                  {item.productLabel}
                </span>{' '}
                <span className="tabular-nums text-base-content/70">
                  × {formatQuantity(item.quantity)} {item.productType}
                  {item.contentSize > 1
                    ? ` (= ${formatQuantity(item.baseQuantity)} ${item.baseUnit})`
                    : ''}
                </span>
              </p>
            ))}
            {remaining > 0 && (
              <p className="text-xs text-base-content/60">
                +{remaining} barang lainnya
              </p>
            )}
          </div>
        )
      },
    }),
    columnHelper.accessor('paymentStatus', {
      header: 'Pembayaran',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Pembayaran',
      },
      cell: (info) => {
        const sale = info.row.original
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadgeCell status={sale.paymentStatus} />
              {sale.paymentStatus !== 'lunas' && sale.customerName && (
                <span className="text-xs font-medium text-base-content/75">
                  {sale.customerName}
                </span>
              )}
            </div>
            {sale.paymentStatus === 'cicil' && (
              <div className="text-xs leading-snug text-base-content/70 tabular-nums">
                <span>Dibayar awal: {formatRupiah(sale.paidAmount)}</span>
                <span className="mx-1 text-base-content/40">·</span>
                <span className="font-medium text-warning">
                  Sisa utang: {formatRupiah(sale.remainingDebt)}
                </span>
              </div>
            )}
          </div>
        )
      },
    }),
    columnHelper.accessor('total', {
      header: 'Total',
      meta: {
        align: 'right',
        mobileRole: 'primary',
      },
      cell: (info) => (
        <RupiahCell
          value={info.getValue()}
          className="font-semibold text-base-content"
        />
      ),
    }),
    columnHelper.accessor('createdByName', {
      header: 'Kasir',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Kasir',
      },
      cell: (info) => (
        <span className="text-base-content/75">{info.getValue()}</span>
      ),
    }),
  ]
}
