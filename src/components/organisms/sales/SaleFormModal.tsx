import { useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Coins,
  Minus,
  Plus,
  RefreshCw,
  ShoppingCart,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import { EmptyState } from '@/components/molecules/EmptyState'
import {
  NumberField,
  RupiahField,
  SelectField,
} from '@/components/molecules/FormFields'
import type { SelectOption } from '@/components/molecules/FormFields'
import { Modal } from '@/components/organisms/Modal'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useConfirm } from '@/lib/confirm'
import { formatRupiah } from '@/lib/format'
import {
  calculateBaseQuantity,
  calculateLineSubtotal,
  formatConversionHint,
  formatConversionPreview,
  formatQuantity,
  fromTenths,
  isDecimalAllowedForType,
  isValidQuantityForType,
  toTenths,
} from '@/lib/products'
import type { BaseUnit } from '@/lib/products'
import { useToast } from '@/lib/toast'
import { useCustomerOptionsQuery } from '@/queries/customers'
import type { CustomerOption } from '@/queries/customers'
import { useProductOptionsQuery } from '@/queries/products'
import type { ProductOption } from '@/queries/products'
import { useCreateSaleMutation } from '@/queries/sales'
import type { PaymentStatus } from '@/validators/sales'
import { CustomerFormModal } from './CustomerFormModal'

type SaleStep = 1 | 2 | 3

interface CartEntry {
  productId: string
  quantity: number
}

interface ServerInsufficientItem {
  productNameId: string
  productName: string
  baseUnit: BaseUnit
  requestedBaseQuantity: number
  availableStock: number
  involvedLabels?: Array<string>
}

const EMPTY_PRODUCTS: ReadonlyArray<ProductOption> = []
const EMPTY_CUSTOMERS: ReadonlyArray<CustomerOption> = []

const SALE_STEPS: ReadonlyArray<{
  step: SaleStep
  label: string
}> = [
  { step: 1, label: 'Pilih Barang' },
  { step: 2, label: 'Cek Keranjang' },
  { step: 3, label: 'Pembayaran' },
]

export interface SaleFormModalProps {
  open: boolean
  onClose: () => void
}

interface SaleFormContentProps {
  onClose: () => void
}

