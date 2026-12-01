import { useCallback, useMemo, useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Banknote, ShoppingCart, Wallet } from 'lucide-react'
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
import { CustomerDebtDetailModal } from '@/components/organisms/debts/CustomerDebtDetailModal'
import { QuickPaymentModal } from '@/components/organisms/debts/QuickPaymentModal'
import { createDebtColumns } from '@/components/organisms/debts/columns'
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { formatRupiah } from '@/lib/format'
import { requireSession } from '@/lib/route-guards'
import { useToast } from '@/lib/toast'
import { useDebtsListQuery } from '@/queries/debts'
import type {
  CreateDebtPaymentResponse,
  DebtSummaryRow,
} from '@/queries/debts'
import { debtsListSearchSchema } from '@/validators/debts'
import type { DebtStatusFilter } from '@/validators/debts'

export const Route = createFileRoute('/utang')({
  beforeLoad: ({ context }) => {
    const session = requireSession(context)
    return { session }
  },
  validateSearch: debtsListSearchSchema,
  component: UtangPage,
})

const statusFilterOptions: ReadonlyArray<{
  value: DebtStatusFilter
  label: string
}> = [
  { value: 'belum_lunas', label: 'Belum Lunas' },
  { value: 'semua', label: 'Semua' },
]

function UtangPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const toast = useToast()

  const [quickPaymentOpen, setQuickPaymentOpen] = useState(false)

  const debtsQuery = useDebtsListQuery({
    q: search.q,
    halaman: search.halaman,
    status: search.status,
  })

  const handleOpenDetail = useCallback(
    (row: DebtSummaryRow) => {
      void navigate({
        search: (prev) => ({
          ...prev,
          pembeli: row.customerId,
        }),
      })
    },
    [navigate],
  )

  const handleCloseDetail = useCallback(() => {
    void navigate({
      search: (prev) => ({
        ...prev,
        pembeli: '',
      }),
      replace: true,
    })
  }, [navigate])

  const handlePaymentSuccess = useCallback(
    (result: CreateDebtPaymentResponse['data']) => {
      if (result.status === 'lunas') {
        toast.success(
          `Utang ${result.customerName} lunas`,
          `Pembayaran ${formatRupiah(result.payment.amount)} tercatat. Sisa utang sekarang Rp0 (Lunas).`,
        )
      } else {
        toast.success(
          'Pembayaran utang dicatat',
          `Pembayaran ${formatRupiah(result.payment.amount)} dari ${result.customerName} tersimpan. Sisa utang: ${formatRupiah(result.remainingDebt)}.`,
        )
      }
    },
    [toast],
  )

  const columns = useMemo(
    () =>
      createDebtColumns({
        onOpenDetail: handleOpenDetail,
      }),
    [handleOpenDetail],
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

  const handleStatusFilterChange = (nextStatus: DebtStatusFilter) => {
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

  const summary = debtsQuery.data?.summary
  const hasActiveSearch = search.q.length > 0

  return (
    <section className="space-y-6">
      <ReturnBackBar kembali={search.kembali} />
      <PageHeader
        title="Utang"
        description="Pantau sisa utang per pembeli, lihat barang yang diutang, dan catat pembayaran cicilan hingga lunas."
        action={
          <HeaderButton
            icon={<Banknote className="size-4" aria-hidden="true" />}
            onClick={() => setQuickPaymentOpen(true)}
          >
            Catat Pembayaran
          </HeaderButton>
        }
      />

      {summary && (
        <div className="flex flex-col gap-3 rounded-box border border-base-300 bg-base-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            <span className="text-base-content/75">Pembeli belum lunas:</span>
            <Badge tone={summary.unpaidCustomersCount > 0 ? 'warning' : 'success'}>
              {summary.unpaidCustomersCount} pembeli
            </Badge>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-base-content/75">Total sisa utang:</span>
            <span
              className={cn(
                'text-base font-bold tabular-nums',
                summary.totalRemainingDebt > 0 ? 'text-error' : 'text-success',
              )}
            >
              {formatRupiah(summary.totalRemainingDebt)}
            </span>
          </div>
        </div>
      )}

      <DataTable
        columns={columns}
        data={debtsQuery.data?.data ?? []}
        total={debtsQuery.data?.total ?? 0}
        page={debtsQuery.data?.page ?? search.halaman}
        pageSize={debtsQuery.data?.pageSize}
        onPageChange={handlePageChange}
        getRowId={(row) => row.customerId}
        isLoading={debtsQuery.isPending}
        isError={debtsQuery.isError}
        errorMessage={
          debtsQuery.isError
            ? getErrorMessage(
                debtsQuery.error,
                'Gagal memuat daftar utang pembeli.',
              )
            : undefined
        }
        onRetry={() => void debtsQuery.refetch()}
        hasActiveSearch={hasActiveSearch}
        toolbar={
          <DataTableToolbar
            search={
              <DataTableSearch
                value={search.q}
                onChange={handleSearchChange}
                placeholder="Cari nama pembeli..."
              />
            }
            filters={
              <div
                className="join"
                role="group"
                aria-label="Filter status utang"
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
        emptyState={
          search.status === 'belum_lunas'
            ? {
                icon: <Wallet className="size-6" aria-hidden="true" />,
                title: 'Tidak ada utang yang belum lunas',
                description:
                  'Saat ini tidak ada pembeli dengan sisa utang. Pilih filter "Semua" untuk melihat riwayat utang yang sudah lunas, atau catat transaksi baru di Kasir.',
                action: (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleStatusFilterChange('semua')}
                    >
                      Lihat Semua Riwayat Utang
                    </Button>
                    <Link to="/kasir" search={{ aksi: 'tambah', kembali: '/utang' }}>
                      <Button
                        type="button"
                        variant="primary"
                        leftIcon={
                          <ShoppingCart className="size-4" aria-hidden="true" />
                        }
                      >
                        Buka Kasir
                      </Button>
                    </Link>
                  </div>
                ),
              }
            : {
                icon: <Wallet className="size-6" aria-hidden="true" />,
                title: 'Belum ada catatan utang',
                description:
                  'Transaksi penjualan dengan cara bayar Utang di halaman Kasir akan otomatis muncul di sini.',
                action: (
                  <Link to="/kasir" search={{ aksi: 'tambah', kembali: '/utang' }}>
                    <Button
                      type="button"
                      variant="primary"
                      leftIcon={
                        <ShoppingCart className="size-4" aria-hidden="true" />
                      }
                    >
                      Buka Kasir
                    </Button>
                  </Link>
                ),
              }
        }
        searchEmptyState={{
          title: 'Pembeli tidak ditemukan',
          description:
            'Tidak ada pembeli yang cocok dengan pencarian Anda. Coba kata kunci lain atau tampilkan semua status.',
          onResetSearch: handleResetFilters,
        }}
      />

      <CustomerDebtDetailModal
        customerId={search.pembeli}
        onClose={handleCloseDetail}
        onPaymentSuccess={handlePaymentSuccess}
      />

      <QuickPaymentModal
        open={quickPaymentOpen}
        onClose={() => setQuickPaymentOpen(false)}
        onPaymentSuccess={handlePaymentSuccess}
      />
    </section>
  )
}
