import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import {
  Link,
  createFileRoute,
  useNavigate,
  useRouter,
} from '@tanstack/react-router'
import { AlertCircle, RefreshCw, Save, Users } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import { NumberField, TextField } from '@/components/molecules/FormFields'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import { ReturnBackBar } from '@/components/molecules/ReturnBackBar'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import type { FieldErrors } from '@/lib/api-client'
import { formatDateTime } from '@/lib/format'
import { requireAdminRole } from '@/lib/route-guards'
import { useToast } from '@/lib/toast'
import {
  useAdminSettingsQuery,
  useUpdateSettingsMutation,
} from '@/queries/settings'
import type { AdminSettingsData } from '@/queries/settings'
import {
  settingsRouteSearchSchema,
  updateSettingsSchema,
} from '@/validators/settings'

const SETTINGS_FORM_ID = 'pengaturan-form'

export const Route = createFileRoute('/pengaturan')({
  beforeLoad: ({ context }) => {
    const session = requireAdminRole(context)
    return { session }
  },
  validateSearch: settingsRouteSearchSchema,
  component: PengaturanPage,
})

interface SettingsFormProps {
  initialData: AdminSettingsData
  isSubmitting: boolean
  onSave: (payload: {
    appName: string
    maxCashiers: number
    lowStockThresholdPcs: number
    lowStockThresholdButir: number
    lowStockThresholdKg: number
  }) => Promise<void>
}

