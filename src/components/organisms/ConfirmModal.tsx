import type { ReactNode } from 'react'
import { CircleHelp, Info, Trash2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import type { ButtonVariant } from '@/components/atoms/Button'
import { cn } from '@/lib/cn'
import { Modal } from './Modal'

export type ConfirmVariant = 'warning' | 'danger' | 'info' | 'confirm'

export interface ConfirmModalProps {
  open: boolean
  onClose: () => void
  onConfirm?: () => void | Promise<void>
  variant?: ConfirmVariant
  title: string
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  hideCancel?: boolean
  loading?: boolean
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

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  variant = 'confirm',
  title,
  description,
  confirmLabel,
  cancelLabel = 'Batal',
  hideCancel = false,
  loading = false,
}: ConfirmModalProps) {
  const config = variantConfig[variant]
  const VariantIcon = config.icon

  const handleConfirm = () => {
    if (onConfirm) {
      void onConfirm()
      return
    }
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      alwaysCenter
      showCloseButton={false}
      closeOnBackdrop={!loading}
    >
      <div className="flex flex-col items-center text-center">
        <div
          className={cn(
            'mb-4 flex size-14 items-center justify-center rounded-full',
            config.iconBgClass,
          )}
        >
          <VariantIcon className="size-7" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold text-base-content">{title}</h2>
        <div className="mt-2 text-sm leading-relaxed text-base-content/75">
          {description}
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
            variant="ghost"
            onClick={onClose}
            disabled={loading}
            className="sm:min-w-28"
          >
            {cancelLabel}
          </Button>
        )}
        <Button
          variant={config.buttonVariant}
          onClick={handleConfirm}
          loading={loading}
          className={hideCancel ? 'min-w-36' : 'sm:min-w-32'}
        >
          {confirmLabel ?? config.defaultConfirmLabel}
        </Button>
      </div>
    </Modal>
  )
}
