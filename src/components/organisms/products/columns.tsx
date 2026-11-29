import { Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/atoms/Badge'
import { Button } from '@/components/atoms/Button'
import {
  QuantityUnitCell,
  RowActionsCell,
  RupiahCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type { DataTableColumnDef } from '@/components/organisms/data-table'
import type { ProductItem } from '@/queries/products'

const columnHelper = createDataTableColumnHelper<ProductItem>()

export interface ProductColumnsHandlers {
  onEdit: (product: ProductItem) => void
  onDelete: (product: ProductItem) => void
}

export function createProductColumns({
  onEdit,
  onDelete,
}: ProductColumnsHandlers): Array<DataTableColumnDef<ProductItem>> {
  return [
    columnHelper.accessor('name', {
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
    columnHelper.accessor('unit', {
      header: 'Satuan',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Satuan',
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
      header: 'Stok Saat Ini',
      meta: {
        align: 'right',
        mobileRole: 'detail',
        mobileLabel: 'Stok Saat Ini',
      },
      cell: (info) => (
        <QuantityUnitCell
          value={info.getValue()}
          unit={info.row.original.unit}
        />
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
              aria-label={`Ubah ${product.name}`}
              className="min-h-9 px-2.5"
            >
              <Pencil className="size-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Ubah</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onDelete(product)}
              aria-label={`Hapus ${product.name}`}
              className="min-h-9 px-2.5 text-error hover:bg-error/10"
            >
              <Trash2 className="size-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Hapus</span>
            </Button>
          </RowActionsCell>
        )
      },
    }),
  ]
}
