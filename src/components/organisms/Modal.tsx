import { useEffect, useId } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/cn'

export type ModalSize = 'sm' | 'md' | 'lg'

export interface ModalProps {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  alwaysCenter?: boolean
  size?: ModalSize
  showCloseButton?: boolean
  closeOnBackdrop?: boolean
  footer?: ReactNode
  children: ReactNode
  className?: string
}

const sizeClasses: Record<ModalSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
}

export function Modal({
  open,
  onClose,
  title,
  description,
  alwaysCenter = false,
  size = 'md',
  showCloseButton = true,
  closeOnBackdrop = true,
  footer,
  children,
  className,
}: ModalProps) {
  const titleId = useId()

  useEffect(() => {
    if (!open) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) {
    return null
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        'modal modal-open',
        alwaysCenter ? 'modal-middle' : 'modal-bottom sm:modal-middle',
      )}
    >
      <div
        className={cn(
          'modal-box border border-base-300 bg-base-100 text-base-content p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-6 max-h-[90svh] overflow-y-auto',
          alwaysCenter ? 'w-[calc(100%-2rem)] max-w-md' : 'w-full',
          !alwaysCenter && sizeClasses[size],
          className,
        )}
      >
        {(title || showCloseButton) && (
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              {title && (
                <h2
                  id={titleId}
                  className="text-lg font-bold tracking-tight text-base-content"
                >
                  {title}
                </h2>
              )}
              {description && (
                <p className="text-sm text-base-content/70">{description}</p>
              )}
            </div>
            {showCloseButton && (
              <button
                type="button"
                onClick={onClose}
                className="btn btn-ghost btn-sm btn-square shrink-0 text-base-content/70"
                aria-label="Tutup"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div>{children}</div>

        {footer && (
          <div className="modal-action mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>

      <div
        className="modal-backdrop bg-neutral/40"
        onClick={() => {
          if (closeOnBackdrop) {
            onClose()
          }
        }}
        aria-hidden="true"
      />
    </div>
  )
}
