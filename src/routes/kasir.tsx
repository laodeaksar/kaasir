import { useMemo } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ShoppingCart } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import { ReturnBackBar } from '@/components/molecules/ReturnBackBar'
import { DataTable } from '@/components/organisms/data-table'
import { SaleFormModal } from '@/components/organisms/sales/SaleFormModal'
import { createSaleHistoryColumns } from '@/components/organisms/sales/columns'
import { getErrorMessage } from '@/lib/api-client'
import { requireSession } from '@/lib/route-guards'
import { productOptionsQueryOptions } from '@/queries/products'
import { salesListQueryOptions, useSalesListQuery } from '@/queries/sales'
import { salesRouteSearchSchema } from '@/validators/sales'

export const Route = createFileRoute('/kasir')({
  beforeLoad: ({ context }) => {
    const session = requireSession(context)
    return { session }
  },
  validateSearch: salesRouteSearchSchema,
  loaderDeps: ({ search }) => ({
    halaman: search.halaman,
  }),
  loader: ({ context, deps }) => {
    void context.queryClient
      .ensureQueryData(salesListQueryOptions(deps))
      .catch(() => undefined)
    void context.queryClient
      .ensureQueryData(productOptionsQueryOptions())
      .catch(() => undefined)
  },
  component: KasirPage,
})

function KasirPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })

  const salesQuery = useSalesListQuery({ halaman: search.halaman })

  const columns = useMemo(() => createSaleHistoryColumns(), [])
  const modalOpen = search.aksi === 'tambah'

  const openCreateModal = () => {
    void navigate({
      search: (prev) => ({
        ...prev,
        aksi: 'tambah',
      }),
      replace: true,
    })
  }

  const closeModal = () => {
    if (search.kembali) {
      void navigate({ to: search.kembali })
      return
    }
    void navigate({
      search: (prev) => ({
        ...prev,
        aksi: '',
        kembali: '',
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

  return (
    <section className="space-y-6">
      <ReturnBackBar kembali={search.kembali} />
      <PageHeader
        title="Kasir"
        description="Catat penjualan tunai (Lunas) maupun Utang dan kurangi stok barang secara otomatis."
        action={
          <HeaderButton
            icon={<ShoppingCart className="size-4" aria-hidden="true" />}
            onClick={openCreateModal}
          >
            Transaksi Baru
          </HeaderButton>
        }
      />

      <DataTable
        columns={columns}
        data={salesQuery.data?.data ?? []}
        total={salesQuery.data?.total ?? 0}
        page={salesQuery.data?.page ?? search.halaman}
        pageSize={salesQuery.data?.pageSize}
        onPageChange={handlePageChange}
        getRowId={(row) => row.id}
        isLoading={salesQuery.isPending}
        isError={salesQuery.isError}
        errorMessage={
          salesQuery.isError
            ? getErrorMessage(
                salesQuery.error,
                'Gagal memuat riwayat transaksi.',
              )
            : undefined
        }
        onRetry={() => void salesQuery.refetch()}
        emptyState={{
          icon: <ShoppingCart className="size-6" aria-hidden="true" />,
          title: 'Belum ada transaksi penjualan',
          description:
            'Tekan tombol Transaksi Baru untuk mulai mencatat penjualan tunai maupun utang.',
          action: (
            <Button
              type="button"
              variant="primary"
              onClick={openCreateModal}
              leftIcon={<ShoppingCart className="size-4" aria-hidden="true" />}
            >
              Mulai Transaksi Pertama
            </Button>
          ),
        }}
      />

      <SaleFormModal open={modalOpen} onClose={closeModal} />
    </section>
  )
}
