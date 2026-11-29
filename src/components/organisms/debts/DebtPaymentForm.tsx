import { useMemo, useRef, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { RupiahField } from '@/components/molecules/FormFields'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import type { FieldErrors } from '@/lib/api-client'
import { formatRupiah } from '@/lib/format'
import { useCreateDebtPaymentMutation } from '@/queries/debts'
import type { CreateDebtPaymentResponse } from '@/queries/debts'
import { createDebtPaymentFormSchema } from '@/validators/debts'
import type { CreateDebtPaymentInput } from '@/validators/debts'

export interface DebtPaymentFormProps {
  customerId: string
  customerName: string
  remainingDebt: number
  onSuccess: (result: CreateDebtPaymentResponse['data']) => void
  onCancel?: () => void
}

export function DebtPaymentForm({
  customerId,
  customerName,
  remainingDebt,
  onSuccess,
  onCancel,
}: DebtPaymentFormProps) {
  const createPaymentMutation = useCreateDebtPaymentMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({})
  const [formResetKey, setFormResetKey] = useState(0)
  const isSubmittingRef = useRef(false)

  const validationSchema = useMemo(
    () => createDebtPaymentFormSchema(remainingDebt),
    [remainingDebt],
  )

  const form = useForm({
    defaultValues: {
      amount: null as number | null,
    } as CreateDebtPaymentInput,
    validators: {
      onSubmit: validationSchema,
    },
    onSubmit: async ({ value, formApi }) => {
      if (isSubmittingRef.current || createPaymentMutation.isPending) {
        return
      }

      setFormError(null)
      setServerFieldErrors({})

      if (value.amount === null) {
        return
      }

      isSubmittingRef.current = true
      try {
        const res = await createPaymentMutation.mutateAsync({
          customerId,
          amount: value.amount,
        })

        formApi.reset({ amount: null })
        setFormResetKey((prev) => prev + 1)
        onSuccess(res.data)
      } catch (error) {
        if (isApiError(error)) {
          setServerFieldErrors(error.fieldErrors)
          setFormError(error.message)
          return
        }
        setFormError(
          getErrorMessage(error, 'Gagal menyimpan pembayaran utang.'),
        )
      } finally {
        isSubmittingRef.current = false
      }
    },
  })

  const handleFillFullAmount = () => {
    setFormError(null)
    setServerFieldErrors({})
    form.setFieldValue('amount', remainingDebt)
  }

  return (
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
      {formError && (
        <div
          role="alert"
          className="alert alert-error alert-soft flex items-start gap-2 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <div className="space-y-2">
        <form.Field name="amount">
          {(field) => (
            <RupiahField
              field={{
                name: field.name,
                state: field.state,
                handleBlur: field.handleBlur,
                handleChange: (val) => {
                  setFormError(null)
                  if (serverFieldErrors.amount) {
                    setServerFieldErrors({})
                  }
                  field.handleChange(val)
                },
              }}
              label="Jumlah Pembayaran"
              placeholder="Masukkan nominal bayar..."
              hint={`Boleh dicicil. Maksimal ${formatRupiah(remainingDebt)} (sisa utang ${customerName}).`}
              required
              disabled={createPaymentMutation.isPending}
              error={serverFieldErrors.amount}
            />
          )}
        </form.Field>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleFillFullAmount}
            disabled={createPaymentMutation.isPending}
            className="btn btn-outline btn-xs min-h-9 font-medium"
          >
            Lunasi Semua ({formatRupiah(remainingDebt)})
          </button>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            disabled={createPaymentMutation.isPending}
          >
            Batal
          </Button>
        )}
        <Button
          type="submit"
          variant="primary"
          loading={createPaymentMutation.isPending}
          disabled={createPaymentMutation.isPending}
          leftIcon={<CheckCircle2 className="size-4" aria-hidden="true" />}
        >
          Simpan Pembayaran
        </Button>
      </div>
    </form>
  )
}