function SettingsForm({
  initialData,
  isSubmitting,
  onSave,
}: SettingsFormProps) {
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
      appName: initialData.appName,
      maxCashiers: initialData.maxCashiers as number | null,
      lowStockThresholdPcs: initialData.lowStockThresholdPcs as number | null,
      lowStockThresholdButir: initialData.lowStockThresholdButir as
        | number
        | null,
      lowStockThresholdKg: initialData.lowStockThresholdKg as number | null,
    },
    validators: {
      onSubmit: updateSettingsSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      setServerFieldErrors({})

      if (
        value.maxCashiers !== null &&
        value.maxCashiers < initialData.activeCashiers
      ) {
        const msg = `Batas tidak dapat kurang dari ${initialData.activeCashiers} karena saat ini ada ${initialData.activeCashiers} akun kasir aktif. Nonaktifkan akun kasir terlebih dahulu.`
        setServerFieldErrors({ maxCashiers: msg })
        setFormError(msg)
        return
      }

      try {
        await onSave({
          appName: value.appName.trim(),
          maxCashiers: value.maxCashiers as number,
          lowStockThresholdPcs: value.lowStockThresholdPcs as number,
          lowStockThresholdButir: value.lowStockThresholdButir as number,
          lowStockThresholdKg: value.lowStockThresholdKg as number,
        })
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
    <form
      id={SETTINGS_FORM_ID}
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        void form.handleSubmit()
      }}
      noValidate
      className="rounded-box border border-base-300 bg-base-100 p-5 sm:p-6 space-y-5 max-w-2xl"
    >
      {formError && (
        <div
          role="alert"
          className="alert alert-error alert-soft flex items-start gap-2.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <form.Field name="appName">
        {(field) => (
          <TextField
            field={{
              name: field.name,
              state: field.state,
              handleBlur: field.handleBlur,
              handleChange: (val) => {
                clearFieldError('appName')
                field.handleChange(val)
              },
            }}
            label="Nama Aplikasi"
            placeholder="Contoh: Kasiar atau Toko Berkah"
            hint="Nama ini langsung ditampilkan di navbar, sidebar, judul halaman, dan halaman login."
            required
            disabled={isSubmitting}
            maxLength={60}
            error={serverFieldErrors.appName}
          />
        )}
      </form.Field>

      <form.Field name="maxCashiers">
        {(field) => (
          <NumberField
            field={{
              name: field.name,
              state: field.state,
              handleBlur: field.handleBlur,
              handleChange: (val) => {
                clearFieldError('maxCashiers')
                field.handleChange(val)
              },
            }}
            label="Batas Jumlah Akun Kasir Aktif"
            placeholder="1"
            hint={`Saat ini ada ${initialData.activeCashiers} akun kasir aktif. Batas tidak bisa diturunkan di bawah jumlah kasir yang sedang aktif.`}
            required
            min={Math.max(1, initialData.activeCashiers)}
            step={1}
            unit="akun aktif"
            disabled={isSubmitting}
            error={serverFieldErrors.maxCashiers}
          />
        )}
      </form.Field>

      <div className="space-y-4 border-t border-base-300 pt-5">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-base-content">
            Batas Stok Hampir Habis (Umum)
          </h2>
          <p className="text-xs leading-relaxed text-base-content/70">
            Barang dengan stok di bawah atau sama dengan batas ini akan ditandai{' '}
            <strong>Hampir habis</strong> (dan <strong>Habis</strong> jika stok
            0). Berlaku untuk semua nama barang yang tidak punya batas khusus.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <form.Field name="lowStockThresholdPcs">
            {(field) => (
              <NumberField
                field={{
                  name: field.name,
                  state: field.state,
                  handleBlur: field.handleBlur,
                  handleChange: (val) => {
                    clearFieldError('lowStockThresholdPcs')
                    field.handleChange(val)
                  },
                }}
                label="Batas Satuan pcs"
                placeholder="15"
                hint="Bilangan bulat (0 atau lebih)."
                required
                min={0}
                step={1}
                unit="pcs"
                disabled={isSubmitting}
                error={serverFieldErrors.lowStockThresholdPcs}
              />
            )}
          </form.Field>

          <form.Field name="lowStockThresholdButir">
            {(field) => (
              <NumberField
                field={{
                  name: field.name,
                  state: field.state,
                  handleBlur: field.handleBlur,
                  handleChange: (val) => {
                    clearFieldError('lowStockThresholdButir')
                    field.handleChange(val)
                  },
                }}
                label="Batas Satuan butir"
                placeholder="30"
                hint="Bilangan bulat (0 atau lebih)."
                required
                min={0}
                step={1}
                unit="butir"
                disabled={isSubmitting}
                error={serverFieldErrors.lowStockThresholdButir}
              />
            )}
          </form.Field>

          <form.Field name="lowStockThresholdKg">
            {(field) => (
              <NumberField
                field={{
                  name: field.name,
                  state: field.state,
                  handleBlur: field.handleBlur,
                  handleChange: (val) => {
                    clearFieldError('lowStockThresholdKg')
                    field.handleChange(val)
                  },
                }}
                label="Batas Satuan kg"
                placeholder="50"
                hint="Boleh 1 angka desimal (mis. 2,5)."
                required
                min={0}
                step={0.1}
                unit="kg"
                disabled={isSubmitting}
                error={serverFieldErrors.lowStockThresholdKg}
              />
            )}
          </form.Field>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-base-300 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-base-content/60">
          {initialData.updatedAt ? (
            <span>
              Terakhir diperbarui: {formatDateTime(initialData.updatedAt)}
            </span>
          ) : (
            <span>Menggunakan pengaturan awal aplikasi.</span>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <Link
            to="/akun-kasir"
            search={{ kembali: '/pengaturan' }}
            className="btn btn-ghost btn-md min-h-11 gap-2"
          >
            <Users className="size-4 shrink-0" aria-hidden="true" />
            <span>Kelola Akun Kasir</span>
          </Link>
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            leftIcon={<Save className="size-4" aria-hidden="true" />}
          >
            Simpan Pengaturan
          </Button>
        </div>
      </div>
    </form>
  )
}

function PengaturanPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const router = useRouter()
  const toast = useToast()
  const settingsQuery = useAdminSettingsQuery()
  const updateMutation = useUpdateSettingsMutation()

  const handleSave = async (payload: {
    appName: string
    maxCashiers: number
    lowStockThresholdPcs: number
    lowStockThresholdButir: number
    lowStockThresholdKg: number
  }) => {
    await updateMutation.mutateAsync(payload)
    await router.invalidate()
    toast.success(
      'Pengaturan berhasil disimpan',
      `Nama aplikasi, batas kasir (${payload.maxCashiers} aktif), dan batas stok hampir habis berhasil diperbarui.`,
    )
    if (search.kembali) {
      await navigate({ to: search.kembali })
    }
  }

  return (
    <section className="space-y-6">
      <ReturnBackBar kembali={search.kembali} />
      <PageHeader
        title="Pengaturan"
        description="Ubah nama aplikasi, batas jumlah akun kasir aktif, dan batas umum peringatan stok hampir habis."
        action={
          <HeaderButton
            type="submit"
            form={SETTINGS_FORM_ID}
            icon={<Save className="size-4" aria-hidden="true" />}
            loading={updateMutation.isPending}
            disabled={settingsQuery.isPending || settingsQuery.isError}
          >
            Simpan
          </HeaderButton>
        }
      />

      {settingsQuery.isPending ? (
        <Skeleton variant="form" rows={4} className="max-w-2xl" />
      ) : settingsQuery.isError ? (
        <div
          role="alert"
          className="rounded-box border border-error/30 bg-base-100 p-6 max-w-2xl space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 size-5 shrink-0 text-error"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-base-content">
                Gagal memuat pengaturan
              </h2>
              <p className="text-sm text-base-content/75">
                {getErrorMessage(
                  settingsQuery.error,
                  'Terjadi kendala saat mengambil data pengaturan dari server.',
                )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void settingsQuery.refetch()}
            leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
          >
            Coba Lagi
          </Button>
        </div>
      ) : (
        <SettingsForm
          key={`${settingsQuery.data.appName}-${settingsQuery.data.maxCashiers}-${settingsQuery.data.lowStockThresholdPcs}-${settingsQuery.data.lowStockThresholdButir}-${settingsQuery.data.lowStockThresholdKg}-${settingsQuery.data.updatedAt ?? 'init'}`}
          initialData={settingsQuery.data}
          isSubmitting={updateMutation.isPending}
          onSave={handleSave}
        />
      )}
    </section>
  )
}
