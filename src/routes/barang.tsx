import { useCallback, useMemo, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Package, Plus } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import {
  DataTable,
  DataTableSearch,
  DataTableToolbar,
} from '@/components/organisms/data-table'
import { ProductFormModal } from '@/components/organisms/products/ProductFormModal'
import { createProductColumns } from '@/components/organisms/products/columns'
import { getErrorMessage } from '@/lib/api-client'
import { useConfirm } from '@/lib/confirm'
import { requireSession } from '@/lib/route-guards'
import { useToast } from '@/lib/toast'
import {
  useDeleteProductMutation,
  useProductsListQuery,
} from '@/queries/products'
import type { ProductItem } from '@/queries/products'
import { productsListSearchSchema } from '@/validators/products'

export const Route = createFileRoute('/barang')({
  beforeLoad: ({ context }) => {
    const session = requireSession(context)
    return { session }
  },
  validateSearch: productsListSearchSchema,
  component: DataBarangPage,
})

function DataBarangPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const toast = useToast()
  const confirm = useConfirm()

  const productsQuery = useProductsListQuery(search)
  const deleteMutation = useDeleteProductMutation()

  const [modal, setModal] = useState<{
    open: boolean
    barang: ProductItem | null
  }>({
    open: false,
    barang: null,
  })

  const openCreateModal = () => {
    setModal({ open: true, barang: null })
  }

  const openEditModal = useCallback((product: ProductItem) => {
    setModal({ open: true, barang: product })
  }, [])

  const closeModal = () => {
    setModal({ open: false, barang: null })
  }

  const handleRequestDelete = useCallback(
    (product: ProductItem) => {
      void confirm({
        variant: 'danger',
        title: 'Hapus Barang?',
        description: (
          <span>
            Barang{' '}
            <strong className="text-base-content">{product.name}</strong> (
            {product.unit}) akan dihapus dari daftar. Barang yang sudah memiliki
            riwayat transaksi atau barang masuk tidak dapat dihapus.
          </span>
        ),
        confirmLabel: 'Hapus',
        cancelLabel: 'Batal',
        onConfirm: async () => {
          try {
            await deleteMutation.mutateAsync(product.id)
            toast.success(
              'Barang dihapus',
              `"${product.name}" berhasil dihapus dari daftar barang.`,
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
        onDelete: handleRequestDelete,
      }),
    [openEditModal, handleRequestDelete],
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
      search: {
        q: '',
        halaman: 1,
      },
      replace: true,
    })
  }

  return (
    <section className="space-y-6">
      <PageHeader
        title="Data Barang"
        description="Kelola daftar barang sembako, satuan, harga jual, dan pantau stok saat ini."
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
                placeholder="Cari nama barang..."
                ariaLabel="Cari nama barang"
              />
            }
          />
        }
        emptyState={{
          icon: <Package className="size-6" aria-hidden="true" />,
          title: 'Belum ada data barang',
          description:
            'Tambahkan barang pertama agar bisa mencatat barang masuk dan melayani penjualan di kasir.',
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
        }}
        searchEmptyState={{
          title: 'Barang tidak ditemukan',
          description:
            'Tidak ada barang yang cocok dengan kata kunci pencarian saat ini.',
          onResetSearch: handleResetSearch,
        }}
      />

      <ProductFormModal
        open={modal.open}
        onClose={closeModal}
        editingProduct={modal.barang}
        onSuccess={(message) => toast.success('Berhasil disimpan', message)}
      />
    </section>
  )
}
