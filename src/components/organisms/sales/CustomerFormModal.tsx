import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { EntityFormShell } from '@/components/molecules/EntityFormShell'
import { PhoneField, TextField } from '@/components/molecules/FormFields'
import { Modal } from '@/components/organisms/Modal'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import type { FieldErrors } from '@/lib/api-client'
import { useCreateCustomerMutation } from '@/queries/customers'
import type { CustomerOption } from '@/queries/customers'
import { createCustomerSchema } from '@/validators/customers'
import type { CreateCustomerInput } from '@/validators/customers'

export interface CustomerFormModalProps {
  open: boolean
  onClose: () => void
  onSuccess: (message: string, customer: CustomerOption) => void
}

function CustomerFormContent({
  onClose,
  onSuccess,
}: Omit<CustomerFormModalProps, 'open'>) {
  const createMutation = useCreateCustomerMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({})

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
      name: '',
      phone: '',
    } satisfies CreateCustomerInput,
    validators: {
      onSubmit: createCustomerSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      setServerFieldErrors({})

      try {
        const res = await createMutation.mutateAsync({
          name: value.name.trim(),
          phone: value.phone.trim(),
        })
        onSuccess(`Pembeli "${res.data.name}" berhasil ditambahkan.`, res.data)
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
      mode="create"
      onSubmit={() => form.handleSubmit()}
      onCancel={onClose}
      isSubmitting={createMutation.isPending}
      submitLabel="Simpan Pembeli"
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
            label="Nama Pembeli"
            placeholder="Contoh: Ibu Rina atau Pak Budi"
            required
            disabled={createMutation.isPending}
            maxLength={100}
            error={serverFieldErrors.name}
          />
        )}
      </form.Field>

      <form.Field name="phone">
        {(field) => (
          <PhoneField
            field={{
              name: field.name,
              state: field.state,
              handleBlur: field.handleBlur,
              handleChange: (val) => {
                clearFieldError('phone')
                field.handleChange(val)
              },
            }}
            label="Nomor Telepon"
            placeholder="Contoh: 081234567890"
            hint="Opsional. Boleh dikosongkan jika tidak ada."
            optional
            disabled={createMutation.isPending}
            error={serverFieldErrors.phone}
          />
        )}
      </form.Field>
    </EntityFormShell>
  )
}

export function CustomerFormModal({
  open,
  onClose,
  onSuccess,
}: CustomerFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tambah Pembeli Baru"
      description="Catat nama pembeli untuk transaksi utang. Nomor telepon bersifat opsional."
      size="sm"
    >
      {open && <CustomerFormContent onClose={onClose} onSuccess={onSuccess} />}
    </Modal>
  )
}
