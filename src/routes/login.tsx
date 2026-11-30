import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { AlertCircle, LogIn, Store } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { ThemeToggle } from '@/components/atoms/ThemeToggle'
import { PasswordField, TextField } from '@/components/molecules/FormFields'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import { useLoginMutation } from '@/queries/auth'
import { useAppConfigQuery } from '@/queries/settings'
import { loginSchema } from '@/validators/auth'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

function LoginPage() {
  const rootContext = Route.useRouteContext()
  const router = useRouter()
  const navigate = useNavigate()
  const loginMutation = useLoginMutation()
  const appConfigQuery = useAppConfigQuery()

  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<
    Record<string, string>
  >({})

  const appName = appConfigQuery.data?.appName || rootContext.appName
  const databaseConfigured =
    appConfigQuery.data?.databaseConfigured ?? rootContext.databaseConfigured

  const form = useForm({
    defaultValues: {
      username: '',
      password: '',
    },
    validators: {
      onSubmit: loginSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      setServerFieldErrors({})
      try {
        await loginMutation.mutateAsync({
          username: value.username.trim(),
          password: value.password,
        })
        await router.invalidate()
        if (router.state.location.pathname === '/login') {
          await navigate({ to: '/', replace: true })
        }
      } catch (error) {
        if (isApiError(error) && Object.keys(error.fieldErrors).length > 0) {
          setServerFieldErrors(error.fieldErrors)
        }
        setFormError(
          getErrorMessage(error, 'Gagal masuk. Periksa username dan password Anda.'),
        )
      }
    },
  })

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-base-200 px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle compact />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="flex size-12 items-center justify-center rounded-box bg-primary text-primary-content">
            <Store className="size-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-base-content">
            {appName}
          </h1>
          <p className="text-sm text-base-content/70">
            Masuk dengan akun kasir atau pemilik toko Anda
          </p>
        </div>

        <div className="rounded-box border border-base-300 bg-base-100 p-6 sm:p-7 space-y-5">
          {!databaseConfigured && (
            <div
              role="status"
              className="alert alert-warning alert-soft flex items-start gap-2.5 text-sm"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Database belum dihubungkan. Isi <code>DATABASE_URL</code> di file{' '}
                <code>.env</code> lalu jalankan migrasi dan seed akun admin.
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
            onSubmit={(event) => {
              event.preventDefault()
              event.stopPropagation()
              void form.handleSubmit()
            }}
            noValidate
            className="space-y-4"
          >
            <form.Field name="username">
              {(field) => (
                <TextField
                  field={field}
                  label="Username"
                  placeholder="Masukkan username"
                  autoComplete="username"
                  required
                  error={serverFieldErrors.username}
                  disabled={loginMutation.isPending}
                />
              )}
            </form.Field>

            <form.Field name="password">
              {(field) => (
                <PasswordField
                  field={field}
                  label="Password"
                  placeholder="Masukkan password"
                  autoComplete="current-password"
                  showStrength={false}
                  required
                  error={serverFieldErrors.password}
                  disabled={loginMutation.isPending}
                />
              )}
            </form.Field>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={loginMutation.isPending}
                leftIcon={<LogIn className="size-4" aria-hidden="true" />}
              >
                Masuk
              </Button>
            </div>
          </form>

          <p className="text-center text-xs text-base-content/60">
            Akun hanya dibuat oleh pemilik toko (admin).
          </p>
        </div>
      </div>
    </div>
  )
}
