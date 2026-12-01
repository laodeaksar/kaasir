import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Phone,
  ReceiptText,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import { EmptyState } from '@/components/molecules/EmptyState'
import { Modal } from '@/components/organisms/Modal'
import { StatusBadgeCell } from '@/components/organisms/data-table'
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { formatDateTime, formatRupiah } from '@/lib/format'
import { formatQuantity } from '@/lib/products'
import { useCustomerDebtDetailQuery } from '@/queries/debts'
import type { CreateDebtPaymentResponse } from '@/queries/debts'
import { DebtPaymentForm } from './DebtPaymentForm'

export interface CustomerDebtDetailModalProps {
  customerId: string
  onClose: () => void
  onPaymentSuccess: (result: CreateDebtPaymentResponse['data']) => void
}

export function CustomerDebtDetailModal({
  customerId,
  onClose,
  onPaymentSuccess,
}: CustomerDebtDetailModalProps) {
  const open = customerId.length > 0
  const detailQuery = useCustomerDebtDetailQuery(customerId)
  const detail = detailQuery.data

  const title = detail
    ? `Rincian Utang — ${detail.customer.name}`
    : 'Rincian Utang Pembeli'

  const description = detail?.customer.phone
    ? `Nomor telepon: ${detail.customer.phone}`
    : 'Lihat daftar barang yang diutang, riwayat pembayaran, dan catat pelunasan.'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="lg"
    >
      {detailQuery.isPending ? (
        <div className="space-y-4">
          <Skeleton variant="form" rows={3} />
          <Skeleton variant="cards" rows={3} />
        </div>
      ) : detailQuery.isError ? (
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
                Gagal memuat rincian utang pembeli
              </h3>
              <p className="text-xs text-base-content/75">
                {getErrorMessage(
                  detailQuery.error,
                  'Periksa koneksi Anda lalu coba muat ulang.',
                )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void detailQuery.refetch()}
            leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
          >
            Coba Lagi
          </Button>
        </div>
      ) : detail ? (
        <div className="space-y-6">
          {/* Ringkasan Pembeli & Angka Sisa Utang */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadgeCell status={detail.status} />
                {detail.customer.phone && (
                  <span className="inline-flex items-center gap-1 text-xs text-base-content/70 tabular-nums">
                    <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                    {detail.customer.phone}
                  </span>
                )}
              </div>
              <span className="text-xs text-base-content/60">
                {detail.sales.length} transaksi utang · {detail.payments.length}{' '}
                pembayaran
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-box border border-base-300 bg-base-200/50 p-3.5">
                <p className="text-xs text-base-content/65">Total Utang</p>
                <p className="mt-1 text-base font-bold tabular-nums text-base-content">
                  {formatRupiah(detail.totalDebt)}
                </p>
              </div>
              <div className="rounded-box border border-base-300 bg-base-200/50 p-3.5">
                <p className="text-xs text-base-content/65">Sudah Dibayar</p>
                <p className="mt-1 text-base font-bold tabular-nums text-base-content">
                  {formatRupiah(detail.totalPaid)}
                </p>
              </div>
              <div
                className={cn(
                  'rounded-box border p-3.5',
                  detail.remainingDebt > 0
                    ? 'border-warning/40 bg-warning/10'
                    : 'border-success/40 bg-success/10',
                )}
              >
                <p className="text-xs text-base-content/75">Sisa Utang</p>
                <p
                  className={cn(
                    'mt-1 text-base font-bold tabular-nums',
                    detail.remainingDebt > 0 ? 'text-error' : 'text-success',
                  )}
                >
                  {formatRupiah(detail.remainingDebt)}
                </p>
              </div>
            </div>
          </div>

          {/* Catat Pembayaran atau Banner Lunas */}
          {detail.remainingDebt > 0 ? (
            <div className="rounded-box border border-base-300 bg-base-200/35 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Banknote
                  className="size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-base-content">
                  Catat Pembayaran Utang
                </h3>
              </div>
              <DebtPaymentForm
                key={`${detail.customer.id}-${detail.remainingDebt}`}
                customerId={detail.customer.id}
                customerName={detail.customer.name}
                remainingDebt={detail.remainingDebt}
                onSuccess={onPaymentSuccess}
              />
            </div>
          ) : (
            <div
              role="status"
              className="alert alert-success alert-soft flex items-start gap-2.5 text-sm"
            >
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                Seluruh utang atas nama{' '}
                <strong>{detail.customer.name}</strong> sudah{' '}
                <strong>Lunas</strong> (sisa Rp0).
              </span>
            </div>
          )}

          {/* Daftar Transaksi Utang (Tanggal & Barang) */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <ShoppingBag
                className="size-4 shrink-0 text-base-content/70"
                aria-hidden="true"
              />
              <h3 className="text-sm font-bold text-base-content">
                Daftar Barang yang Diutang
              </h3>
            </div>

            {detail.sales.length === 0 ? (
              <EmptyState
                icon={<ShoppingBag className="size-5" aria-hidden="true" />}
                title="Belum ada transaksi utang"
                description="Pembeli ini belum memiliki catatan transaksi utang."
                className="py-6"
              />
            ) : (
              <ul className="space-y-3">
                {detail.sales.map((sale) => (
                  <li
                    key={sale.id}
                    className="rounded-box border border-base-300 bg-base-100 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-base-300/70 pb-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-semibold text-base-content tabular-nums">
                            {formatDateTime(sale.saleDate)}
                          </p>
                          <StatusBadgeCell status={sale.paymentStatus} />
                        </div>
                        <p className="text-xs text-base-content/60">
                          Kasir: {sale.createdByName}
                          {sale.paymentStatus === 'cicil' &&
                            sale.paidAmount > 0 && (
                              <span className="tabular-nums">
                                {' '}
                                · Dibayar awal: {formatRupiah(sale.paidAmount)}
                              </span>
                            )}
                        </p>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-base-content">
                        {formatRupiah(sale.total)}
                      </span>
                    </div>

                    <ul className="space-y-1.5 text-xs">
                      {sale.items.map((item, idx) => (
                        <li
                          key={`${sale.id}-${item.productLabel}-${idx}`}
                          className="flex items-start justify-between gap-3"
                        >
                          <span className="text-base-content/85">
                            <span className="font-medium text-base-content">
                              {item.productLabel}
                            </span>{' '}
                            <span className="text-base-content/65 tabular-nums">
                              ({formatQuantity(item.quantity)}{' '}
                              {item.productType}
                              {item.contentSize > 1
                                ? ` = ${formatQuantity(item.baseQuantity)} ${item.baseUnit}`
                                : ''}{' '}
                              × {formatRupiah(item.unitPrice)})
                            </span>
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-base-content">
                            {formatRupiah(item.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Riwayat Pembayaran */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <ReceiptText
                className="size-4 shrink-0 text-base-content/70"
                aria-hidden="true"
              />
              <h3 className="text-sm font-bold text-base-content">
                Riwayat Pembayaran
              </h3>
            </div>

            {detail.payments.length === 0 ? (
              <EmptyState
                icon={<ReceiptText className="size-5" aria-hidden="true" />}
                title="Belum ada pembayaran"
                description="Pembayaran cicilan atau pelunasan yang dicatat akan muncul di sini."
                className="py-6"
              />
            ) : (
              <ul className="divide-y divide-base-300 rounded-box border border-base-300 bg-base-100">
                {detail.payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-3"
                  >
                    <div>
                      <p className="text-xs font-semibold text-base-content tabular-nums">
                        {formatDateTime(payment.paymentDate)}
                      </p>
                      <p className="text-xs text-base-content/60">
                        Dicatat oleh: {payment.createdByName}
                        {payment.isInitialPayment && (
                          <span className="ml-1.5 font-medium text-info">
                            · Pembayaran awal saat transaksi
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-success">
                      +{formatRupiah(payment.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
