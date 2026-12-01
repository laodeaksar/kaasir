import { useState } from 'react'
import { Check, Pencil, Power, Tag, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/atoms/Badge'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import { Modal } from '@/components/organisms/Modal'
import { getErrorMessage } from '@/lib/api-client'
import { useConfirm } from '@/lib/confirm'
import { formatQuantity } from '@/lib/products'
import { useToast } from '@/lib/toast'
import {
  useDeleteProductNameMutation,
  useProductNamesQuery,
  useRenameProductNameMutation,
  useToggleProductNameStatusMutation,
} from '@/queries/products'
import type { ProductNameItem } from '@/queries/products'

const EMPTY_NAMES: ReadonlyArray<ProductNameItem> = []

export interface ProductNamesModalProps {
  open: boolean
  onClose: () => void
}

export function ProductNamesModal({ open, onClose }: ProductNamesModalProps) {
  const toast = useToast()
  const confirm = useConfirm()
  const namesQuery = useProductNamesQuery()
  const renameMutation = useRenameProductNameMutation()
  const toggleNameStatusMutation = useToggleProductNameStatusMutation()
  const deleteMutation = useDeleteProductNameMutation()

  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [inlineError, setInlineError] = useState<string | null>(null)

  const names = namesQuery.data ?? EMPTY_NAMES

  function startEdit(item: ProductNameItem) {
    setEditingId(item.id)
    setDraftName(item.name)
    setInlineError(null)
  }

  function cancelEdit() {
    setEditingId(null)
    setDraftName('')
    setInlineError(null)
  }

  async function saveRename(item: ProductNameItem) {
    const clean = draftName.trim()
    if (clean.length < 2) {
      setInlineError('Nama barang minimal 2 karakter.')
      return
    }
    setInlineError(null)
    try {
      await renameMutation.mutateAsync({
        id: item.id,
        payload: { name: clean },
      })
      toast.success(
        'Nama barang diperbarui',
        `"${item.name}" diubah menjadi "${clean}". Semua barang di bawahnya otomatis ikut diperbarui.`,
      )
      cancelEdit()
    } catch (error) {
      setInlineError(getErrorMessage(error))
    }
  }

  function requestDelete(item: ProductNameItem) {
    void confirm({
      variant: 'danger',
      title: 'Hapus Nama Barang?',
      description: (
        <span>
          Nama barang <strong className="text-base-content">{item.name}</strong>{' '}
          tidak lagi dipakai oleh barang mana pun dan akan dihapus permanen.
        </span>
      ),
      confirmLabel: 'Hapus',
      cancelLabel: 'Batal',
      onConfirm: async () => {
        try {
          await deleteMutation.mutateAsync(item.id)
          toast.success(
            'Nama barang dihapus',
            `"${item.name}" berhasil dihapus dari daftar nama barang.`,
          )
        } catch (error) {
          toast.error('Gagal menghapus nama barang', getErrorMessage(error))
        }
      },
    })
  }

  function requestToggleAllStatus(item: ProductNameItem) {
    const nextActive = item.activeProductCount === 0
    void confirm({
      variant: nextActive ? 'confirm' : 'warning',
      title: nextActive
        ? `Aktifkan Semua Varian "${item.name}"?`
        : `Nonaktifkan Semua Varian "${item.name}"?`,
      description: nextActive ? (
        <span>
          Seluruh{' '}
          <strong className="text-base-content">
            {item.productCount} jenis/ukuran
          </strong>{' '}
          di bawah nama <strong className="text-base-content">{item.name}</strong>{' '}
          akan diaktifkan kembali dan tampil di pilihan Kasir serta Barang Masuk.
        </span>
      ) : (
        <span>
          Seluruh{' '}
          <strong className="text-base-content">
            {item.productCount} jenis/ukuran
          </strong>{' '}
          di bawah nama <strong className="text-base-content">{item.name}</strong>{' '}
          akan dinonaktifkan sekaligus sehingga tidak tampil di Kasir dan Barang
          Masuk. Seluruh riwayat transaksi tetap tersimpan aman.
        </span>
      ),
      confirmLabel: nextActive ? 'Aktifkan Semua' : 'Nonaktifkan Semua',
      cancelLabel: 'Batal',
      onConfirm: async () => {
        try {
          const res = await toggleNameStatusMutation.mutateAsync({
            id: item.id,
            isActive: nextActive,
          })
          toast.success(
            nextActive
              ? 'Semua varian diaktifkan'
              : 'Semua varian dinonaktifkan',
            `${res.data.updatedCount} varian "${res.data.name}" berhasil ${nextActive ? 'diaktifkan kembali' : 'dinonaktifkan'}.`,
          )
        } catch (error) {
          toast.error(
            'Gagal mengubah status nama barang',
            getErrorMessage(error),
          )
        }
      },
    })
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        cancelEdit()
        onClose()
      }}
      title="Kelola Nama Barang"
      description="Ubah nama barang, nonaktifkan atau aktifkan seluruh jenis di bawahnya sekaligus, atau hapus nama yang sudah tidak dipakai."
      size="lg"
    >
      {namesQuery.isPending ? (
        <Skeleton variant="cards" rows={4} />
      ) : names.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
          <div className="flex size-11 items-center justify-center rounded-full bg-base-200 text-base-content/60">
            <Tag className="size-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-base-content">
            Belum ada nama barang
          </p>
          <p className="text-xs text-base-content/65">
            Nama barang akan otomatis dibuat saat Anda menambahkan barang baru.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-0.5">
          {names.map((item) => {
            const isEditing = editingId === item.id
            const canDelete = item.productCount === 0
            const hasVariants = item.productCount > 0
            const hasActiveVariants = item.activeProductCount > 0

            return (
              <div
                key={item.id}
                className="rounded-box border border-base-300 bg-base-100 p-3.5 space-y-2.5"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => {
                          setDraftName(e.target.value)
                          setInlineError(null)
                        }}
                        maxLength={120}
                        disabled={renameMutation.isPending}
                        className="input input-bordered input-sm min-h-10 w-full grow bg-base-100"
                        placeholder="Nama barang..."
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        loading={renameMutation.isPending}
                        onClick={() => void saveRename(item)}
                        aria-label="Simpan nama baru"
                      >
                        <Check className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={renameMutation.isPending}
                        onClick={cancelEdit}
                        aria-label="Batal ubah"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                    {inlineError && (
                      <p className="text-xs font-medium text-error">
                        {inlineError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="min-w-0">
                      <p
                        className={
                          hasVariants && !hasActiveVariants
                            ? 'truncate font-semibold text-base-content/55 line-through'
                            : 'truncate font-semibold text-base-content'
                        }
                      >
                        {item.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-base-content/70">
                        <Badge tone="neutral">{item.baseUnit}</Badge>
                        <span className="tabular-nums">
                          Stok: {formatQuantity(item.stock)} {item.baseUnit}
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {item.productCount} varian
                        </span>
                        {hasVariants && (
                          <Badge
                            tone={
                              hasActiveVariants
                                ? item.inactiveProductCount > 0
                                  ? 'warning'
                                  : 'success'
                                : 'neutral'
                            }
                          >
                            {hasActiveVariants
                              ? item.inactiveProductCount > 0
                                ? `${item.activeProductCount} aktif · ${item.inactiveProductCount} nonaktif`
                                : `${item.activeProductCount} aktif`
                              : 'Semua nonaktif'}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-base-300/70 pt-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => startEdit(item)}
                        aria-label={`Ubah nama ${item.name}`}
                        className="min-h-9 gap-1.5 px-2.5"
                      >
                        <Pencil className="size-4 shrink-0" aria-hidden="true" />
                        <span>Ubah Nama</span>
                      </Button>

                      {hasVariants && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={toggleNameStatusMutation.isPending}
                          onClick={() => requestToggleAllStatus(item)}
                          aria-label={
                            hasActiveVariants
                              ? `Nonaktifkan semua varian ${item.name}`
                              : `Aktifkan semua varian ${item.name}`
                          }
                          className={
                            hasActiveVariants
                              ? 'min-h-9 gap-1.5 px-2.5 text-warning hover:bg-warning/10'
                              : 'min-h-9 gap-1.5 px-2.5 text-success hover:bg-success/10'
                          }
                        >
                          <Power
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {hasActiveVariants
                              ? 'Nonaktifkan Semua'
                              : 'Aktifkan Semua'}
                          </span>
                        </Button>
                      )}

                      {canDelete && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => requestDelete(item)}
                          aria-label={`Hapus nama ${item.name}`}
                          className="min-h-9 gap-1.5 px-2.5 text-error hover:bg-error/10"
                        >
                          <Trash2
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Hapus</span>
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
