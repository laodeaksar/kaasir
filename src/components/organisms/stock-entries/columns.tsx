import {
  DateCell,
  QuantityUnitCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type { DataTableColumnDef } from '@/components/organisms/data-table'
import type { StockEntryItem } from '@/queries/stock-entries'

const columnHelper = createDataTableColumnHelper<StockEntryItem>()

export function createStockEntryColumns(): Array<
  DataTableColumnDef<StockEntryItem>
> {
  return [
    columnHelper.accessor('productName', {
      header: 'Nama Barang',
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
      cell: (info) => (
        <span className="inline-flex items-center gap-0.5 font-semibold text-success">
          <span>+</span>
          <QuantityUnitCell
            value={info.getValue()}
            unit={info.row.original.productUnit}
            className="text-success"
          />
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