function SaleFormContent({ onClose }: SaleFormContentProps) {
  const toast = useToast()
  const confirm = useConfirm()

  const productsQuery = useProductOptionsQuery()
  const [step, setStep] = useState<SaleStep>(1)
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('lunas')
  const requiresCustomer =
    paymentStatus === 'utang' || paymentStatus === 'cicil'
  const customersQuery = useCustomerOptionsQuery(step === 3 && requiresCustomer)
  const createSaleMutation = useCreateSaleMutation()

  const [selectedProductId, setSelectedProductId] = useState('')
  const [selectedQty, setSelectedQty] = useState<number | null>(1)
  const [pickerError, setPickerError] = useState<string | null>(null)
  const [pickerResetKey, setPickerResetKey] = useState(0)

  const [cart, setCart] = useState<Array<CartEntry>>([])
  const [paidAmount, setPaidAmount] = useState<number | null>(null)
  const [paidAmountError, setPaidAmountError] = useState<string | null>(null)
  const [customerId, setCustomerId] = useState('')
  const [customerError, setCustomerError] = useState<string | null>(null)
  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)

  // Kunci sinkron untuk mencegah transaksi tersimpan dua kali saat klik berulang
  const isSubmittingRef = useRef(false)

  const products = productsQuery.data ?? EMPTY_PRODUCTS
  const customers = customersQuery.data ?? EMPTY_CUSTOMERS

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  )

  const productSelectOptions: ReadonlyArray<SelectOption> = useMemo(
    () =>
      products.map((item) => ({
        value: item.id,
        label: `${item.label} · ${formatRupiah(item.sellPrice)} · stok: ${formatQuantity(item.stock)} ${item.baseUnit}`,
      })),
    [products],
  )

  const customerSelectOptions: ReadonlyArray<SelectOption> = useMemo(
    () =>
      customers.map((c) => ({
        value: c.id,
        label: c.phone ? `${c.name} (${c.phone})` : c.name,
      })),
    [customers],
  )

  const selectedProduct = selectedProductId
    ? productMap.get(selectedProductId)
    : undefined

  const enrichedCart = useMemo(() => {
    return cart
      .map((entry) => {
        const product = productMap.get(entry.productId)
        if (!product) {
          return null
        }
        return {
          ...entry,
          product,
          baseQuantity: calculateBaseQuantity(
            entry.quantity,
            product.contentSize,
          ),
          subtotal: calculateLineSubtotal(entry.quantity, product.sellPrice),
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
  }, [cart, productMap])

  const grandTotal = useMemo(
    () => enrichedCart.reduce((sum, item) => sum + item.subtotal, 0),
    [enrichedCart],
  )

  // Hitung total kebutuhan satuan dasar untuk satu nama barang di keranjang (termasuk simulasi perubahan)
  const calculateTotalBaseTenthsForName = (
    productNameId: string,
    override?: { productId: string; quantity: number },
  ): number => {
    let totalTenths = 0
    let appliedOverride = false

    for (const entry of cart) {
      const product = productMap.get(entry.productId)
      if (!product || product.productNameId !== productNameId) continue
      const qty =
        override && entry.productId === override.productId
          ? ((appliedOverride = true), override.quantity)
          : entry.quantity
      if (qty > 0) {
        totalTenths += toTenths(
          calculateBaseQuantity(qty, product.contentSize),
        )
      }
    }

    if (override && !appliedOverride && override.quantity > 0) {
      const product = productMap.get(override.productId)
      if (product && product.productNameId === productNameId) {
        totalTenths += toTenths(
          calculateBaseQuantity(override.quantity, product.contentSize),
        )
      }
    }

    return totalTenths
  }

  const showStockWarningModal = (
    productName: string,
    availableStock: number,
    baseUnit: BaseUnit,
    requestedBaseQuantity?: number,
    involvedLabels?: ReadonlyArray<string>,
  ) => {
    void confirm({
      variant: 'warning',
      title: 'Stok Tidak Mencukupi',
      description: (
        <div className="space-y-1.5">
          <p>
            Penjualan{' '}
            <strong className="text-base-content">{productName}</strong> tidak
            dapat dilanjutkan karena melebihi stok yang tersedia.
          </p>
          <p>
            Stok tersedia saat ini:{' '}
            <strong className="text-base-content tabular-nums">
              {formatQuantity(availableStock)} {baseUnit}
            </strong>
            {requestedBaseQuantity !== undefined && (
              <>
                {' '}
                (total dibutuhkan:{' '}
                <strong className="text-base-content tabular-nums">
                  {formatQuantity(requestedBaseQuantity)} {baseUnit}
                </strong>
                )
              </>
            )}
            .
          </p>
          {involvedLabels && involvedLabels.length > 1 && (
            <p className="text-xs text-base-content/75">
              Menggabungkan stok dari: {involvedLabels.join(', ')}.
            </p>
          )}
          <p className="text-xs text-base-content/65">
            Sesuaikan jumlah pembelian agar tidak melebihi stok dalam satuan{' '}
            {baseUnit}.
          </p>
        </div>
      ),
      hideCancel: true,
      confirmLabel: 'Tutup',
    })
  }

  const validateCartStockLocally = (): boolean => {
    const neededByNameId = new Map<
      string,
      {
        productName: string
        baseUnit: BaseUnit
        availableStock: number
        neededTenths: number
        labels: Array<string>
      }
    >()

    for (const item of enrichedCart) {
      const pnId = item.product.productNameId
      const prev = neededByNameId.get(pnId)
      const baseTenths = toTenths(item.baseQuantity)
      if (prev) {
        prev.neededTenths += baseTenths
        prev.labels.push(item.product.label)
      } else {
        neededByNameId.set(pnId, {
          productName: item.product.productName,
          baseUnit: item.product.baseUnit,
          availableStock: item.product.stock,
          neededTenths: baseTenths,
          labels: [item.product.label],
        })
      }
    }

    for (const group of neededByNameId.values()) {
      if (
        toTenths(group.availableStock) <= 0 ||
        group.neededTenths > toTenths(group.availableStock)
      ) {
        showStockWarningModal(
          group.productName,
          group.availableStock,
          group.baseUnit,
          fromTenths(group.neededTenths),
          group.labels,
        )
        return false
      }
    }

    return true
  }

  const handleAddToCart = () => {
    setPickerError(null)
    setCheckoutError(null)

    if (!selectedProductId || !selectedProduct) {
      setPickerError('Pilih barang terlebih dahulu.')
      return
    }

    if (
      selectedQty === null ||
      !isValidQuantityForType(selectedProduct.type, selectedQty)
    ) {
      setPickerError(
        selectedProduct.type === 'kg'
          ? 'Jumlah kg harus lebih dari 0 (maksimal 1 angka desimal, mis. 0,5).'
          : `Jumlah ${selectedProduct.type} harus bilangan bulat lebih dari 0.`,
      )
      return
    }

    const existing = cart.find((item) => item.productId === selectedProductId)
    const nextItemQty = fromTenths(
      toTenths(existing?.quantity ?? 0) + toTenths(selectedQty),
    )

    const totalNeededTenths = calculateTotalBaseTenthsForName(
      selectedProduct.productNameId,
      { productId: selectedProductId, quantity: nextItemQty },
    )
    const availableTenths = toTenths(selectedProduct.stock)

    if (availableTenths <= 0 || totalNeededTenths > availableTenths) {
      showStockWarningModal(
        selectedProduct.productName,
        selectedProduct.stock,
        selectedProduct.baseUnit,
        fromTenths(totalNeededTenths),
      )
      return
    }

    setCart((prev) => {
      const found = prev.find((item) => item.productId === selectedProductId)
      if (found) {
        return prev.map((item) =>
          item.productId === selectedProductId
            ? { ...item, quantity: nextItemQty }
            : item,
        )
      }
      return [...prev, { productId: selectedProductId, quantity: selectedQty }]
    })

    setSelectedProductId('')
    setSelectedQty(1)
    setPickerResetKey((prev) => prev + 1)
  }

  const handleStepCartItem = (productId: string, delta: number) => {
    setCheckoutError(null)
    const product = productMap.get(productId)
    const entry = cart.find((item) => item.productId === productId)
    if (!product || !entry) {
      return
    }

    const nextTenths = toTenths(entry.quantity) + toTenths(delta)
    if (nextTenths <= 0) {
      setCart((prev) => prev.filter((item) => item.productId !== productId))
      return
    }

    const nextQty = fromTenths(nextTenths)
    const totalNeededTenths = calculateTotalBaseTenthsForName(
      product.productNameId,
      { productId, quantity: nextQty },
    )
    const availableTenths = toTenths(product.stock)

    if (totalNeededTenths > availableTenths) {
      showStockWarningModal(
        product.productName,
        product.stock,
        product.baseUnit,
        fromTenths(totalNeededTenths),
      )
      return
    }

    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, quantity: nextQty } : item,
      ),
    )
  }

  const handleRemoveCartItem = (productId: string) => {
    setCheckoutError(null)
    setCart((prev) => prev.filter((item) => item.productId !== productId))
  }

  const handleCustomerCreated = (message: string, created: CustomerOption) => {
    toast.success('Pembeli baru ditambahkan', message)
    setCustomerError(null)
    setCustomerId(created.id)
  }

  const handleGoToStep = (targetStep: SaleStep) => {
    setPickerError(null)
    setCheckoutError(null)
    setCustomerError(null)
    setPaidAmountError(null)

    if (targetStep > 1 && enrichedCart.length === 0) {
      setPickerError('Tambahkan minimal 1 barang ke keranjang terlebih dahulu.')
      return
    }

    if (targetStep === 3 && !validateCartStockLocally()) {
      return
    }

    setStep(targetStep)
  }

  const handleSaveSale = async () => {
    if (isSubmittingRef.current || createSaleMutation.isPending) {
      return
    }

    setCheckoutError(null)
    setCustomerError(null)
    setPaidAmountError(null)

    if (enrichedCart.length === 0) {
      setCheckoutError('Tambahkan minimal 1 barang ke keranjang.')
      setStep(1)
      return
    }

    if (!validateCartStockLocally()) {
      return
    }

    let hasValidationError = false

    if (paymentStatus === 'cicil') {
      if (
        paidAmount === null ||
        !Number.isInteger(paidAmount) ||
        paidAmount <= 0
      ) {
        setPaidAmountError('Jumlah yang dibayar sekarang harus lebih dari Rp0.')
        hasValidationError = true
      } else if (paidAmount >= grandTotal) {
        setPaidAmountError(
          'Jumlah dibayar sebagian harus kurang dari total belanja. Pilih "Lunas" jika dibayar penuh.',
        )
        hasValidationError = true
      }
    }

    if (requiresCustomer && !customerId) {
      setCustomerError(
        paymentStatus === 'cicil'
          ? 'Nama pembeli wajib dipilih untuk transaksi bayar sebagian.'
          : 'Nama pembeli wajib dipilih untuk transaksi utang.',
      )
      hasValidationError = true
    }

    if (hasValidationError) {
      return
    }

    isSubmittingRef.current = true
    try {
      const res = await createSaleMutation.mutateAsync({
        items: enrichedCart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        paymentStatus,
        paidAmount:
          paymentStatus === 'cicil'
            ? (paidAmount ?? 0)
            : paymentStatus === 'lunas'
              ? grandTotal
              : 0,
        customerId: requiresCustomer ? customerId : '',
      })

      const toastDetail =
        res.data.paymentStatus === 'cicil'
          ? `Total ${formatRupiah(res.data.total)} · Dibayar awal ${formatRupiah(res.data.paidAmount)} · Sisa utang ${formatRupiah(res.data.remainingDebt)} (${res.data.customerName ?? 'Pembeli'}).`
          : res.data.paymentStatus === 'utang'
            ? `Total ${formatRupiah(res.data.total)} · Utang (${res.data.customerName ?? 'Pembeli'}). Stok barang sudah berkurang otomatis.`
            : `Total ${formatRupiah(res.data.total)} · Lunas. Stok barang sudah berkurang otomatis.`

      toast.success('Transaksi berhasil disimpan', toastDetail)

      onClose()
    } catch (error) {
      if (isApiError(error) && error.code === 'INSUFFICIENT_STOCK') {
        void productsQuery.refetch()
        const detailsList = error.details?.insufficientItems as
          | ReadonlyArray<ServerInsufficientItem>
          | undefined
        const first = detailsList?.[0]
        if (first) {
          showStockWarningModal(
            first.productName,
            first.availableStock,
            first.baseUnit,
            first.requestedBaseQuantity,
            first.involvedLabels,
          )
        } else {
          void confirm({
            variant: 'warning',
            title: 'Stok Tidak Mencukupi',
            description: error.message,
            hideCancel: true,
            confirmLabel: 'Tutup',
          })
        }
        return
      }

      if (isApiError(error) && error.fieldErrors.paidAmount) {
        setPaidAmountError(error.fieldErrors.paidAmount)
      }
      if (isApiError(error) && error.fieldErrors.customerId) {
        setCustomerError(error.fieldErrors.customerId)
      }
      setCheckoutError(getErrorMessage(error, 'Gagal menyimpan transaksi.'))
    } finally {
      isSubmittingRef.current = false
    }
  }

  if (productsQuery.isPending) {
    return <Skeleton variant="form" rows={4} />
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
            <h3 className="text-sm font-semibold text-base-content">
              Gagal memuat daftar barang
            </h3>
            <p className="text-xs text-base-content/75">
              {getErrorMessage(
                productsQuery.error,
                'Daftar barang diperlukan untuk melayani penjualan di kasir.',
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

  const pickerValidQty =
    selectedProduct !== undefined &&
    selectedQty !== null &&
    isValidQuantityForType(selectedProduct.type, selectedQty)

  return (
    <div className="space-y-5">
      {/* Indikator Langkah (daisyUI steps) */}
      <nav aria-label="Langkah transaksi kasir">
        <ul className="steps steps-horizontal w-full text-xs sm:text-sm">
          {SALE_STEPS.map((item) => {
            const isCompletedOrActive = step >= item.step
            const canClick =
              !createSaleMutation.isPending &&
              (item.step <= step || enrichedCart.length > 0)

            return (
              <li
                key={item.step}
                className={cn(
                  'step',
                  isCompletedOrActive && 'step-primary',
                )}
              >
                <button
                  type="button"
                  disabled={!canClick}
                  onClick={() => handleGoToStep(item.step)}
                  className={cn(
                    'mt-1 text-xs font-medium transition-colors sm:text-sm',
                    step === item.step
                      ? 'font-semibold text-primary'
                      : canClick
                        ? 'text-base-content/75 hover:text-primary cursor-pointer'
                        : 'text-base-content/45 cursor-not-allowed',
                  )}
                  aria-current={step === item.step ? 'step' : undefined}
                >
                  {item.label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* LANGKAH 1: PILIH BARANG */}
      {step === 1 && (
        <div className="space-y-4">
          {products.length === 0 ? (
            <div
              role="status"
              className="alert alert-warning alert-soft flex flex-col items-start gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Belum ada barang aktif di daftar. Tambahkan barang terlebih
                  dahulu di menu <strong>Data Barang</strong>.
                </span>
              </div>
              <Link
                to="/barang"
                search={{ aksi: 'tambah', kembali: '/kasir' }}
                className="btn btn-primary btn-sm min-h-9 shrink-0 gap-1.5"
              >
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                <span>Tambah Barang</span>
              </Link>
            </div>
          ) : (
            <div className="space-y-3 rounded-box border border-base-300 bg-base-200/30 p-4">
              {pickerError && (
                <div
                  role="alert"
                  className="alert alert-error alert-soft flex items-start gap-2 text-sm"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{pickerError}</span>
                </div>
              )}

              <div
                key={pickerResetKey}
                className="grid grid-cols-1 gap-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-8">
                  <SelectField
                    field={{
                      name: 'selectedProductId',
                      state: {
                        value: selectedProductId,
                        meta: { errors: [] },
                      },
                      handleBlur: () => undefined,
                      handleChange: (val) => {
                        setPickerError(null)
                        setSelectedProductId(val)
                        const nextProd = productMap.get(val)
                        if (
                          nextProd &&
                          selectedQty !== null &&
                          !isDecimalAllowedForType(nextProd.type) &&
                          !Number.isInteger(selectedQty)
                        ) {
                          setSelectedQty(1)
                        }
                      },
                    }}
                    label="Barang"
                    placeholder="Pilih barang..."
                    options={productSelectOptions}
                    hint={
                      selectedProduct
                        ? formatConversionHint(
                            selectedProduct.type,
                            selectedProduct.contentSize,
                          )
                        : 'Pilih barang sesuai jenisnya (eceran, dus, rak, atau karung).'
                    }
                    required
                    disabled={createSaleMutation.isPending}
                  />
                </div>

                <div className="sm:col-span-4">
                  <NumberField
                    field={{
                      name: 'selectedQty',
                      state: {
                        value: selectedQty,
                        meta: { errors: [] },
                      },
                      handleBlur: () => undefined,
                      handleChange: (val) => {
                        setPickerError(null)
                        setSelectedQty(val)
                      },
                    }}
                    label="Jumlah"
                    placeholder="1"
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
                    disabled={createSaleMutation.isPending}
                  />
                </div>
              </div>

              {pickerValidQty && selectedProduct && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-field border border-base-300 bg-base-100 px-3 py-2 text-xs">
                  <span className="font-medium text-base-content tabular-nums">
                    Konversi:{' '}
                    {formatConversionPreview(
                      selectedQty,
                      selectedProduct.type,
                      selectedProduct.contentSize,
                    )}
                  </span>
                  <span className="font-semibold text-primary tabular-nums">
                    Subtotal:{' '}
                    {formatRupiah(
                      calculateLineSubtotal(
                        selectedQty,
                        selectedProduct.sellPrice,
                      ),
                    )}
                  </span>
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={handleAddToCart}
                  disabled={createSaleMutation.isPending}
                  leftIcon={<Plus className="size-4" aria-hidden="true" />}
                  className="w-full sm:w-auto"
                >
                  Tambah ke Keranjang
                </Button>
              </div>
            </div>
          )}

          {/* Ringkasan Cepat Barang yang Sudah Masuk Keranjang */}
          <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingCart
                  className="size-4 text-primary"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-semibold text-base-content">
                  Isi Keranjang
                </h3>
              </div>
              <span className="text-xs font-medium text-base-content/65 tabular-nums">
                {enrichedCart.length} jenis barang
              </span>
            </div>

            {enrichedCart.length === 0 ? (
              <p className="py-3 text-center text-xs text-base-content/65">
                Belum ada barang di keranjang. Pilih barang di atas lalu tekan{' '}
                <strong className="text-base-content">Tambah ke Keranjang</strong>.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-base-300">
                  {enrichedCart.map((item) => (
                    <li
                      key={item.productId}
                      className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-base-content">
                          {item.product.label}
                        </p>
                        <p className="text-xs text-base-content/65 tabular-nums">
                          {formatQuantity(item.quantity)} {item.product.type} ×{' '}
                          {formatRupiah(item.product.sellPrice)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-semibold tabular-nums text-base-content">
                          {formatRupiah(item.subtotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCartItem(item.productId)}
                          className="btn btn-ghost btn-xs btn-square text-error hover:bg-error/10"
                          aria-label={`Hapus ${item.product.label}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="flex items-center justify-between border-t border-base-300 pt-2.5 text-sm">
                  <span className="font-medium text-base-content/75">
                    Total Sementara
                  </span>
                  <span className="text-base font-bold tabular-nums text-base-content">
                    {formatRupiah(grandTotal)}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={createSaleMutation.isPending}
              className="w-full sm:w-auto"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => handleGoToStep(2)}
              disabled={enrichedCart.length === 0}
              rightIcon={<ArrowRight className="size-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Lanjut ke Keranjang ({enrichedCart.length})
            </Button>
          </div>
        </div>
      )}

      {/* LANGKAH 2: CEK KERANJANG */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-base-content">
                Periksa Barang & Jumlah Belanja
              </h3>
              <p className="text-xs text-base-content/70">
                Sesuaikan jumlah barang atau tambahkan barang lain sebelum
                lanjut ke pembayaran.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStep(1)}
              leftIcon={<Plus className="size-3.5" aria-hidden="true" />}
              className="shrink-0"
            >
              Tambah Barang
            </Button>
          </div>

          {enrichedCart.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart className="size-6" aria-hidden="true" />}
              title="Keranjang kosong"
              description="Kembali ke langkah pertama untuk menambahkan barang belanja."
              action={
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setStep(1)}
                  leftIcon={<Plus className="size-4" aria-hidden="true" />}
                >
                  Pilih Barang
                </Button>
              }
              className="py-6"
            />
          ) : (
            <>
              <div className="rounded-box border border-base-300 bg-base-100 p-4">
                <ul className="divide-y divide-base-300">
                  {enrichedCart.map((item) => {
                    const stepDelta = isDecimalAllowedForType(item.product.type)
                      ? 0.5
                      : 1
                    const showConversionLine = item.product.contentSize > 1

                    return (
                      <li
                        key={item.productId}
                        className="py-3.5 first:pt-0 last:pb-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-base-content truncate">
                            {item.product.label}
                          </p>
                          <p className="text-xs text-base-content/65 tabular-nums">
                            {formatRupiah(item.product.sellPrice)} /{' '}
                            {item.product.type} · Stok{' '}
                            {item.product.productName}:{' '}
                            {formatQuantity(item.product.stock)}{' '}
                            {item.product.baseUnit}
                          </p>
                          {showConversionLine && (
                            <p className="text-xs font-medium text-primary tabular-nums">
                              {formatConversionPreview(
                                item.quantity,
                                item.product.type,
                                item.product.contentSize,
                              )}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2.5 sm:justify-end">
                          <div
                            className="join"
                            role="group"
                            aria-label={`Ubah jumlah ${item.product.label}`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                handleStepCartItem(item.productId, -stepDelta)
                              }
                              disabled={createSaleMutation.isPending}
                              className="btn join-item btn-sm min-h-10 btn-ghost border border-base-300"
                              aria-label={`Kurangi ${item.product.label}`}
                            >
                              <Minus className="size-4" aria-hidden="true" />
                            </button>
                            <span className="join-item flex min-h-10 min-w-14 items-center justify-center border-y border-base-300 bg-base-200/50 px-2.5 text-sm font-semibold tabular-nums text-base-content">
                              {formatQuantity(item.quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleStepCartItem(item.productId, stepDelta)
                              }
                              disabled={createSaleMutation.isPending}
                              className="btn join-item btn-sm min-h-10 btn-ghost border border-base-300"
                              aria-label={`Tambah ${item.product.label}`}
                            >
                              <Plus className="size-4" aria-hidden="true" />
                            </button>
                          </div>

                          <span className="min-w-24 text-right text-sm font-bold tabular-nums text-base-content">
                            {formatRupiah(item.subtotal)}
                          </span>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveCartItem(item.productId)}
                            disabled={createSaleMutation.isPending}
                            aria-label={`Hapus ${item.product.label} dari keranjang`}
                            className="min-h-10 px-2.5 text-error hover:bg-error/10"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>

              <div className="rounded-box bg-base-200 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-base-content/70">
                    Total ({enrichedCart.length} jenis barang)
                  </p>
                  <p className="text-sm font-medium text-base-content">
                    Total Harga
                  </p>
                </div>
                <span className="text-2xl font-bold tracking-tight tabular-nums text-base-content">
                  {formatRupiah(grandTotal)}
                </span>
              </div>
            </>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setStep(1)}
              leftIcon={<ArrowLeft className="size-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => handleGoToStep(3)}
              disabled={enrichedCart.length === 0}
              rightIcon={<ArrowRight className="size-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Lanjut ke Pembayaran
            </Button>
          </div>
        </div>
      )}

      {/* LANGKAH 3: PEMBAYARAN */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="rounded-box border border-base-300 bg-base-200/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-base-content/70">
                Ringkasan Belanja ({enrichedCart.length} jenis barang)
              </span>
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={createSaleMutation.isPending}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Ubah Keranjang
              </button>
            </div>

            <ul className="space-y-1 text-xs text-base-content/80">
              {enrichedCart.map((item) => (
                <li
                  key={item.productId}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    {item.product.label} ({formatQuantity(item.quantity)}{' '}
                    {item.product.type})
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatRupiah(item.subtotal)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-base-300 pt-2.5">
              <span className="text-sm font-semibold text-base-content">
                Total Harga
              </span>
              <span className="text-2xl font-bold tracking-tight tabular-nums text-base-content">
                {formatRupiah(grandTotal)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-base-content">Cara Bayar</p>
            <div
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              role="group"
              aria-label="Pilih cara bayar"
            >
              <button
                type="button"
                onClick={() => {
                  setPaymentStatus('lunas')
                  setPaidAmountError(null)
                  setCustomerError(null)
                  setCheckoutError(null)
                }}
                disabled={createSaleMutation.isPending}
                aria-pressed={paymentStatus === 'lunas'}
                className={cn(
                  'btn min-h-12 gap-2 text-sm font-semibold',
                  paymentStatus === 'lunas'
                    ? 'btn-primary'
                    : 'btn-ghost border border-base-300 bg-base-100 text-base-content',
                )}
              >
                <Banknote className="size-4 shrink-0" aria-hidden="true" />
                <span>Lunas</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaymentStatus('cicil')
                  setPaidAmountError(null)
                  setCustomerError(null)
                  setCheckoutError(null)
                }}
                disabled={createSaleMutation.isPending}
                aria-pressed={paymentStatus === 'cicil'}
                className={cn(
                  'btn min-h-12 gap-2 text-sm font-semibold',
                  paymentStatus === 'cicil'
                    ? 'btn-info'
                    : 'btn-ghost border border-base-300 bg-base-100 text-base-content',
                )}
              >
                <Coins className="size-4 shrink-0" aria-hidden="true" />
                <span>Bayar Sebagian</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaymentStatus('utang')
                  setPaidAmountError(null)
                  setCustomerError(null)
                  setCheckoutError(null)
                }}
                disabled={createSaleMutation.isPending}
                aria-pressed={paymentStatus === 'utang'}
                className={cn(
                  'btn min-h-12 gap-2 text-sm font-semibold',
                  paymentStatus === 'utang'
                    ? 'btn-warning'
                    : 'btn-ghost border border-base-300 bg-base-100 text-base-content',
                )}
              >
                <Wallet className="size-4 shrink-0" aria-hidden="true" />
                <span>Utang</span>
              </button>
            </div>
          </div>

          {paymentStatus === 'cicil' && (
            <div className="space-y-3 rounded-box border border-info/35 bg-info/5 p-4">
              <RupiahField
                field={{
                  name: 'paidAmount',
                  state: {
                    value: paidAmount,
                    meta: { errors: [] },
                  },
                  handleBlur: () => undefined,
                  handleChange: (val) => {
                    setPaidAmountError(null)
                    setCheckoutError(null)
                    setPaidAmount(val)
                  },
                }}
                label="Jumlah Dibayar Sekarang"
                placeholder="Masukkan nominal yang dibayar..."
                hint={`Harus lebih dari Rp0 dan kurang dari ${formatRupiah(grandTotal)}.`}
                required
                disabled={createSaleMutation.isPending}
                error={paidAmountError ?? undefined}
                validator={false}
              />

              {paidAmount !== null &&
                Number.isInteger(paidAmount) &&
                paidAmount > 0 &&
                paidAmount < grandTotal && (
                  <div className="grid grid-cols-1 gap-2 rounded-field border border-base-300 bg-base-100 p-3 text-xs sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-2 sm:block">
                      <span className="text-base-content/65">
                        Dibayar sekarang
                      </span>
                      <p className="font-semibold text-base-content tabular-nums sm:mt-0.5 sm:text-sm">
                        {formatRupiah(paidAmount)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 sm:block sm:text-right">
                      <span className="text-base-content/65">
                        Sisa masuk utang
                      </span>
                      <p className="font-bold text-warning tabular-nums sm:mt-0.5 sm:text-sm">
                        {formatRupiah(grandTotal - paidAmount)}
                      </p>
                    </div>
                  </div>
                )}
            </div>
          )}

          {requiresCustomer && (
            <div className="space-y-3 rounded-box border border-warning/35 bg-warning/5 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-base-content">
                  {paymentStatus === 'cicil'
                    ? 'Data Pembeli (Wajib untuk Bayar Sebagian)'
                    : 'Data Pembeli (Wajib untuk Utang)'}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCustomerModalOpen(true)}
                  disabled={createSaleMutation.isPending}
                  leftIcon={
                    <UserPlus className="size-3.5" aria-hidden="true" />
                  }
                  className="min-h-9"
                >
                  Pembeli Baru
                </Button>
              </div>

              {customersQuery.isPending ? (
                <div className="skeleton h-11 w-full" />
              ) : customersQuery.isError ? (
                <div className="flex items-center justify-between gap-2 text-xs text-error">
                  <span>Gagal memuat daftar pembeli.</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void customersQuery.refetch()}
                  >
                    Coba Lagi
                  </Button>
                </div>
              ) : (
                <SelectField
                  field={{
                    name: 'customerId',
                    state: {
                      value: customerId,
                      meta: { errors: [] },
                    },
                    handleBlur: () => undefined,
                    handleChange: (val) => {
                      setCustomerError(null)
                      setCheckoutError(null)
                      setCustomerId(val)
                    },
                  }}
                  label="Pilih Pembeli"
                  placeholder={
                    customers.length === 0
                      ? 'Belum ada pembeli — klik Pembeli Baru'
                      : 'Pilih nama pembeli...'
                  }
                  options={customerSelectOptions}
                  required
                  disabled={createSaleMutation.isPending}
                  error={customerError ?? undefined}
                />
              )}
            </div>
          )}

          {checkoutError && (
            <div
              role="alert"
              className="alert alert-error alert-soft flex items-start gap-2 text-sm"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{checkoutError}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setStep(2)}
              disabled={createSaleMutation.isPending}
              leftIcon={<ArrowLeft className="size-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => void handleSaveSale()}
              loading={createSaleMutation.isPending}
              disabled={
                enrichedCart.length === 0 || createSaleMutation.isPending
              }
              leftIcon={<CheckCircle2 className="size-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              {paymentStatus === 'cicil'
                ? 'Simpan Bayar Sebagian'
                : paymentStatus === 'utang'
                  ? 'Simpan sebagai Utang'
                  : 'Simpan Transaksi Lunas'}
            </Button>
          </div>
        </div>
      )}

      <CustomerFormModal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        onSuccess={handleCustomerCreated}
      />
    </div>
  )
}

export function SaleFormModal({ open, onClose }: SaleFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transaksi Baru"
      description="Ikuti langkah berikut untuk memilih barang, memeriksa keranjang, dan menyimpan pembayaran."
      size="lg"
    >
      {open ? <SaleFormContent onClose={onClose} /> : null}
    </Modal>
  )
}
