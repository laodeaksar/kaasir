import { useState } from 'react'
import { Check, Pencil, Tag, Trash2, X } from 'lucide-react'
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

  return (
    <Modal
      open={open}
      onClose={() => {
        cancelEdit()
        onClose()
      }}
      title="Kelola Nama Barang"
      description="Ubah nama barang (otomatis memperbarui semua jenis di bawahnya) atau hapus nama yang sudah tidak dipakai."
      size="md"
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

            return (
              <div
                key={item.id}
                className="rounded-box border border-base-300 bg-base-100 p-3 space-y-2"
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
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-base-content">
                        {item.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-base-content/70">
                        <Badge tone="neutral">{item.baseUnit}</Badge>
                        <span className="tabular-nums">
                          Stok: {formatQuantity(item.stock)} {item.baseUnit}
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {item.productCount} varian barang
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => startEdit(item)}
                        aria-label={`Ubah nama ${item.name}`}
                        className="min-h-9 px-2.5"
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!canDelete}
                        onClick={() => requestDelete(item)}
                        title={
                          canDelete
                            ? 'Hapus nama barang'
                            : 'Tidak bisa dihapus karena masih dipakai barang'
                        }
                        aria-label={`Hapus nama ${item.name}`}
                        className="min-h-9 px-2.5 text-error hover:bg-error/10 disabled:opacity-40"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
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
