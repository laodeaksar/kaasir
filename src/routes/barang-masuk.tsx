import { useMemo, useRef } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { PackagePlus } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import { ReturnBackBar } from '@/components/molecules/ReturnBackBar'
import {
  DataTable,
  DataTableSearch,
  DataTableToolbar,
} from '@/components/organisms/data-table'
import { StockEntryFormCard } from '@/components/organisms/stock-entries/StockEntryFormCard'
import { createStockEntryColumns } from '@/components/organisms/stock-entries/columns'
import { getErrorMessage } from '@/lib/api-client'
import { requireSession } from '@/lib/route-guards'
import {
  productNamesQueryOptions,
  productOptionsQueryOptions,
} from '@/queries/products'
import {
  stockEntriesListQueryOptions,
  useStockEntriesListQuery,
} from '@/queries/stock-entries'
import { stockEntriesRouteSearchSchema } from '@/validators/stock-entries'

export const Route = createFileRoute('/barang-masuk')({
  beforeLoad: ({ context }) => {
    const session = requireSession(context)
    return { session }
  },
  validateSearch: stockEntriesRouteSearchSchema,
  loaderDeps: ({ search }) => ({
    q: search.q,
    halaman: search.halaman,
  }),
  loader: ({ context, deps }) => {
    void context.queryClient
      .ensureQueryData(stockEntriesListQueryOptions(deps))
      .catch(() => undefined)
    void context.queryClient
      .ensureQueryData(productOptionsQueryOptions())
      .catch(() => undefined)
    void context.queryClient
      .ensureQueryData(productNamesQueryOptions())
      .catch(() => undefined)
  },
  component: BarangMasukPage,
})

function BarangMasukPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const formCardRef = useRef<HTMLDivElement>(null)

  const entriesQuery = useStockEntriesListQuery({
    q: search.q,
    halaman: search.halaman,
  })

  const columns = useMemo(() => createStockEntryColumns(), [])

  const focusEntryForm = () => {
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    formCardRef.current?.focus({ preventScroll: true })
  }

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

  const handlePageChange = (nextPage: number) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        halaman: nextPage,
      }),
    })
  }

  const handleResetSearch = () => {
    void navigate({
      search: (prev) => ({
        ...prev,
        q: '',
        halaman: 1,
      }),
      replace: true,
    })
  }

  return (
    <section className="space-y-6">
      <ReturnBackBar kembali={search.kembali} />
      <PageHeader
        title="Barang Masuk"
        description="Catat setiap barang yang baru datang agar jumlah stok toko selalu akurat."
        action={
          <HeaderButton
            icon={<PackagePlus className="size-4" aria-hidden="true" />}
            onClick={focusEntryForm}
          >
            Catat Barang Masuk
          </HeaderButton>
        }
      />

      <StockEntryFormCard sectionRef={formCardRef} />

      <div className="space-y-3">
        <h2 className="text-base font-bold text-base-content">
          Riwayat Barang Masuk
        </h2>

        <DataTable
          columns={columns}
          data={entriesQuery.data?.data ?? []}
          total={entriesQuery.data?.total ?? 0}
          page={entriesQuery.data?.page ?? search.halaman}
          pageSize={entriesQuery.data?.pageSize}
          onPageChange={handlePageChange}
          getRowId={(row) => row.id}
          isLoading={entriesQuery.isPending}
          isError={entriesQuery.isError}
          errorMessage={
            entriesQuery.isError
              ? getErrorMessage(
                  entriesQuery.error,
                  'Gagal memuat riwayat barang masuk.',
                )
              : undefined
          }
          onRetry={() => void entriesQuery.refetch()}
          hasActiveSearch={search.q.length > 0}
          toolbar={
            <DataTableToolbar
              search={
                <DataTableSearch
                  value={search.q}
                  onChange={handleSearchChange}
                  placeholder="Cari nama barang di riwayat..."
                  ariaLabel="Cari nama barang di riwayat barang masuk"
                />
              }
            />
          }
          emptyState={{
            icon: <PackagePlus className="size-6" aria-hidden="true" />,
            title: 'Belum ada riwayat barang masuk',
            description:
              'Catat barang yang baru datang lewat formulir di atas agar stok toko bertambah otomatis.',
            action: (
              <Button
                type="button"
                variant="primary"
                onClick={focusEntryForm}
                leftIcon={<PackagePlus className="size-4" aria-hidden="true" />}
              >
                Catat Barang Masuk Pertama
              </Button>
            ),
          }}
          searchEmptyState={{
            title: 'Riwayat barang masuk tidak ditemukan',
            description:
              'Tidak ada catatan barang masuk yang cocok dengan nama barang yang dicari.',
            onResetSearch: handleResetSearch,
          }}
        />
      </div>
    </section>
  )
}
