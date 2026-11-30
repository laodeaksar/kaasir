import { useMemo, useRef } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ShoppingCart } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import { ReturnBackBar } from '@/components/molecules/ReturnBackBar'
import { DataTable } from '@/components/organisms/data-table'
import { CashierPanel } from '@/components/organisms/sales/CashierPanel'
import { createSaleHistoryColumns } from '@/components/organisms/sales/columns'
import { getErrorMessage } from '@/lib/api-client'
import { requireSession } from '@/lib/route-guards'
import { useSalesListQuery } from '@/queries/sales'
import { salesRouteSearchSchema } from '@/validators/sales'

export const Route = createFileRoute('/kasir')({
  beforeLoad: ({ context }) => {
    const session = requireSession(context)
    return { session }
  },
  validateSearch: salesRouteSearchSchema,
  component: KasirPage,
})

function KasirPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const cashierRef = useRef<HTMLDivElement>(null)

  const salesQuery = useSalesListQuery({ halaman: search.halaman })

  const columns = useMemo(() => createSaleHistoryColumns(), [])

  const focusCashierPanel = () => {
    cashierRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    cashierRef.current?.focus({ preventScroll: true })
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
    <section className="space-y-8">
      <ReturnBackBar kembali={search.kembali} />
      <PageHeader
        title="Kasir"
        description="Catat penjualan tunai (Lunas) maupun Utang dan kurangi stok barang secara otomatis."
        action={
          <HeaderButton
            icon={<ShoppingCart className="size-4" aria-hidden="true" />}
            onClick={focusCashierPanel}
          >
            Transaksi Baru
          </HeaderButton>
        }
      />

      <CashierPanel sectionRef={cashierRef} />

      <div className="space-y-3">
        <h2 className="text-base font-bold text-base-content">
          Riwayat Transaksi
        </h2>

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
              'Tambahkan barang ke keranjang di atas untuk mulai mencatat penjualan pertama.',
            action: (
              <Button
                type="button"
                variant="primary"
                onClick={focusCashierPanel}
                leftIcon={<ShoppingCart className="size-4" aria-hidden="true" />}
              >
                Mulai Transaksi Pertama
              </Button>
            ),
          }}
        />
      </div>
    </section>
  )
}
