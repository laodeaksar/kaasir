import { useMemo } from 'react'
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
import { StockEntryFormModal } from '@/components/organisms/stock-entries/StockEntryFormModal'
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

  const entriesQuery = useStockEntriesListQuery({
    q: search.q,
    halaman: search.halaman,
  })

  const columns = useMemo(() => createStockEntryColumns(), [])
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
            onClick={openCreateModal}
          >
            Catat Barang Masuk
          </HeaderButton>
        }
      />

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
            'Catat barang yang baru datang lewat tombol Catat Barang Masuk agar stok toko bertambah otomatis.',
          action: (
            <Button
              type="button"
              variant="primary"
              onClick={openCreateModal}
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

      <StockEntryFormModal open={modalOpen} onClose={closeModal} />
    </section>
  )
}
