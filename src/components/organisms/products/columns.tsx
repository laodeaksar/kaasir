import { Pencil, Power, Trash2 } from 'lucide-react'
import { Badge } from '@/components/atoms/Badge'
import { Button } from '@/components/atoms/Button'
import {
  RowActionsCell,
  RupiahCell,
  StatusBadgeCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type { DataTableColumnDef } from '@/components/organisms/data-table'
import { formatQuantity } from '@/lib/products'
import type { ProductItem } from '@/queries/products'

const columnHelper = createDataTableColumnHelper<ProductItem>()

export interface ProductColumnsHandlers {
  onEdit: (product: ProductItem) => void
  onToggleStatus: (product: ProductItem) => void
  onDelete: (product: ProductItem) => void
}

export function createProductColumns({
  onEdit,
  onToggleStatus,
  onDelete,
}: ProductColumnsHandlers): Array<DataTableColumnDef<ProductItem>> {
  return [
    columnHelper.accessor('label', {
      header: 'Barang',
      meta: {
        mobileRole: 'title',
      },
      cell: (info) => {
        const product = info.row.original
        return (
          <div className="space-y-0.5">
            <span
              className={
                product.isActive
                  ? 'font-semibold text-base-content'
                  : 'font-semibold text-base-content/55 line-through'
              }
            >
              {info.getValue()}
            </span>
          </div>
        )
      },
    }),
    columnHelper.accessor('type', {
      header: 'Jenis',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Jenis',
      },
      cell: (info) => <Badge tone="neutral">{info.getValue()}</Badge>,
    }),
    columnHelper.accessor('sellPrice', {
      header: 'Harga Jual',
      meta: {
        align: 'right',
        mobileRole: 'primary',
      },
      cell: (info) => <RupiahCell value={info.getValue()} />,
    }),
    columnHelper.accessor('stock', {
      header: 'Stok (Satuan Dasar)',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Stok Tersedia',
      },
      cell: (info) => {
        const product = info.row.original
        const showAlertBadge =
          product.isActive && product.stockStatus !== 'aman'

        return (
          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
            <span className="inline-flex items-baseline gap-1 font-medium tabular-nums text-base-content">
              <span>{formatQuantity(info.getValue())}</span>
              <span className="text-xs text-base-content/65">
                {product.baseUnit}
              </span>
            </span>
            {showAlertBadge && (
              <Badge
                tone={product.stockStatus === 'habis' ? 'error' : 'warning'}
              >
                {product.stockStatus === 'habis' ? 'Habis' : 'Hampir habis'}
              </Badge>
            )}
          </div>
        )
      },
    }),
    columnHelper.accessor('isActive', {
      header: 'Status',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Status',
      },
      cell: (info) => (
        <StatusBadgeCell status={info.getValue() ? 'aktif' : 'nonaktif'} />
      ),
    }),
    columnHelper.display({
      id: 'actions',
      header: 'Aksi',
      meta: {
        align: 'right',
        mobileRole: 'actions',
      },
      cell: (info) => {
        const product = info.row.original
        return (
          <RowActionsCell>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onEdit(product)}
              aria-label={`Ubah ${product.label}`}
              className="min-h-9 px-2.5"
            >
              <Pencil className="size-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Ubah</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onToggleStatus(product)}
              aria-label={
                product.isActive
                  ? `Nonaktifkan ${product.label}`
                  : `Aktifkan ${product.label}`
              }
              className={
                product.isActive
                  ? 'min-h-9 px-2.5 text-warning hover:bg-warning/10'
                  : 'min-h-9 px-2.5 text-success hover:bg-success/10'
              }
            >
              <Power className="size-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {product.isActive ? 'Nonaktifkan' : 'Aktifkan'}
              </span>
            </Button>
            {!product.hasHistory && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onDelete(product)}
                aria-label={`Hapus ${product.label}`}
                className="min-h-9 px-2.5 text-error hover:bg-error/10"
              >
                <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Hapus</span>
              </Button>
            )}
          </RowActionsCell>
        )
      },
    }),
  ]
}
