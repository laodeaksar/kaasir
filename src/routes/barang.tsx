import { useCallback, useMemo, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { CheckCircle2, Package, Plus, Power, Tags } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import { ReturnBackBar } from '@/components/molecules/ReturnBackBar'
import {
  DataTable,
  DataTableSearch,
  DataTableToolbar,
} from '@/components/organisms/data-table'
import { ProductFormModal } from '@/components/organisms/products/ProductFormModal'
import { ProductNamesModal } from '@/components/organisms/products/ProductNamesModal'
import { createProductColumns } from '@/components/organisms/products/columns'
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useConfirm } from '@/lib/confirm'
import { requireSession } from '@/lib/route-guards'
import { useToast } from '@/lib/toast'
import {
  useDeleteProductMutation,
  useProductsListQuery,
  useToggleProductStatusMutation,
} from '@/queries/products'
import type { ProductItem } from '@/queries/products'
import { useStockAlertsSummaryQuery } from '@/queries/stock-alerts'
import { productsRouteSearchSchema } from '@/validators/products'
import type {
  ProductStatusFilter,
  StockFilterValue,
} from '@/validators/products'

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  value: ProductStatusFilter
  label: string
}> = [
  { value: 'semua', label: 'Semua' },
  { value: 'aktif', label: 'Aktif' },
  { value: 'nonaktif', label: 'Nonaktif' },
]

const STOCK_FILTER_OPTIONS: ReadonlyArray<{
  value: StockFilterValue
  label: string
}> = [
  { value: 'semua', label: 'Semua Stok' },
  { value: 'menipis', label: 'Menipis & Habis' },
]

export const Route = createFileRoute('/barang')({
  beforeLoad: ({ context }) => {
    const session = requireSession(context)
    return { session }
  },
  validateSearch: productsRouteSearchSchema,
  component: DataBarangPage,
})

function DataBarangPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const toast = useToast()
  const confirm = useConfirm()

  const productsQuery = useProductsListQuery({
    q: search.q,
    halaman: search.halaman,
    status: search.status,
    stok: search.stok,
  })
  const stockAlertsQuery = useStockAlertsSummaryQuery()
  const deleteMutation = useDeleteProductMutation()
  const toggleStatusMutation = useToggleProductStatusMutation()

  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(
    null,
  )
  const [namesModalOpen, setNamesModalOpen] = useState(false)

  const editingProduct =
    search.aksi === 'edit' && search.id
      ? selectedProduct?.id === search.id
        ? selectedProduct
        : (productsQuery.data?.data.find((item) => item.id === search.id) ??
          null)
      : null

  const modalOpen =
    search.aksi === 'tambah' ||
    (search.aksi === 'edit' && editingProduct !== null)

  const openCreateModal = () => {
    setSelectedProduct(null)
    void navigate({
      search: (prev) => ({
        ...prev,
        aksi: 'tambah',
        id: '',
      }),
      replace: true,
    })
  }

  const openEditModal = useCallback(
    (product: ProductItem) => {
      setSelectedProduct(product)
      void navigate({
        search: (prev) => ({
          ...prev,
          aksi: 'edit',
          id: product.id,
        }),
        replace: true,
      })
    },
    [navigate],
  )

  const closeModal = () => {
    setSelectedProduct(null)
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

  const handleToggleStatus = useCallback(
    (product: ProductItem) => {
      const nextActive = !product.isActive
      void confirm({
        variant: nextActive ? 'confirm' : 'warning',
        title: nextActive ? 'Aktifkan Barang Kembali?' : 'Nonaktifkan Barang?',
        description: nextActive ? (
          <span>
            Barang{' '}
            <strong className="text-base-content">{product.label}</strong> akan
            tampil kembali di pilihan Kasir dan Barang Masuk.
          </span>
        ) : (
          <span>
            Barang{' '}
            <strong className="text-base-content">{product.label}</strong> tidak
            akan tampil di Kasir dan Barang Masuk, namun seluruh riwayat
            transaksi tetap tersimpan aman.
          </span>
        ),
        confirmLabel: nextActive ? 'Aktifkan' : 'Nonaktifkan',
        cancelLabel: 'Batal',
        onConfirm: async () => {
          try {
            await toggleStatusMutation.mutateAsync({
              id: product.id,
              isActive: nextActive,
            })
            toast.success(
              nextActive ? 'Barang diaktifkan' : 'Barang dinonaktifkan',
              `"${product.label}" berhasil ${nextActive ? 'diaktifkan kembali' : 'dinonaktifkan'}.`,
            )
          } catch (error) {
            toast.error('Gagal mengubah status barang', getErrorMessage(error))
          }
        },
      })
    },
    [confirm, toggleStatusMutation, toast],
  )

  const handleRequestDelete = useCallback(
    (product: ProductItem) => {
      void confirm({
        variant: 'danger',
        title: 'Hapus Barang?',
        description: (
          <span>
            Barang{' '}
            <strong className="text-base-content">{product.label}</strong> akan
            dihapus dari daftar. Barang yang sudah memiliki riwayat transaksi
            atau barang masuk tidak dapat dihapus dan disarankan untuk
            dinonaktifkan.
          </span>
        ),
        confirmLabel: 'Hapus',
        cancelLabel: 'Batal',
        onConfirm: async () => {
          try {
            await deleteMutation.mutateAsync(product.id)
            toast.success(
              'Barang dihapus',
              `"${product.label}" berhasil dihapus dari daftar barang.`,
            )
          } catch (error) {
            toast.error('Gagal menghapus barang', getErrorMessage(error))
          }
        },
      })
    },
    [confirm, deleteMutation, toast],
  )

  const columns = useMemo(
    () =>
      createProductColumns({
        onEdit: openEditModal,
        onToggleStatus: handleToggleStatus,
        onDelete: handleRequestDelete,
      }),
    [openEditModal, handleToggleStatus, handleRequestDelete],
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

  const handleStatusFilterChange = (nextStatus: ProductStatusFilter) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        status: nextStatus,
        stok: nextStatus === 'nonaktif' ? 'semua' : prev.stok,
        halaman: 1,
      }),
      replace: true,
    })
  }

  const handleStockFilterChange = (nextStok: StockFilterValue) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        stok: nextStok,
        status:
          nextStok === 'menipis' && prev.status === 'nonaktif'
            ? 'aktif'
            : prev.status,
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
        status: 'semua',
        stok: 'semua',
        halaman: 1,
      }),
      replace: true,
    })
  }

  const alertCount = stockAlertsQuery.data?.totalAlertCount ?? 0
  const hasOutOfStock = (stockAlertsQuery.data?.outOfStockCount ?? 0) > 0
  const isLowStockFilter = search.stok === 'menipis'
  const isInactiveFilter = search.status === 'nonaktif'
  const isActiveFilter = search.status === 'aktif'

  return (
    <section className="space-y-6">
      <ReturnBackBar kembali={search.kembali} />
      <PageHeader
        title="Data Barang"
        description="Kelola daftar barang sembako, jenis & isi, harga jual, serta pantau stok gabungan dalam satuan dasar."
        action={
          <HeaderButton
            icon={<Plus className="size-4" aria-hidden="true" />}
            onClick={openCreateModal}
          >
            Tambah Barang
          </HeaderButton>
        }
      />

      <DataTable
        columns={columns}
        data={productsQuery.data?.data ?? []}
        total={productsQuery.data?.total ?? 0}
        page={productsQuery.data?.page ?? search.halaman}
        pageSize={productsQuery.data?.pageSize}
        onPageChange={handlePageChange}
        getRowId={(row) => row.id}
        isLoading={productsQuery.isPending}
        isError={productsQuery.isError}
        errorMessage={
          productsQuery.isError
            ? getErrorMessage(
                productsQuery.error,
                'Gagal memuat daftar barang.',
              )
            : undefined
        }
        onRetry={() => void productsQuery.refetch()}
        hasActiveSearch={search.q.length > 0}
        toolbar={
          <DataTableToolbar
            search={
              <DataTableSearch
                value={search.q}
                onChange={handleSearchChange}
                placeholder="Cari nama atau jenis barang..."
                ariaLabel="Cari nama atau jenis barang"
              />
            }
            filters={
              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="join"
                  role="group"
                  aria-label="Filter status aktif barang"
                >
                  {STATUS_FILTER_OPTIONS.map((opt) => {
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

                <div
                  className="join"
                  role="group"
                  aria-label="Filter kondisi stok barang"
                >
                  {STOCK_FILTER_OPTIONS.map((opt) => {
                    const active = search.stok === opt.value
                    const showCount = opt.value === 'menipis' && alertCount > 0
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleStockFilterChange(opt.value)}
                        className={cn(
                          'btn join-item btn-sm min-h-11 px-3.5 gap-1.5',
                          active
                            ? 'btn-primary'
                            : 'btn-ghost border border-base-300 bg-base-100 text-base-content/80',
                        )}
                        aria-pressed={active}
                      >
                        <span>{opt.label}</span>
                        {showCount && (
                          <span
                            className={cn(
                              'badge badge-xs font-semibold tabular-nums',
                              active
                                ? 'badge-neutral'
                                : hasOutOfStock
                                  ? 'badge-error'
                                  : 'badge-warning',
                            )}
                          >
                            {alertCount}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            }
            actions={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setNamesModalOpen(true)}
                leftIcon={<Tags className="size-4" aria-hidden="true" />}
              >
                Kelola Nama Barang
              </Button>
            }
          />
        }
        emptyState={
          isLowStockFilter
            ? {
                icon: (
                  <CheckCircle2
                    className="size-6 text-success"
                    aria-hidden="true"
                  />
                ),
                title: 'Semua stok barang masih aman',
                description:
                  'Saat ini tidak ada barang aktif yang stoknya habis atau hampir habis.',
                action: (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleStockFilterChange('semua')}
                  >
                    Lihat Semua Barang
                  </Button>
                ),
              }
            : isInactiveFilter
              ? {
                  icon: <Power className="size-6" aria-hidden="true" />,
                  title: 'Belum ada barang nonaktif',
                  description:
                    'Barang yang dinonaktifkan akan muncul di sini dan dapat diaktifkan kembali kapan saja tanpa kehilangan riwayat.',
                  action: (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleStatusFilterChange('semua')}
                    >
                      Lihat Semua Barang
                    </Button>
                  ),
                }
              : isActiveFilter
                ? {
                    icon: <Package className="size-6" aria-hidden="true" />,
                    title: 'Belum ada barang aktif',
                    description:
                      'Tambahkan barang baru atau aktifkan kembali barang yang sebelumnya dinonaktifkan.',
                    action: (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          onClick={openCreateModal}
                          leftIcon={
                            <Plus className="size-4" aria-hidden="true" />
                          }
                        >
                          Tambah Barang
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleStatusFilterChange('semua')}
                        >
                          Lihat Semua Barang
                        </Button>
                      </div>
                    ),
                  }
                : {
                    icon: <Package className="size-6" aria-hidden="true" />,
                    title: 'Belum ada data barang',
                    description:
                      'Tambahkan barang pertama (satuan dasar, dus, rak, atau karung) agar bisa mencatat barang masuk dan melayani kasir.',
                    action: (
                      <Button
                        type="button"
                        variant="primary"
                        onClick={openCreateModal}
                        leftIcon={<Plus className="size-4" aria-hidden="true" />}
                      >
                        Tambah Barang Pertama
                      </Button>
                    ),
                  }
        }
        searchEmptyState={{
          title: isLowStockFilter
            ? 'Barang stok menipis tidak ditemukan'
            : isInactiveFilter
              ? 'Barang nonaktif tidak ditemukan'
              : isActiveFilter
                ? 'Barang aktif tidak ditemukan'
                : 'Barang tidak ditemukan',
          description: isLowStockFilter
            ? 'Tidak ada barang stok menipis atau habis yang cocok dengan kata kunci pencarian saat ini.'
            : isInactiveFilter
              ? 'Tidak ada barang nonaktif yang cocok dengan kata kunci pencarian saat ini.'
              : isActiveFilter
                ? 'Tidak ada barang aktif yang cocok dengan kata kunci pencarian saat ini.'
                : 'Tidak ada barang yang cocok dengan kata kunci pencarian saat ini.',
          onResetSearch: handleResetFilters,
        }}
      />

      <ProductFormModal
        open={modalOpen}
        onClose={closeModal}
        editingProduct={editingProduct}
        onSuccess={(message) => toast.success('Berhasil disimpan', message)}
      />

      <ProductNamesModal
        open={namesModalOpen}
        onClose={() => setNamesModalOpen(false)}
      />
    </section>
  )
}
