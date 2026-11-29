import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { TriangleAlert } from 'lucide-react'
import type * as v from 'valibot'
import { EntityFormShell } from '@/components/molecules/EntityFormShell'
import { PasswordField, TextField } from '@/components/molecules/FormFields'
import { Modal } from '@/components/organisms/Modal'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import type { FieldErrors } from '@/lib/api-client'
import {
  useCreateCashierMutation,
  useUpdateCashierMutation,
} from '@/queries/users'
import type { CashierItem } from '@/queries/users'
import { createCashierSchema, updateCashierSchema } from '@/validators/users'

export interface UserFormModalProps {
  open: boolean
  onClose: () => void
  editingUser: CashierItem | null
  activeCashiers: number
  maxCashiers: number
  onSuccess: (message: string) => void
}

interface UserFormContentProps {
  editingUser: CashierItem | null
  activeCashiers: number
  maxCashiers: number
  onClose: () => void
  onSuccess: (message: string) => void
}

function UserFormContent({
  editingUser,
  activeCashiers,
  maxCashiers,
  onClose,
  onSuccess,
}: UserFormContentProps) {
  const isEdit = editingUser !== null
  const createMutation = useCreateCashierMutation()
  const updateMutation = useUpdateCashierMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({})

  const isSubmitting = createMutation.isPending || updateMutation.isPending
  const limitReached = !isEdit && activeCashiers >= maxCashiers

  const clearFieldError = (fieldName: string) => {
    if (serverFieldErrors[fieldName]) {
      setServerFieldErrors((prev) => {
        const next = { ...prev }
        delete next[fieldName]
        return next
      })
    }
  }

  const activeSchema: v.GenericSchema<{
    username: string
    name: string
    password: string
  }> = isEdit ? updateCashierSchema : createCashierSchema

  const form = useForm({
    defaultValues: {
      username: editingUser?.displayUsername ?? '',
      name:
        editingUser && editingUser.name !== editingUser.displayUsername
          ? editingUser.name
          : (editingUser?.name ?? ''),
      password: '',
    },
    validators: {
      onSubmit: activeSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      setServerFieldErrors({})

      try {
        if (isEdit) {
          const res = await updateMutation.mutateAsync({
            id: editingUser.id,
            payload: {
              username: value.username.trim(),
              name: value.name.trim(),
              password: value.password,
            },
          })
          const passwordNote =
            value.password.length > 0
              ? ' Password baru sudah aktif dan sesi lama kasir dicabut.'
              : ''
          onSuccess(
            `Akun kasir @${res.data.displayUsername} berhasil diperbarui.${passwordNote}`,
          )
          onClose()
          return
        }

        const res = await createMutation.mutateAsync({
          username: value.username.trim(),
          name: value.name.trim(),
          password: value.password,
        })
        onSuccess(
          `Akun kasir @${res.data.displayUsername} berhasil ditambahkan.`,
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
      submitLabel={isEdit ? 'Simpan Perubahan' : 'Tambah Kasir'}
      formError={formError}
    >
      {limitReached && (
        <div
          role="status"
          className="alert alert-warning alert-soft flex items-start gap-2.5 text-sm"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Batas jumlah kasir aktif ({activeCashiers} dari {maxCashiers}) sudah
            tercapai. Naikkan batas di Pengaturan atau nonaktifkan akun kasir lain
            terlebih dahulu.
          </span>
        </div>
      )}

      <form.Field name="username">
        {(field) => (
          <TextField
            field={{
              name: field.name,
              state: field.state,
              handleBlur: field.handleBlur,
              handleChange: (val) => {
                clearFieldError('username')
                field.handleChange(val)
              },
            }}
            label="Username"
            placeholder="Contoh: kasir_siti"
            hint="Minimal 3 karakter. Hanya huruf, angka, titik, strip, atau garis bawah."
            required
            disabled={isSubmitting}
            autoComplete="off"
            maxLength={30}
            error={serverFieldErrors.username}
          />
        )}
      </form.Field>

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
            label="Nama Tampilan"
            placeholder="Contoh: Siti Aminah"
            hint="Opsional. Jika dikosongkan, akan memakai username."
            optional
            disabled={isSubmitting}
            autoComplete="off"
            maxLength={80}
            error={serverFieldErrors.name}
          />
        )}
      </form.Field>

      <form.Subscribe selector={(state) => state.values.username}>
        {(currentUsername) => (
          <form.Field name="password">
            {(field) => (
              <PasswordField
                field={{
                  name: field.name,
                  state: field.state,
                  handleBlur: field.handleBlur,
                  handleChange: (val) => {
                    clearFieldError('password')
                    field.handleChange(val)
                  },
                }}
                label={isEdit ? 'Password Baru' : 'Password'}
                placeholder={
                  isEdit
                    ? 'Kosongkan jika tidak mengubah password'
                    : 'Minimal 8 karakter'
                }
                hint={
                  isEdit
                    ? 'Isi hanya jika ingin mengganti password kasir. Sesi login kasir akan langsung dicabut.'
                    : 'Password Lemah tidak dapat disimpan.'
                }
                required={!isEdit}
                optional={isEdit}
                showStrength
                username={currentUsername}
                disabled={isSubmitting}
                autoComplete="new-password"
                error={serverFieldErrors.password}
              />
            )}
          </form.Field>
        )}
      </form.Subscribe>
    </EntityFormShell>
  )
}

export function UserFormModal({
  open,
  onClose,
  editingUser,
  activeCashiers,
  maxCashiers,
  onSuccess,
}: UserFormModalProps) {
  const isEdit = editingUser !== null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Ubah Akun Kasir' : 'Tambah Akun Kasir'}
      description={
        isEdit
          ? `Perbarui data akun @${editingUser.displayUsername}.`
          : 'Buat akun baru agar kasir bisa masuk dan mencatat transaksi.'
      }
      size="md"
    >
      {open && (
        <UserFormContent
          key={editingUser?.id ?? 'create'}
          editingUser={editingUser}
          activeCashiers={activeCashiers}
          maxCashiers={maxCashiers}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      )}
    </Modal>
  )
}
