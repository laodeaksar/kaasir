import { useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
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
import { NumberField, SelectField } from '@/components/molecules/FormFields'
import type { SelectOption } from '@/components/molecules/FormFields'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useConfirm } from '@/lib/confirm'
import { formatNumber, formatRupiah } from '@/lib/format'
import { useToast } from '@/lib/toast'
import { useCustomerOptionsQuery } from '@/queries/customers'
import type { CustomerOption } from '@/queries/customers'
import { useProductOptionsQuery } from '@/queries/products'
import type { ProductOption } from '@/queries/products'
import { useCreateSaleMutation } from '@/queries/sales'
import type { PaymentStatus } from '@/validators/sales'
import { CustomerFormModal } from './CustomerFormModal'

interface CartEntry {
  productId: string
  quantity: number
}

interface ServerInsufficientItem {
  productId: string
  productName: string
  unit: string
  requestedQuantity: number
  availableStock: number
}

const EMPTY_PRODUCTS: ReadonlyArray<ProductOption> = []
const EMPTY_CUSTOMERS: ReadonlyArray<CustomerOption> = []

export interface CashierPanelProps {
  sectionRef?: RefObject<HTMLDivElement | null>
}

export function CashierPanel({ sectionRef }: CashierPanelProps) {
  const toast = useToast()
  const confirm = useConfirm()

  const productsQuery = useProductOptionsQuery()
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('lunas')
  const customersQuery = useCustomerOptionsQuery(paymentStatus === 'utang')
  const createSaleMutation = useCreateSaleMutation()

  const [selectedProductId, setSelectedProductId] = useState('')
  const [selectedQty, setSelectedQty] = useState<number | null>(1)
  const [pickerError, setPickerError] = useState<string | null>(null)
  const [pickerResetKey, setPickerResetKey] = useState(0)

  const [cart, setCart] = useState<Array<CartEntry>>([])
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
        label: `${item.name} (${item.unit} · ${formatRupiah(item.sellPrice)} · stok: ${formatNumber(item.stock)})`,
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
          subtotal: product.sellPrice * entry.quantity,
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
  }, [cart, productMap])

  const grandTotal = useMemo(
    () => enrichedCart.reduce((sum, item) => sum + item.subtotal, 0),
    [enrichedCart],
  )

  const showStockWarningModal = (
    productName: string,
    availableStock: number,
    unit: string,
    requestedQuantity?: number,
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
              {formatNumber(availableStock)} {unit}
            </strong>
            {requestedQuantity !== undefined && (
              <>
                {' '}
                (diminta:{' '}
                <strong className="text-base-content tabular-nums">
                  {formatNumber(requestedQuantity)} {unit}
                </strong>
                )
              </>
            )}
            .
          </p>
          <p className="text-xs text-base-content/65">
            Sesuaikan jumlah pembelian agar tidak melebihi stok tersedia.
          </p>
        </div>
      ),
      hideCancel: true,
      confirmLabel: 'Tutup',
    })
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
      !Number.isInteger(selectedQty) ||
      selectedQty <= 0
    ) {
      setPickerError('Jumlah harus bilangan bulat lebih dari 0.')
      return
    }

    const existing = cart.find((item) => item.productId === selectedProductId)
    const nextTotalQty = (existing?.quantity ?? 0) + selectedQty

    if (selectedProduct.stock <= 0 || nextTotalQty > selectedProduct.stock) {
      showStockWarningModal(
        selectedProduct.name,
        selectedProduct.stock,
        selectedProduct.unit,
        nextTotalQty,
      )
      return
    }

    setCart((prev) => {
      const found = prev.find((item) => item.productId === selectedProductId)
      if (found) {
        return prev.map((item) =>
          item.productId === selectedProductId
            ? { ...item, quantity: item.quantity + selectedQty }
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

    const nextQty = entry.quantity + delta
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.productId !== productId))
      return
    }

    if (nextQty > product.stock) {
      showStockWarningModal(
        product.name,
        product.stock,
        product.unit,
        nextQty,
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

  const handleSaveSale = async () => {
    if (isSubmittingRef.current || createSaleMutation.isPending) {
      return
    }

    setCheckoutError(null)
    setCustomerError(null)

    if (enrichedCart.length === 0) {
      setCheckoutError('Tambahkan minimal 1 barang ke keranjang.')
      return
    }

    // Periksa stok terbaru semua barang di keranjang sebelum kirim ke server
    for (const item of enrichedCart) {
      if (item.product.stock <= 0 || item.quantity > item.product.stock) {
        showStockWarningModal(
          item.product.name,
          item.product.stock,
          item.product.unit,
          item.quantity,
        )
        return
      }
    }

    if (paymentStatus === 'utang' && !customerId) {
      setCustomerError('Nama pembeli wajib dipilih untuk transaksi utang.')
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
        customerId: paymentStatus === 'utang' ? customerId : '',
      })

      const statusText =
        res.data.paymentStatus === 'utang'
          ? `Utang (${res.data.customerName ?? 'Pembeli'})`
          : 'Lunas'

      toast.success(
        'Transaksi berhasil disimpan',
        `Total ${formatRupiah(res.data.total)} · ${statusText}. Stok barang sudah berkurang otomatis.`,
      )

      setCart([])
      setPaymentStatus('lunas')
      setCustomerId('')
      setSelectedProductId('')
      setSelectedQty(1)
      setPickerResetKey((prev) => prev + 1)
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
            first.unit,
            first.requestedQuantity,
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
            <h2 className="text-sm font-semibold text-base-content">
              Gagal memuat daftar barang
            </h2>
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

  return (
    <div
      ref={sectionRef}
      tabIndex={-1}
      className="grid grid-cols-1 gap-6 lg:grid-cols-12 outline-none"
    >
      {/* Kiri: Pilih Barang & Keranjang */}
      <div className="lg:col-span-7 space-y-5">
        <div className="rounded-box border border-base-300 bg-base-100 p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-base-content">
              1. Tambah Barang ke Keranjang
            </h2>
            <p className="text-xs text-base-content/70 mt-0.5">
              Pilih barang dan jumlah yang dibeli. Penjualan melebihi stok akan
              ditolak otomatis.
            </p>
          </div>

          {products.length === 0 ? (
            <div
              role="status"
              className="alert alert-warning alert-soft flex items-start gap-2.5 text-sm"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Belum ada barang di daftar. Tambahkan barang terlebih dahulu di
                menu <strong>Data Barang</strong> lalu catat stoknya di{' '}
                <strong>Barang Masuk</strong>.
              </span>
            </div>
          ) : (
            <div className="space-y-3">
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
                      },
                    }}
                    label="Barang"
                    placeholder="Pilih barang..."
                    options={productSelectOptions}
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
                    min={1}
                    step={1}
                    unit={selectedProduct?.unit}
                    required
                    disabled={createSaleMutation.isPending}
                  />
                </div>
              </div>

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
        </div>

        {/* Daftar Keranjang */}
        <div className="rounded-box border border-base-300 bg-base-100 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-base-content">
              2. Keranjang Belanja
            </h2>
            {enrichedCart.length > 0 && (
              <span className="text-xs font-medium text-base-content/65 tabular-nums">
                {enrichedCart.length} jenis barang
              </span>
            )}
          </div>

          {enrichedCart.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart className="size-6" aria-hidden="true" />}
              title="Keranjang masih kosong"
              description="Pilih barang dan jumlah di atas, lalu tekan Tambah ke Keranjang."
              className="py-8"
            />
          ) : (
            <ul className="divide-y divide-base-300">
              {enrichedCart.map((item) => (
                <li
                  key={item.productId}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-base-content truncate">
                      {item.product.name}
                    </p>
                    <p className="text-xs text-base-content/65 tabular-nums">
                      {formatRupiah(item.product.sellPrice)} / {item.product.unit}{' '}
                      · Stok tersedia: {formatNumber(item.product.stock)}{' '}
                      {item.product.unit}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div
                      className="join"
                      role="group"
                      aria-label={`Ubah jumlah ${item.product.name}`}
                    >
                      <button
                        type="button"
                        onClick={() => handleStepCartItem(item.productId, -1)}
                        disabled={createSaleMutation.isPending}
                        className="btn join-item btn-sm min-h-10 btn-ghost border border-base-300"
                        aria-label={`Kurangi ${item.product.name}`}
                      >
                        <Minus className="size-4" aria-hidden="true" />
                      </button>
                      <span className="join-item flex min-h-10 min-w-12 items-center justify-center border-y border-base-300 bg-base-200/50 px-2.5 text-sm font-semibold tabular-nums text-base-content">
                        {formatNumber(item.quantity)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStepCartItem(item.productId, 1)}
                        disabled={createSaleMutation.isPending}
                        className="btn join-item btn-sm min-h-10 btn-ghost border border-base-300"
                        aria-label={`Tambah ${item.product.name}`}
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
                      aria-label={`Hapus ${item.product.name} dari keranjang`}
                      className="min-h-10 px-2.5 text-error hover:bg-error/10"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Kanan: Pembayaran & Ringkasan Total */}
      <div className="lg:col-span-5">
        <div className="rounded-box border border-base-300 bg-base-100 p-5 space-y-5 lg:sticky lg:top-20">
          <h2 className="text-base font-bold text-base-content">
            3. Pembayaran
          </h2>

          <div className="rounded-box bg-base-200 p-4 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-base-content/75">
              Total Harga
            </span>
            <span className="text-2xl font-bold tracking-tight tabular-nums text-base-content">
              {formatRupiah(grandTotal)}
            </span>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-base-content">Cara Bayar</p>
            <div
              className="grid grid-cols-2 gap-2.5"
              role="group"
              aria-label="Pilih cara bayar"
            >
              <button
                type="button"
                onClick={() => {
                  setPaymentStatus('lunas')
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
                  setPaymentStatus('utang')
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

          {paymentStatus === 'utang' && (
            <div className="space-y-3 rounded-box border border-warning/35 bg-warning/5 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-base-content">
                  Data Pembeli (Wajib untuk Utang)
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCustomerModalOpen(true)}
                  disabled={createSaleMutation.isPending}
                  leftIcon={<UserPlus className="size-3.5" aria-hidden="true" />}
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

          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => void handleSaveSale()}
            loading={createSaleMutation.isPending}
            disabled={enrichedCart.length === 0 || createSaleMutation.isPending}
            leftIcon={<CheckCircle2 className="size-5" aria-hidden="true" />}
          >
            {paymentStatus === 'utang'
              ? 'Simpan sebagai Utang'
              : 'Simpan Transaksi Lunas'}
          </Button>
        </div>
      </div>

      <CustomerFormModal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        onSuccess={handleCustomerCreated}
      />
    </div>
  )
}
