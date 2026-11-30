import { useMemo, useState } from 'react'
import type { RefObject } from 'react'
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
  KarungMultiInputField,
  NumberField,
  SelectField,
} from '@/components/molecules/FormFields'
import type {
  KarungStockEntryRowValue,
  SelectOption,
} from '@/components/molecules/FormFields'
import { ProductFormModal } from '@/components/organisms/products/ProductFormModal'
import type { ProductFormCreatedResult } from '@/components/organisms/products/ProductFormModal'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import type { FieldErrors } from '@/lib/api-client'
import {
  calculateBaseQuantity,
  formatConversionHint,
  formatConversionPreview,
  formatQuantity,
  fromTenths,
  isDecimalAllowedForType,
  isValidQuantityForType,
  toTenths,
} from '@/lib/products'
import { useToast } from '@/lib/toast'
import { getTodayWita } from '@/lib/wita'
import {
  useProductNamesQuery,
  useProductOptionsQuery,
} from '@/queries/products'
import type { ProductNameItem, ProductOption } from '@/queries/products'
import { useCreateStockEntryMutation } from '@/queries/stock-entries'

const EMPTY_PRODUCTS: ReadonlyArray<ProductOption> = []
const EMPTY_NAMES: ReadonlyArray<ProductNameItem> = []
const KARUNG_PREFIX = 'karung:'

export interface StockEntryFormCardProps {
  sectionRef?: RefObject<HTMLDivElement | null>
}

