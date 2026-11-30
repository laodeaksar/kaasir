import {
  DateCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type { DataTableColumnDef } from '@/components/organisms/data-table'
import { formatQuantity, formatQuantityWithType } from '@/lib/products'
import type { StockEntryItem } from '@/queries/stock-entries'

const columnHelper = createDataTableColumnHelper<StockEntryItem>()

export function createStockEntryColumns(): Array<
  DataTableColumnDef<StockEntryItem>
> {
  return [
    columnHelper.accessor('productLabel', {
      header: 'Barang',
      meta: {
        mobileRole: 'title',
      },
      cell: (info) => (
        <span className="font-semibold text-base-content">
          {info.getValue()}
        </span>
      ),
    }),
    columnHelper.accessor('quantity', {
      header: 'Jumlah Masuk',
      meta: {
        align: 'right',
        mobileRole: 'primary',
      },
      cell: (info) => {
        const row = info.row.original
        const hasConversion = row.contentSize > 1
        return (
          <div className="text-right">
            <span className="font-semibold text-success tabular-nums">
              +
              {formatQuantityWithType(
                row.quantity,
                row.productType,
                row.contentSize,
              )}
            </span>
            {hasConversion && (
              <p className="text-xs text-base-content/65 tabular-nums">
                = +{formatQuantity(row.baseQuantity)} {row.baseUnit}
              </p>
            )}
          </div>
        )
      },
    }),
    columnHelper.accessor('baseQuantity', {
      header: 'Jumlah Dasar',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Jumlah Dasar',
      },
      cell: (info) => (
        <span className="font-medium text-base-content tabular-nums">
          +{formatQuantity(info.getValue())} {info.row.original.baseUnit}
        </span>
      ),
    }),
    columnHelper.accessor('entryDate', {
      header: 'Tanggal Masuk',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Tanggal Masuk',
      },
      cell: (info) => <DateCell value={info.getValue()} />,
    }),
    columnHelper.accessor('createdByName', {
      header: 'Dicatat Oleh',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Dicatat Oleh',
      },
      cell: (info) => (
        <span className="text-base-content/80">{info.getValue()}</span>
      ),
    }),
  ]
}
