import { Pencil, Power, Trash2 } from 'lucide-react'
import { Badge } from '@/components/atoms/Badge'
import {
  RowActionsCell,
  RowActionsDropdown,
  RupiahCell,
  StatusBadgeCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type {
  DataTableColumnDef,
  RowActionDropdownItem,
} from '@/components/organisms/data-table'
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
        const actionItems: Array<RowActionDropdownItem> = [
          {
            id: 'edit',
            label: 'Ubah',
            icon: <Pencil className="size-4" />,
            tone: 'default',
            onSelect: () => onEdit(product),
          },
          {
            id: 'toggle-status',
            label: product.isActive ? 'Nonaktifkan' : 'Aktifkan',
            icon: <Power className="size-4" />,
            tone: product.isActive ? 'warning' : 'success',
            onSelect: () => onToggleStatus(product),
          },
        ]

        if (!product.hasHistory) {
          actionItems.push({
            id: 'delete',
            label: 'Hapus',
            icon: <Trash2 className="size-4" />,
            tone: 'danger',
            dividerBefore: true,
            onSelect: () => onDelete(product),
          })
        }

        return (
          <RowActionsCell>
            <RowActionsDropdown
              ariaLabel={`Aksi untuk ${product.label}`}
              items={actionItems}
            />
          </RowActionsCell>
        )
      },
    }),
  ]
}
