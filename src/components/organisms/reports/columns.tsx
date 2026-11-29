import {
  DateCell,
  QuantityUnitCell,
  RupiahCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type { DataTableColumnDef } from '@/components/organisms/data-table'
import { cn } from '@/lib/cn'
import { formatNumber } from '@/lib/format'
import type {
  BestSellerRow,
  CurrentStockRow,
  StockInReportRow,
} from '@/queries/reports'

const bestSellerHelper = createDataTableColumnHelper<BestSellerRow>()
const stockInHelper = createDataTableColumnHelper<StockInReportRow>()
const currentStockHelper = createDataTableColumnHelper<CurrentStockRow>()

export function createBestSellerColumns(): Array<
  DataTableColumnDef<BestSellerRow>
> {
  return [
    bestSellerHelper.accessor('productName', {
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
    bestSellerHelper.accessor('totalQuantity', {
      header: 'Jumlah Terjual',
      meta: {
        align: 'right',
        mobileRole: 'primary',
      },
      cell: (info) => (
        <QuantityUnitCell
          value={info.getValue()}
          unit={info.row.original.unit}
        />
      ),
    }),
    bestSellerHelper.accessor('transactionCount', {
      header: 'Jumlah Transaksi',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Transaksi',
      },
      cell: (info) => (
        <span className="tabular-nums text-base-content/80">
          {formatNumber(info.getValue())} kali
        </span>
      ),
    }),
    bestSellerHelper.accessor('totalRevenue', {
      header: 'Nilai Penjualan',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Nilai Penjualan',
      },
      cell: (info) => (
        <RupiahCell value={info.getValue()} className="text-primary font-semibold" />
      ),
    }),
  ]
}

export function createStockInColumns(): Array<
  DataTableColumnDef<StockInReportRow>
> {
  return [
    stockInHelper.accessor('productName', {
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
    stockInHelper.accessor('totalQuantity', {
      header: 'Total Masuk',
      meta: {
        align: 'right',
        mobileRole: 'primary',
      },
      cell: (info) => (
        <QuantityUnitCell
          value={info.getValue()}
          unit={info.row.original.unit}
        />
      ),
    }),
    stockInHelper.accessor('entryCount', {
      header: 'Frekuensi Catat',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Frekuensi',
      },
      cell: (info) => (
        <span className="tabular-nums text-base-content/80">
          {formatNumber(info.getValue())} kali
        </span>
      ),
    }),
    stockInHelper.accessor('lastEntryDate', {
      header: 'Masuk Terakhir',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Masuk Terakhir',
      },
      cell: (info) => <DateCell value={info.getValue()} />,
    }),
  ]
}

export function createCurrentStockColumns(): Array<
  DataTableColumnDef<CurrentStockRow>
> {
  return [
    currentStockHelper.accessor('productName', {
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
    currentStockHelper.accessor('stock', {
      header: 'Stok Saat Ini',
      meta: {
        align: 'right',
        mobileRole: 'primary',
      },
      cell: (info) => {
        const value = info.getValue()
        return (
          <QuantityUnitCell
            value={value}
            unit={info.row.original.unit}
            className={cn(value <= 0 && 'text-error')}
          />
        )
      },
    }),
    currentStockHelper.accessor('sellPrice', {
      header: 'Harga Jual',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Harga Jual',
      },
      cell: (info) => (
        <RupiahCell value={info.getValue()} className="text-base-content/85" />
      ),
    }),
    currentStockHelper.accessor('updatedAt', {
      header: 'Terakhir Diperbarui',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Diperbarui',
      },
      cell: (info) => <DateCell value={info.getValue()} includeTime />,
    }),
  ]
}
