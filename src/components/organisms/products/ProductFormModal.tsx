import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Info } from 'lucide-react'
import { EntityFormShell } from '@/components/molecules/EntityFormShell'
import {
  RupiahField,
  SelectField,
  TextField,
} from '@/components/molecules/FormFields'
import { Modal } from '@/components/organisms/Modal'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import type { FieldErrors } from '@/lib/api-client'
import { formatNumber } from '@/lib/format'
import {
  useCreateProductMutation,
  useUpdateProductMutation,
} from '@/queries/products'
import type { ProductItem } from '@/queries/products'
import {
  PRODUCT_UNIT_OPTIONS,
  productFormSchema,
} from '@/validators/products'
import type { ProductFormInput, ProductUnit } from '@/validators/products'

export interface ProductFormModalProps {
  open: boolean
  onClose: () => void
  editingProduct: ProductItem | null
  onSuccess: (message: string, product: ProductItem) => void
}

interface ProductFormContentProps {
  editingProduct: ProductItem | null
  onClose: () => void
  onSuccess: (message: string, product: ProductItem) => void
}

function ProductFormContent({
  editingProduct,
  onClose,
  onSuccess,
}: ProductFormContentProps) {
  const isEdit = editingProduct !== null
  const createMutation = useCreateProductMutation()
  const updateMutation = useUpdateProductMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({})

  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const clearFieldError = (fieldName: string) => {
    if (serverFieldErrors[fieldName]) {
      setServerFieldErrors((prev) => {
        const next = { ...prev }
        delete next[fieldName]
        return next
      })
    }
  }

  const form = useForm({
    defaultValues: {
      name: editingProduct?.name ?? '',
      unit: editingProduct?.unit ?? '',
      sellPrice: editingProduct ? editingProduct.sellPrice : null,
    } satisfies ProductFormInput,
    validators: {
      onSubmit: productFormSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      setServerFieldErrors({})

      const payload = {
        name: value.name.trim(),
        unit: value.unit as ProductUnit,
        sellPrice: value.sellPrice as number,
      }

      try {
        if (isEdit) {
          const res = await updateMutation.mutateAsync({
            id: editingProduct.id,
            payload,
          })
          onSuccess(`Barang "${res.data.name}" berhasil diperbarui.`, res.data)
          onClose()
          return
        }

        const res = await createMutation.mutateAsync(payload)
        onSuccess(
          `Barang "${res.data.name}" berhasil ditambahkan dengan stok awal 0 ${res.data.unit}.`,
          res.data,
        )
        onClose()
      } catch (error) {
        if (isApiError(error)) {
          setServerFieldErrors(error.fieldErrors)
          setFormError(error.message)
          return
        }
        setFormError(getErrorMessage(error))
      }
    },
  })

  return (
    <EntityFormShell
      mode={isEdit ? 'edit' : 'create'}
      onSubmit={() => form.handleSubmit()}
      onCancel={onClose}
      isSubmitting={isSubmitting}
      submitLabel={isEdit ? 'Simpan Perubahan' : 'Tambah Barang'}
      formError={formError}
    >
      <form.Field name="name">
        {(field) => (
          <TextField
            field={{
              name: field.name,
              state: field.state,
              handleBlur: field.handleBlur,
              handleChange: (val) => {
                clearFieldError('name')
                field.handleChange(val)
              },
            }}
            label="Nama Barang"
            placeholder="Contoh: Beras Medium Karung 25 kg atau Telur Ayam Rak"
            hint="Setiap ukuran karung beras (50, 25, 10, 5 kg) serta telur rak dan butir dicatat sebagai barang terpisah."
            required
            disabled={isSubmitting}
            maxLength={120}
            error={serverFieldErrors.name}
          />
        )}
      </form.Field>

      <form.Field name="unit">
        {(field) => (
          <SelectField
            field={{
              name: field.name,
              state: field.state,
              handleBlur: field.handleBlur,
              handleChange: (val) => {
                clearFieldError('unit')
                field.handleChange(val)
              },
            }}
            label="Satuan"
            placeholder="Pilih satuan barang..."
            options={PRODUCT_UNIT_OPTIONS}
            hint="Tidak ada konversi otomatis antar satuan (misalnya karung ke kg atau rak ke butir)."
            required
            disabled={isSubmitting}
            error={serverFieldErrors.unit}
          />
        )}
      </form.Field>

      <form.Field name="sellPrice">
        {(field) => (
          <RupiahField
            field={{
              name: field.name,
              state: field.state,
              handleBlur: field.handleBlur,
              handleChange: (val) => {
                clearFieldError('sellPrice')
                field.handleChange(val)
              },
            }}
            label="Harga Jual"
            placeholder="Contoh: 15.000"
            hint="Isi bilangan bulat dalam rupiah."
            required
            disabled={isSubmitting}
            error={serverFieldErrors.sellPrice}
          />
        )}
      </form.Field>

      <div
        role="status"
        className="alert alert-info alert-soft flex items-start gap-2.5 text-xs sm:text-sm"
      >
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {isEdit ? (
          <span>
            Stok saat ini:{' '}
            <strong className="tabular-nums">
              {formatNumber(editingProduct.stock)} {editingProduct.unit}
            </strong>
            . Perubahan jumlah stok dilakukan lewat menu Barang Masuk dan Kasir.
          </span>
        ) : (
          <span>
            Stok awal barang baru otomatis dimulai dari <strong>0</strong>.
            Penambahan stok dicatat lewat menu Barang Masuk.
          </span>
        )}
      </div>
    </EntityFormShell>
  )
}

export function ProductFormModal({
  open,
  onClose,
  editingProduct,
  onSuccess,
}: ProductFormModalProps) {
  const isEdit = editingProduct !== null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Ubah Data Barang' : 'Tambah Barang Baru'}
      description={
        isEdit
          ? `Perbarui nama, satuan, atau harga jual untuk "${editingProduct.name}".`
          : 'Isi nama barang, satuan, dan harga jual. Harga beli tidak perlu dicatat.'
      }
      size="md"
    >
      {open && (
        <ProductFormContent
          key={editingProduct?.id ?? 'create'}
          editingProduct={editingProduct}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      )}
    </Modal>
  )
}
