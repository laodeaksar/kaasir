import { useMemo, useState } from 'react'
import type { RefObject } from 'react'
import { useForm } from '@tanstack/react-form'
import {
  AlertCircle,
  CheckCircle2,
  PackagePlus,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import {
  DateField,
  NumberField,
  SelectField,
} from '@/components/molecules/FormFields'
import type { SelectOption } from '@/components/molecules/FormFields'
import { ProductFormModal } from '@/components/organisms/products/ProductFormModal'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import type { FieldErrors } from '@/lib/api-client'
import { formatNumber, toDateInputValue } from '@/lib/format'
import { useToast } from '@/lib/toast'
import { useProductOptionsQuery } from '@/queries/products'
import type { ProductItem, ProductOption } from '@/queries/products'
import { useCreateStockEntryMutation } from '@/queries/stock-entries'
import { createStockEntrySchema } from '@/validators/stock-entries'
import type { CreateStockEntryInput } from '@/validators/stock-entries'

const EMPTY_PRODUCTS: ReadonlyArray<ProductOption> = []

export interface StockEntryFormCardProps {
  sectionRef?: RefObject<HTMLDivElement | null>
}

export function StockEntryFormCard({ sectionRef }: StockEntryFormCardProps) {
  const toast = useToast()
  const productsQuery = useProductOptionsQuery()
  const createEntryMutation = useCreateStockEntryMutation()

  const [productModalOpen, setProductModalOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({})
  const [formResetKey, setFormResetKey] = useState(0)

  const products = productsQuery.data ?? EMPTY_PRODUCTS

  const productSelectOptions: ReadonlyArray<SelectOption> = useMemo(
    () =>
      products.map((item) => ({
        value: item.id,
        label: `${item.name} (${item.unit} · stok: ${formatNumber(item.stock)})`,
      })),
    [products],
  )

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
      productId: '',
      quantity: null as number | null,
      entryDate: toDateInputValue(),
    } as CreateStockEntryInput,
    validators: {
      onSubmit: createStockEntrySchema,
    },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null)
      setServerFieldErrors({})

      try {
        const res = await createEntryMutation.mutateAsync({
          productId: value.productId,
          quantity: value.quantity as number,
          entryDate: value.entryDate,
        })

        toast.success(
          'Barang masuk dicatat',
          `${res.data.productName} bertambah +${formatNumber(res.data.quantity)} ${res.data.productUnit}. Stok sekarang: ${formatNumber(res.data.newStock)} ${res.data.productUnit}.`,
        )

        formApi.reset({
          productId: '',
          quantity: null,
          entryDate: toDateInputValue(),
        })
        setFormResetKey((prev) => prev + 1)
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

  const handleProductCreated = (message: string, createdProduct: ProductItem) => {
    toast.success('Barang baru ditambahkan', message)
    clearFieldError('productId')
    form.setFieldValue('productId', createdProduct.id)
  }

  if (productsQuery.isPending) {
    return <Skeleton variant="form" rows={3} />
  }

  if (productsQuery.isError) {
    return (
      <div
        role="alert"
        className="rounded-box border border-error/30 bg-base-100 p-5 space-y-3"
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle
            className="mt-0.5 size-5 shrink-0 text-error"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-base-content">
              Gagal memuat daftar barang
            </h2>
            <p className="text-xs text-base-content/75">
              {getErrorMessage(
                productsQuery.error,
                'Daftar barang diperlukan sebelum mencatat barang masuk.',
              )}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void productsQuery.refetch()}
          leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
        >
          Coba Lagi
        </Button>
      </div>
    )
  }

  return (
    <div
      ref={sectionRef}
      tabIndex={-1}
      className="rounded-box border border-base-300 bg-base-100 p-5 sm:p-6 space-y-4 outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-base-content">
            Catat Barang Masuk
          </h2>
          <p className="text-xs text-base-content/70 mt-0.5">
            Pilih barang dan jumlah yang datang. Stok akan langsung bertambah
            setelah disimpan.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setProductModalOpen(true)}
          leftIcon={<Plus className="size-4" aria-hidden="true" />}
          className="self-start sm:self-auto"
        >
          Tambah Barang Baru
        </Button>
      </div>

      {products.length === 0 && (
        <div
          role="status"
          className="alert alert-warning alert-soft flex items-start gap-2.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Belum ada barang di daftar. Klik{' '}
            <strong>Tambah Barang Baru</strong> di atas untuk membuat barang
            pertama, lalu catat jumlah masuknya di sini.
          </span>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="alert alert-error alert-soft flex items-start gap-2.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <form
        key={formResetKey}
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          void form.handleSubmit()
        }}
        noValidate
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-6">
            <form.Field name="productId">
              {(field) => (
                <SelectField
                  field={{
                    name: field.name,
                    state: field.state,
                    handleBlur: field.handleBlur,
                    handleChange: (val) => {
                      clearFieldError('productId')
                      field.handleChange(val)
                    },
                  }}
                  label="Barang"
                  placeholder={
                    products.length === 0
                      ? 'Belum ada barang tersedia'
                      : 'Pilih barang yang masuk...'
                  }
                  options={productSelectOptions}
                  required
                  disabled={
                    createEntryMutation.isPending || products.length === 0
                  }
                  error={serverFieldErrors.productId}
                />
              )}
            </form.Field>
          </div>

          <form.Subscribe
            selector={(state) => ({
              productId: state.values.productId,
              quantity: state.values.quantity,
            })}
          >
            {({ productId }) => {
              const selectedProduct = products.find((p) => p.id === productId)
              return (
                <div className="md:col-span-3">
                  <form.Field name="quantity">
                    {(field) => (
                      <NumberField
                        field={{
                          name: field.name,
                          state: field.state,
                          handleBlur: field.handleBlur,
                          handleChange: (val) => {
                            clearFieldError('quantity')
                            field.handleChange(val)
                          },
                        }}
                        label="Jumlah Masuk"
                        placeholder="0"
                        min={1}
                        step={1}
                        unit={selectedProduct?.unit}
                        required
                        disabled={
                          createEntryMutation.isPending || products.length === 0
                        }
                        error={serverFieldErrors.quantity}
                      />
                    )}
                  </form.Field>
                </div>
              )
            }}
          </form.Subscribe>

          <div className="md:col-span-3">
            <form.Field name="entryDate">
              {(field) => (
                <DateField
                  field={{
                    name: field.name,
                    state: field.state,
                    handleBlur: field.handleBlur,
                    handleChange: (val) => {
                      clearFieldError('entryDate')
                      field.handleChange(val)
                    },
                  }}
                  label="Tanggal Masuk"
                  required
                  disabled={
                    createEntryMutation.isPending || products.length === 0
                  }
                  error={serverFieldErrors.entryDate}
                />
              )}
            </form.Field>
          </div>
        </div>

        <form.Subscribe
          selector={(state) => ({
            productId: state.values.productId,
            quantity: state.values.quantity,
          })}
        >
          {({ productId, quantity }) => {
            const selectedProduct = products.find((p) => p.id === productId)
            if (
              !selectedProduct ||
              quantity === null ||
              !Number.isInteger(quantity) ||
              quantity <= 0
            ) {
              return null
            }

            const nextStock = selectedProduct.stock + quantity
            return (
              <div
                role="status"
                className="alert alert-success alert-soft flex items-center gap-2 text-xs sm:text-sm"
              >
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  Stok <strong>{selectedProduct.name}</strong> akan bertambah
                  dari{' '}
                  <strong className="tabular-nums">
                    {formatNumber(selectedProduct.stock)}
                  </strong>{' '}
                  menjadi{' '}
                  <strong className="tabular-nums">
                    {formatNumber(nextStock)} {selectedProduct.unit}
                  </strong>
                  .
                </span>
              </div>
            )
          }}
        </form.Subscribe>

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={createEntryMutation.isPending}
            disabled={products.length === 0}
            leftIcon={<PackagePlus className="size-4" aria-hidden="true" />}
          >
            Simpan Barang Masuk
          </Button>
        </div>
      </form>

      <ProductFormModal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        editingProduct={null}
        onSuccess={handleProductCreated}
      />
    </div>
  )
}
