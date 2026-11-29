import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CircleHelp, Info, Trash2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import type { ButtonVariant } from '@/components/atoms/Button'
import { cn } from '@/lib/cn'
import { ConfirmContext } from '@/lib/confirm'
import type { ConfirmOptions, ConfirmVariant } from '@/lib/confirm'
import { Modal } from './Modal'

interface ActiveConfirmRequest {
  options: ConfirmOptions
  resolve: (confirmed: boolean) => void
  reject: (reason?: unknown) => void
}

const variantConfig: Record<
  ConfirmVariant,
  {
    icon: typeof TriangleAlert
    iconBgClass: string
    buttonVariant: ButtonVariant
    defaultConfirmLabel: string
  }
> = {
  warning: {
    icon: TriangleAlert,
    iconBgClass: 'bg-warning/15 text-warning',
    buttonVariant: 'warning',
    defaultConfirmLabel: 'Mengerti',
  },
  danger: {
    icon: Trash2,
    iconBgClass: 'bg-error/15 text-error',
    buttonVariant: 'danger',
    defaultConfirmLabel: 'Hapus',
  },
  info: {
    icon: Info,
    iconBgClass: 'bg-info/15 text-info',
    buttonVariant: 'info',
    defaultConfirmLabel: 'Tutup',
  },
  confirm: {
    icon: CircleHelp,
    iconBgClass: 'bg-primary/15 text-primary',
    buttonVariant: 'primary',
    defaultConfirmLabel: 'Lanjutkan',
  },
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ActiveConfirmRequest | null>(null)
  const [loading, setLoading] = useState(false)
  const activeRef = useRef<ActiveConfirmRequest | null>(null)

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve, reject) => {
      if (activeRef.current) {
        activeRef.current.resolve(false)
      }
      const next: ActiveConfirmRequest = { options, resolve, reject }
      activeRef.current = next
      setLoading(false)
      setRequest(next)
    })
  }, [])

  useEffect(() => {
    return () => {
      if (activeRef.current) {
        activeRef.current.resolve(false)
        activeRef.current = null
      }
    }
  }, [])

  const handleClose = useCallback(() => {
    if (loading) {
      return
    }
    const current = activeRef.current
    activeRef.current = null
    setRequest(null)
    current?.resolve(false)
  }, [loading])

  const handleConfirm = useCallback(async () => {
    const current = activeRef.current
    if (!current || loading) {
      return
    }

    const { onConfirm } = current.options
    if (!onConfirm) {
      activeRef.current = null
      setRequest(null)
      current.resolve(true)
      return
    }

    setLoading(true)
    try {
      await onConfirm()
      activeRef.current = null
      setLoading(false)
      setRequest(null)
      current.resolve(true)
    } catch (error) {
      activeRef.current = null
      setLoading(false)
      setRequest(null)
      current.reject(error)
    }
  }, [loading])

  const variant: ConfirmVariant = request?.options.variant ?? 'confirm'
  const config = variantConfig[variant]
  const VariantIcon = config.icon
  const hideCancel = request?.options.hideCancel ?? false

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={request !== null}
        onClose={handleClose}
        alwaysCenter
        showCloseButton={false}
        closeOnBackdrop={!loading}
      >
        {request && (
          <>
            <div className="flex flex-col items-center text-center">
              <div
                className={cn(
                  'mb-4 flex size-14 items-center justify-center rounded-full',
                  config.iconBgClass,
                )}
              >
                <VariantIcon className="size-7" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold text-base-content">
                {request.options.title}
              </h2>
              <div className="mt-2 text-sm leading-relaxed text-base-content/75">
                {request.options.description}
              </div>
            </div>

            <div
              className={cn(
                'mt-6 flex gap-2',
                hideCancel
                  ? 'justify-center'
                  : 'flex-col-reverse sm:flex-row sm:justify-center',
              )}
            >
              {!hideCancel && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleClose}
                  disabled={loading}
                  className="sm:min-w-28"
                >
                  {request.options.cancelLabel ?? 'Batal'}
                </Button>
              )}
              <Button
                type="button"
                variant={config.buttonVariant}
                onClick={() => void handleConfirm()}
                loading={loading}
                className={hideCancel ? 'min-w-36' : 'sm:min-w-32'}
              >
                {request.options.confirmLabel ?? config.defaultConfirmLabel}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </ConfirmContext.Provider>
  )
}
