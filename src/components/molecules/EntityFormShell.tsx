import type { FormEvent, ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/atoms/Button'

export type FormMode = 'create' | 'edit'

export interface EntityFormShellProps {
  mode: FormMode
  onSubmit: () => void | Promise<void>
  onCancel?: () => void
  isSubmitting?: boolean
  submitLabel?: string
  cancelLabel?: string
  formError?: string | null
  children: ReactNode
}

export function EntityFormShell({
  mode,
  onSubmit,
  onCancel,
  isSubmitting = false,
  submitLabel,
  cancelLabel = 'Batal',
  formError,
  children,
}: EntityFormShellProps) {
  const resolvedSubmitLabel =
    submitLabel ?? (mode === 'edit' ? 'Simpan Perubahan' : 'Simpan')

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    event.stopPropagation()
    void onSubmit()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && (
        <div
          role="alert"
          className="alert alert-error alert-soft flex items-start gap-2.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <div className="space-y-4">{children}</div>

      <div className="flex flex-col-reverse gap-2 pt-3 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            {cancelLabel}
          </Button>
        )}
        <Button type="submit" variant="primary" loading={isSubmitting}>
          {resolvedSubmitLabel}
        </Button>
      </div>
    </form>
  )
}