export function StockEntryFormCard({ sectionRef }: StockEntryFormCardProps) {
  const toast = useToast()
  const productsQuery = useProductOptionsQuery()
  const productNamesQuery = useProductNamesQuery()
  const createEntryMutation = useCreateStockEntryMutation()

  const [productModalOpen, setProductModalOpen] = useState(false)
  const [selectedKey, setSelectedKey] = useState('')
  const [quantity, setQuantity] = useState<number | null>(null)
  const [karungRows, setKarungRows] = useState<Array<KarungStockEntryRowValue>>(
    [],
  )
  const [entryDate, setEntryDate] = useState(() => getTodayWita())
  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({})
  const [formResetKey, setFormResetKey] = useState(0)

  const products = productsQuery.data ?? EMPTY_PRODUCTS
  const productNames = productNamesQuery.data ?? EMPTY_NAMES

  // Gabungkan semua karung aktif per nama barang menjadi satu opsi multi-input karung
  const selectOptions: ReadonlyArray<SelectOption> = useMemo(() => {
    const opts: Array<SelectOption> = []

    const karungNameGroups = productNames.filter(
      (pn) => pn.karungProducts.length > 0,
    )
    for (const pn of karungNameGroups) {
      const sizesText = pn.karungProducts.map((k) => `${k.size} kg`).join(', ')
      opts.push({
        value: `${KARUNG_PREFIX}${pn.id}`,
        label: `${pn.name} karung (${sizesText} · stok: ${formatQuantity(pn.stock)} kg)`,
      })
    }

    for (const item of products) {
      if (item.type === 'karung') continue
      opts.push({
        value: item.id,
        label: `${item.label} · stok: ${formatQuantity(item.stock)} ${item.baseUnit}`,
      })
    }

    return opts.sort((a, b) => a.label.localeCompare(b.label, 'id-ID'))
  }, [products, productNames])

  const isKarungMode = selectedKey.startsWith(KARUNG_PREFIX)
  const selectedKarungNameId = isKarungMode
    ? selectedKey.slice(KARUNG_PREFIX.length)
    : ''
  const selectedKarungName = useMemo(
    () =>
      isKarungMode
        ? (productNames.find((pn) => pn.id === selectedKarungNameId) ?? null)
        : null,
    [isKarungMode, productNames, selectedKarungNameId],
  )
  const selectedProduct = useMemo(
    () =>
      !isKarungMode
        ? (products.find((p) => p.id === selectedKey) ?? null)
        : null,
    [isKarungMode, products, selectedKey],
  )

  function handleSelectChange(nextKey: string) {
    setSelectedKey(nextKey)
    setQuantity(null)
    setFormError(null)
    setServerFieldErrors({})

    if (nextKey.startsWith(KARUNG_PREFIX)) {
      const nameId = nextKey.slice(KARUNG_PREFIX.length)
      const matchedName = productNames.find((pn) => pn.id === nameId)
      if (matchedName) {
        setKarungRows(
          matchedName.karungProducts.map((k) => ({
            productId: k.id,
            size: k.size,
            quantity: null,
          })),
        )
      } else {
        setKarungRows([])
      }
    } else {
      setKarungRows([])
    }
  }

  function handleProductCreated(
    message: string,
    result?: ProductFormCreatedResult,
  ) {
    toast.success('Barang baru ditambahkan', message)
    if (!result) return
    if (result.isKarung) {
      setSelectedKey(`${KARUNG_PREFIX}${result.productNameId}`)
    } else if (result.firstProductId) {
      setSelectedKey(result.firstProductId)
    }
    setQuantity(null)
    setFormError(null)
    setServerFieldErrors({})
  }

  // Pastikan karungRows tersinkron jika daftar karung baru saja dimuat setelah tambah barang
  const effectiveKarungRows: Array<KarungStockEntryRowValue> = useMemo(() => {
    if (!isKarungMode || !selectedKarungName) return []
    const existingQtyMap = new Map(
      karungRows.map((r) => [r.productId, r.quantity]),
    )
    return selectedKarungName.karungProducts.map((k) => ({
      productId: k.id,
      size: k.size,
      quantity: existingQtyMap.get(k.id) ?? null,
    }))
  }, [isKarungMode, selectedKarungName, karungRows])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    setServerFieldErrors({})

    if (!selectedKey) {
      setServerFieldErrors({ productId: 'Barang wajib dipilih.' })
      return
    }
    if (!entryDate) {
      setServerFieldErrors({ entryDate: 'Tanggal masuk wajib diisi.' })
      return
    }

    if (isKarungMode) {
      if (!selectedKarungName) {
        setFormError('Nama barang karung tidak ditemukan.')
        return
      }
      const filled = effectiveKarungRows.filter(
        (r) => r.quantity !== null && r.quantity > 0,
      )
      if (filled.length === 0) {
        setServerFieldErrors({
          rows: 'Isi jumlah karung lebih dari 0 minimal pada satu ukuran.',
        })
        return
      }
      for (const row of effectiveKarungRows) {
        if (
          row.quantity !== null &&
          (!Number.isInteger(row.quantity) || row.quantity < 0)
        ) {
          setServerFieldErrors({
            rows: `Jumlah karung ${row.size} kg harus bilangan bulat 0 atau lebih.`,
          })
          return
        }
      }

      try {
        const res = await createEntryMutation.mutateAsync({
          mode: 'karung',
          productNameId: selectedKarungName.id,
          entryDate,
          rows: effectiveKarungRows.map((r) => ({
            productId: r.productId,
            quantity: r.quantity,
          })),
        })

        toast.success(
          'Barang masuk dicatat',
          `${res.data.productName} bertambah +${formatQuantity(res.data.totalBaseQuantity)} ${res.data.baseUnit} (${res.data.entriesCount} ukuran karung). Stok sekarang: ${formatQuantity(res.data.newStock)} ${res.data.baseUnit}.`,
        )

        setSelectedKey('')
        setKarungRows([])
        setEntryDate(getTodayWita())
        setFormResetKey((prev) => prev + 1)
      } catch (error) {
        if (isApiError(error)) {
          setServerFieldErrors(error.fieldErrors)
          setFormError(error.message)
          return
        }
        setFormError(getErrorMessage(error))
      }
      return
    }

    // Single product mode
    if (!selectedProduct) {
      setServerFieldErrors({ productId: 'Barang wajib dipilih.' })
      return
    }
    if (
      quantity === null ||
      !isValidQuantityForType(selectedProduct.type, quantity)
    ) {
      setServerFieldErrors({
        quantity:
          selectedProduct.type === 'kg'
            ? 'Masukkan jumlah lebih dari 0 (maksimal 1 angka di belakang koma, mis. 0,5).'
            : `Jumlah ${selectedProduct.type} harus bilangan bulat lebih dari 0.`,
      })
      return
    }

    try {
      const res = await createEntryMutation.mutateAsync({
        mode: 'single',
        productId: selectedProduct.id,
        quantity,
        entryDate,
      })

      toast.success(
        'Barang masuk dicatat',
        `${res.data.productLabel ?? res.data.productName} bertambah +${formatQuantity(res.data.totalBaseQuantity)} ${res.data.baseUnit}. Stok sekarang: ${formatQuantity(res.data.newStock)} ${res.data.baseUnit}.`,
      )

      setSelectedKey('')
      setQuantity(null)
      setEntryDate(getTodayWita())
      setFormResetKey((prev) => prev + 1)
    } catch (error) {
      if (isApiError(error)) {
        setServerFieldErrors(error.fieldErrors)
        setFormError(error.message)
        return
      }
      setFormError(getErrorMessage(error))
    }
  }

  if (productsQuery.isPending || productNamesQuery.isPending) {
    return <Skeleton variant="form" rows={3} />
  }

  if (productsQuery.isError || productNamesQuery.isError) {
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
                productsQuery.error ?? productNamesQuery.error,
                'Daftar barang diperlukan sebelum mencatat barang masuk.',
              )}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void productsQuery.refetch()
            void productNamesQuery.refetch()
          }}
          leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
        >
          Coba Lagi
        </Button>
      </div>
    )
  }

  const singleValidQty =
    selectedProduct !== null &&
    quantity !== null &&
    isValidQuantityForType(selectedProduct.type, quantity)
  const singleAddedBase =
    singleValidQty && selectedProduct
      ? calculateBaseQuantity(quantity, selectedProduct.contentSize)
      : 0
  const singleNextStock = selectedProduct
    ? fromTenths(toTenths(selectedProduct.stock) + toTenths(singleAddedBase))
    : 0

  const karungTotalAddedKg = effectiveKarungRows.reduce(
    (sum, r) =>
      r.quantity && r.quantity > 0
        ? sum + calculateBaseQuantity(r.quantity, r.size)
        : sum,
    0,
  )
  const karungNextStock = selectedKarungName
    ? fromTenths(
        toTenths(selectedKarungName.stock) + toTenths(karungTotalAddedKg),
      )
    : 0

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
            Pilih barang dan jumlah yang datang. Stok otomatis dikonversi ke
            satuan dasar setelah disimpan.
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

      {selectOptions.length === 0 && (
        <div
          role="status"
          className="alert alert-warning alert-soft flex items-start gap-2.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Belum ada barang aktif di daftar. Klik{' '}
            <strong>Tambah Barang Baru</strong> di atas untuk membuat barang
            pertama.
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
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className={isKarungMode ? 'md:col-span-8' : 'md:col-span-6'}>
            <SelectField
              field={{
                name: 'productId',
                state: { value: selectedKey, meta: { errors: [] } },
                handleBlur: () => {},
                handleChange: handleSelectChange,
              }}
              label="Barang"
              placeholder={
                selectOptions.length === 0
                  ? 'Belum ada barang tersedia'
                  : 'Pilih barang yang masuk...'
              }
              options={selectOptions}
              hint={
                selectedProduct
                  ? formatConversionHint(
                      selectedProduct.type,
                      selectedProduct.contentSize,
                    )
                  : selectedKarungName
                    ? `Stok gabung ${selectedKarungName.name} saat ini: ${formatQuantity(selectedKarungName.stock)} kg.`
                    : undefined
              }
              required
              disabled={
                createEntryMutation.isPending || selectOptions.length === 0
              }
              error={
                serverFieldErrors.productId ?? serverFieldErrors.productNameId
              }
            />
          </div>

          {!isKarungMode && (
            <div className="md:col-span-3">
              <NumberField
                field={{
                  name: 'quantity',
                  state: { value: quantity, meta: { errors: [] } },
                  handleBlur: () => {},
                  handleChange: (val) => {
                    setQuantity(val)
                    setServerFieldErrors((prev) => {
                      const next = { ...prev }
                      delete next.quantity
                      return next
                    })
                  },
                }}
                label="Jumlah Masuk"
                placeholder="0"
                min={
                  selectedProduct &&
                  isDecimalAllowedForType(selectedProduct.type)
                    ? 0.1
                    : 1
                }
                step={
                  selectedProduct &&
                  isDecimalAllowedForType(selectedProduct.type)
                    ? 0.1
                    : 1
                }
                unit={selectedProduct?.type}
                required
                disabled={
                  createEntryMutation.isPending ||
                  selectOptions.length === 0 ||
                  !selectedProduct
                }
                error={serverFieldErrors.quantity}
              />
            </div>
          )}

          <div className={isKarungMode ? 'md:col-span-4' : 'md:col-span-3'}>
            <DateField
              field={{
                name: 'entryDate',
                state: { value: entryDate, meta: { errors: [] } },
                handleBlur: () => {},
                handleChange: (val) => {
                  setEntryDate(val)
                  setServerFieldErrors((prev) => {
                    const next = { ...prev }
                    delete next.entryDate
                    return next
                  })
                },
              }}
              label="Tanggal Masuk"
              required
              disabled={
                createEntryMutation.isPending || selectOptions.length === 0
              }
              error={serverFieldErrors.entryDate}
            />
          </div>
        </div>

        {isKarungMode && selectedKarungName && (
          <KarungMultiInputField
            mode="stock-entry"
            label={`Jumlah Karung Masuk — ${selectedKarungName.name}`}
            rows={effectiveKarungRows}
            disabled={createEntryMutation.isPending}
            error={serverFieldErrors.rows}
            onChange={(nextRows) => {
              setKarungRows(nextRows)
              setServerFieldErrors((prev) => {
                const next = { ...prev }
                delete next.rows
                return next
              })
            }}
          />
        )}

        {singleValidQty && selectedProduct && (
          <div
            role="status"
            className="alert alert-success alert-soft flex items-start gap-2 text-xs sm:text-sm"
          >
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold tabular-nums">
                Konversi:{' '}
                {formatConversionPreview(
                  quantity,
                  selectedProduct.type,
                  selectedProduct.contentSize,
                )}
              </p>
              <p className="text-xs opacity-90 mt-0.5">
                Stok <strong>{selectedProduct.productName}</strong> akan
                bertambah dari{' '}
                <strong className="tabular-nums">
                  {formatQuantity(selectedProduct.stock)}
                </strong>{' '}
                menjadi{' '}
                <strong className="tabular-nums">
                  {formatQuantity(singleNextStock)} {selectedProduct.baseUnit}
                </strong>
                .
              </p>
            </div>
          </div>
        )}

        {isKarungMode && selectedKarungName && karungTotalAddedKg > 0 && (
          <div
            role="status"
            className="alert alert-success alert-soft flex items-start gap-2 text-xs sm:text-sm"
          >
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              Stok <strong>{selectedKarungName.name}</strong> akan bertambah{' '}
              <strong className="tabular-nums">
                +{formatQuantity(karungTotalAddedKg)} kg
              </strong>{' '}
              (dari{' '}
              <strong className="tabular-nums">
                {formatQuantity(selectedKarungName.stock)} kg
              </strong>{' '}
              menjadi{' '}
              <strong className="tabular-nums">
                {formatQuantity(karungNextStock)} kg
              </strong>
              ).
            </span>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={createEntryMutation.isPending}
            disabled={selectOptions.length === 0}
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
