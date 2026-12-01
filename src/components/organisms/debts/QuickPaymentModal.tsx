import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertCircle, CheckCircle2, RefreshCw, ShoppingCart } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import { EmptyState } from '@/components/molecules/EmptyState'
import { SelectField } from '@/components/molecules/FormFields'
import type { SelectOption } from '@/components/molecules/FormFields'
import { Modal } from '@/components/organisms/Modal'
import { getErrorMessage } from '@/lib/api-client'
import { formatRupiah } from '@/lib/format'
import { useUnpaidCustomersQuery } from '@/queries/debts'
import type {
  CreateDebtPaymentResponse,
  UnpaidCustomerOption,
} from '@/queries/debts'
import { DebtPaymentForm } from './DebtPaymentForm'

const EMPTY_OPTIONS: ReadonlyArray<UnpaidCustomerOption> = []

export interface QuickPaymentModalProps {
  open: boolean
  onClose: () => void
  onPaymentSuccess: (result: CreateDebtPaymentResponse['data']) => void
}

function QuickPaymentContent({
  onClose,
  onPaymentSuccess,
}: Omit<QuickPaymentModalProps, 'open'>) {
  const unpaidQuery = useUnpaidCustomersQuery(true)
  const [selectedCustomerId, setSelectedCustomerId] = useState('')

  const options = unpaidQuery.data ?? EMPTY_OPTIONS

  const selectOptions: ReadonlyArray<SelectOption> = useMemo(
    () =>
      options.map((item) => ({
        value: item.customerId,
        label: `${item.customerName} — Sisa ${formatRupiah(item.remainingDebt)}`,
      })),
    [options],
  )

  const selectedCustomer = useMemo(
    () => options.find((item) => item.customerId === selectedCustomerId),
    [options, selectedCustomerId],
  )

  if (unpaidQuery.isPending) {
    return <Skeleton variant="form" rows={2} />
  }

  if (unpaidQuery.isError) {
    return (
      <div
        role="alert"
        className="rounded-box border border-error/30 bg-base-100 p-4 space-y-3"
      >
        <div className="flex items-start gap-2 text-sm text-error">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {getErrorMessage(
              unpaidQuery.error,
              'Gagal memuat daftar pembeli yang berutang.',
            )}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void unpaidQuery.refetch()}
          leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
        >
          Coba Lagi
        </Button>
      </div>
    )
  }

  if (options.length === 0) {
    return (
      <EmptyState
        icon={<CheckCircle2 className="size-6" aria-hidden="true" />}
        title="Tidak ada utang yang belum lunas"
        description="Semua catatan utang pembeli saat ini sudah lunas."
        action={
          <Link
            to="/kasir"
            search={{ aksi: 'tambah', kembali: '/utang' }}
            onClick={onClose}
          >
            <Button
              type="button"
              variant="primary"
              leftIcon={<ShoppingCart className="size-4" aria-hidden="true" />}
            >
              Buka Kasir
            </Button>
          </Link>
        }
        className="py-6"
      />
    )
  }

  return (
    <div className="space-y-4">
      <SelectField
        field={{
          name: 'customerId',
          state: {
            value: selectedCustomerId,
            meta: { errors: [] },
          },
          handleBlur: () => undefined,
          handleChange: (val) => setSelectedCustomerId(val),
        }}
        label="Pilih Pembeli"
        placeholder="Pilih pembeli yang membayar utang..."
        options={selectOptions}
        required
      />

      {selectedCustomer && (
        <div className="space-y-4">
          <div className="rounded-box border border-warning/35 bg-warning/10 p-3.5 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-base-content/80">
              Sisa utang {selectedCustomer.customerName}
            </span>
            <span className="text-base font-bold tabular-nums text-error">
              {formatRupiah(selectedCustomer.remainingDebt)}
            </span>
          </div>

          <DebtPaymentForm
            key={`${selectedCustomer.customerId}-${selectedCustomer.remainingDebt}`}
            customerId={selectedCustomer.customerId}
            customerName={selectedCustomer.customerName}
            remainingDebt={selectedCustomer.remainingDebt}
            onSuccess={(result) => {
              onPaymentSuccess(result)
              onClose()
            }}
            onCancel={onClose}
          />
        </div>
      )}
    </div>
  )
}

export function QuickPaymentModal({
  open,
  onClose,
  onPaymentSuccess,
}: QuickPaymentModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Catat Pembayaran Utang"
      description="Pilih pembeli yang membayar utang lalu masukkan nominal pembayarannya."
      size="sm"
    >
      {open && (
        <QuickPaymentContent
          onClose={onClose}
          onPaymentSuccess={onPaymentSuccess}
        />
      )}
    </Modal>
  )
}
