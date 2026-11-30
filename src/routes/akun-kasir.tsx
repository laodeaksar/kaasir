import { useCallback, useMemo, useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Settings, TriangleAlert, UserPlus, Users } from 'lucide-react'
import { Badge } from '@/components/atoms/Badge'
import { Button } from '@/components/atoms/Button'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import { ReturnBackBar } from '@/components/molecules/ReturnBackBar'
import {
  DataTable,
  DataTableSearch,
  DataTableToolbar,
} from '@/components/organisms/data-table'
import { UserFormModal } from '@/components/organisms/users/UserFormModal'
import { createCashierColumns } from '@/components/organisms/users/columns'
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useConfirm } from '@/lib/confirm'
import { requireAdminRole } from '@/lib/route-guards'
import { useToast } from '@/lib/toast'
import {
  useToggleCashierStatusMutation,
  useUsersListQuery,
} from '@/queries/users'
import type { CashierItem } from '@/queries/users'
import { usersRouteSearchSchema } from '@/validators/users'
import type { UserStatusFilter } from '@/validators/users'

export const Route = createFileRoute('/akun-kasir')({
  beforeLoad: ({ context }) => {
    const session = requireAdminRole(context)
    return { session }
  },
  validateSearch: usersRouteSearchSchema,
  component: AkunKasirPage,
})

const statusFilterOptions: ReadonlyArray<{
  value: UserStatusFilter
  label: string
}> = [
  { value: 'semua', label: 'Semua' },
  { value: 'aktif', label: 'Aktif' },
  { value: 'nonaktif', label: 'Nonaktif' },
]

function AkunKasirPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const toast = useToast()
  const confirm = useConfirm()

  const usersQuery = useUsersListQuery({
    q: search.q,
    halaman: search.halaman,
    status: search.status,
  })
  const toggleStatusMutation = useToggleCashierStatusMutation()

  const [selectedUser, setSelectedUser] = useState<CashierItem | null>(null)

  const summary = usersQuery.data?.summary
  const activeCashiers = summary?.activeCashiers ?? 0
  const maxCashiers = summary?.maxCashiers ?? 1
  const isLimitReached = summary ? activeCashiers >= maxCashiers : false

  const editingUser =
    search.aksi === 'edit' && search.id
      ? selectedUser?.id === search.id
        ? selectedUser
        : (usersQuery.data?.data.find((item) => item.id === search.id) ?? null)
      : null

  const formModalOpen =
    search.aksi === 'tambah' ||
    (search.aksi === 'edit' && editingUser !== null)

  const handleOpenCreate = () => {
    setSelectedUser(null)
    void navigate({
      search: (prev) => ({
        ...prev,
        aksi: 'tambah',
        id: '',
      }),
      replace: true,
    })
  }

  const handleOpenEdit = useCallback(
    (user: CashierItem) => {
      setSelectedUser(user)
      void navigate({
        search: (prev) => ({
          ...prev,
          aksi: 'edit',
          id: user.id,
        }),
        replace: true,
      })
    },
    [navigate],
  )

  const handleCloseFormModal = () => {
    setSelectedUser(null)
    if (search.kembali) {
      void navigate({ to: search.kembali })
      return
    }
    void navigate({
      search: (prev) => ({
        ...prev,
        aksi: '',
        id: '',
        kembali: '',
      }),
      replace: true,
    })
  }

  const handleRequestToggleStatus = useCallback(
    (user: CashierItem) => {
      const nextActive = !user.isActive
      void confirm({
        variant: user.isActive ? 'warning' : 'confirm',
        title: user.isActive
          ? 'Nonaktifkan Akun Kasir?'
          : 'Aktifkan Kembali Akun Kasir?',
        description: user.isActive ? (
          <span>
            Akun{' '}
            <strong className="text-base-content">
              @{user.displayUsername}
            </strong>{' '}
            akan langsung keluar dari aplikasi dan tidak bisa masuk lagi sampai
            diaktifkan kembali. Riwayat transaksi tetap tersimpan.
          </span>
        ) : (
          <span>
            Akun{' '}
            <strong className="text-base-content">
              @{user.displayUsername}
            </strong>{' '}
            akan diaktifkan kembali agar bisa masuk dan memakai aplikasi kasir.
          </span>
        ),
        confirmLabel: user.isActive ? 'Nonaktifkan' : 'Aktifkan',
        cancelLabel: 'Batal',
        onConfirm: async () => {
          try {
            const res = await toggleStatusMutation.mutateAsync({
              id: user.id,
              isActive: nextActive,
            })
            toast.success(
              nextActive
                ? `Akun @${res.data.displayUsername} diaktifkan kembali.`
                : `Akun @${res.data.displayUsername} dinonaktifkan.`,
              nextActive
                ? 'Kasir sekarang bisa masuk kembali ke aplikasi.'
                : 'Sesi login kasir telah dicabut dan tidak bisa masuk lagi.',
            )
          } catch (error) {
            toast.error(
              nextActive
                ? 'Gagal mengaktifkan akun kasir'
                : 'Gagal menonaktifkan akun kasir',
              getErrorMessage(error),
            )
          }
        },
      })
    },
    [confirm, toast, toggleStatusMutation],
  )

  const columns = useMemo(
    () =>
      createCashierColumns({
        onEdit: handleOpenEdit,
        onRequestToggleStatus: handleRequestToggleStatus,
      }),
    [handleOpenEdit, handleRequestToggleStatus],
  )

  const handleSearchChange = (nextQ: string) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        q: nextQ,
        halaman: 1,
      }),
      replace: true,
    })
  }

  const handleStatusFilterChange = (nextStatus: UserStatusFilter) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        status: nextStatus,
        halaman: 1,
      }),
      replace: true,
    })
  }

  const handlePageChange = (nextPage: number) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        halaman: nextPage,
      }),
    })
  }

  const handleResetFilters = () => {
    void navigate({
      search: (prev) => ({
        ...prev,
        q: '',
        halaman: 1,
        status: 'semua',
      }),
      replace: true,
    })
  }

  const hasActiveFilter = search.q.length > 0 || search.status !== 'semua'

  return (
    <section className="space-y-6">
      <ReturnBackBar kembali={search.kembali} />
      <PageHeader
        title="Akun Kasir"
        description="Kelola akun yang dapat digunakan kasir untuk masuk ke aplikasi."
        action={
          <HeaderButton
            icon={<UserPlus className="size-4" aria-hidden="true" />}
            onClick={handleOpenCreate}
          >
            Tambah Kasir
          </HeaderButton>
        }
      />

      {summary && (
        <div className="flex flex-col gap-3 rounded-box border border-base-300 bg-base-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            <span className="text-base-content/75">Kuota kasir aktif:</span>
            <Badge tone={isLimitReached ? 'warning' : 'success'}>
              {activeCashiers} dari {maxCashiers} aktif
            </Badge>
            {isLimitReached && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
                <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                Batas kasir aktif tercapai
              </span>
            )}
          </div>
          <Link
            to="/pengaturan"
            search={{ kembali: '/akun-kasir' }}
            className="btn btn-ghost btn-sm min-h-9 self-start sm:self-auto gap-1.5 text-primary"
          >
            <Settings className="size-4 shrink-0" aria-hidden="true" />
            <span>Ubah Batas di Pengaturan</span>
          </Link>
        </div>
      )}

      <DataTable
        columns={columns}
        data={usersQuery.data?.data ?? []}
        total={usersQuery.data?.total ?? 0}
        page={usersQuery.data?.page ?? search.halaman}
        pageSize={usersQuery.data?.pageSize}
        onPageChange={handlePageChange}
        getRowId={(row) => row.id}
        isLoading={usersQuery.isPending}
        isError={usersQuery.isError}
        errorMessage={
          usersQuery.isError
            ? getErrorMessage(
                usersQuery.error,
                'Gagal memuat daftar akun kasir.',
              )
            : undefined
        }
        onRetry={() => void usersQuery.refetch()}
        hasActiveSearch={hasActiveFilter}
        toolbar={
          <DataTableToolbar
            search={
              <DataTableSearch
                value={search.q}
                onChange={handleSearchChange}
                placeholder="Cari username atau nama kasir..."
              />
            }
            filters={
              <div
                className="join"
                role="group"
                aria-label="Filter status akun kasir"
              >
                {statusFilterOptions.map((opt) => {
                  const active = search.status === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleStatusFilterChange(opt.value)}
                      className={cn(
                        'btn join-item btn-sm min-h-11 px-3.5',
                        active
                          ? 'btn-primary'
                          : 'btn-ghost border border-base-300 bg-base-100 text-base-content/80',
                      )}
                      aria-pressed={active}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            }
          />
        }
        emptyState={{
          icon: <Users className="size-6" aria-hidden="true" />,
          title: 'Belum ada akun kasir',
          description:
            'Tambahkan akun kasir agar pegawai toko dapat mencatat barang masuk, penjualan, dan utang.',
          action: (
            <Button
              type="button"
              variant="primary"
              onClick={handleOpenCreate}
              leftIcon={<UserPlus className="size-4" aria-hidden="true" />}
            >
              Tambah Kasir
            </Button>
          ),
        }}
        searchEmptyState={{
          title: 'Akun kasir tidak ditemukan',
          description:
            'Tidak ada akun kasir yang cocok dengan pencarian atau filter status saat ini.',
          onResetSearch: handleResetFilters,
        }}
      />

      <UserFormModal
        open={formModalOpen}
        onClose={handleCloseFormModal}
        editingUser={editingUser}
        activeCashiers={activeCashiers}
        maxCashiers={maxCashiers}
        onSuccess={(message) => toast.success('Berhasil disimpan', message)}
      />
    </section>
  )
}
