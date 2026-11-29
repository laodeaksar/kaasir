import { Pencil, UserCheck, UserX } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import {
  DateCell,
  RowActionsCell,
  StatusBadgeCell,
  createDataTableColumnHelper,
} from '@/components/organisms/data-table'
import type { DataTableColumnDef } from '@/components/organisms/data-table'
import type { CashierItem } from '@/queries/users'

const columnHelper = createDataTableColumnHelper<CashierItem>()

export interface CashierColumnsHandlers {
  onEdit: (user: CashierItem) => void
  onRequestToggleStatus: (user: CashierItem) => void
}

export function createCashierColumns({
  onEdit,
  onRequestToggleStatus,
}: CashierColumnsHandlers): Array<DataTableColumnDef<CashierItem>> {
  return [
    columnHelper.accessor('username', {
      header: 'Username',
      meta: {
        mobileRole: 'title',
      },
      cell: (info) => {
        const user = info.row.original
        return (
          <div className="min-w-0">
            <p className="font-semibold text-base-content truncate">
              @{user.displayUsername}
            </p>
          </div>
        )
      },
    }),
    columnHelper.accessor('name', {
      header: 'Nama',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Nama',
      },
      cell: (info) => (
        <span className="text-base-content/90">{info.getValue()}</span>
      ),
    }),
    columnHelper.accessor('isActive', {
      header: 'Status',
      meta: {
        mobileRole: 'primary',
      },
      cell: (info) => (
        <StatusBadgeCell status={info.getValue() ? 'aktif' : 'nonaktif'} />
      ),
    }),
    columnHelper.accessor('createdAt', {
      header: 'Dibuat',
      meta: {
        mobileRole: 'detail',
        mobileLabel: 'Dibuat',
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
        const user = info.row.original
        return (
          <RowActionsCell>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onEdit(user)}
              aria-label={`Ubah akun ${user.displayUsername}`}
              className="min-h-9 px-2.5"
            >
              <Pencil className="size-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Ubah</span>
            </Button>
            {user.isActive ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onRequestToggleStatus(user)}
                aria-label={`Nonaktifkan akun ${user.displayUsername}`}
                className="min-h-9 px-2.5 text-warning hover:bg-warning/10"
              >
                <UserX className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Nonaktifkan</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onRequestToggleStatus(user)}
                aria-label={`Aktifkan kembali akun ${user.displayUsername}`}
                className="min-h-9 px-2.5 text-success hover:bg-success/10"
              >
                <UserCheck className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Aktifkan</span>
              </Button>
            )}
          </RowActionsCell>
        )
      },
    }),
  ]
}
