import { useCallback, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { ToastContext } from '@/lib/toast'
import type { ToastInput, ToastTone } from '@/lib/toast'

interface ToastItem {
  id: number
  tone: ToastTone
  title: string
  description?: string
}

const toneClasses: Record<ToastTone, string> = {
  success: 'alert-success',
  error: 'alert-error',
  info: 'alert-info',
  warning: 'alert-warning',
}

const toneIcons: Record<ToastTone, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
  warning: TriangleAlert,
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ReadonlyArray<ToastItem>>([])
  const counterRef = useRef(0)

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (input: ToastInput) => {
      const id = ++counterRef.current
      const tone = input.tone ?? 'info'
      const durationMs = input.durationMs ?? 4000

      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          tone,
          title: input.title,
          description: input.description,
        },
      ])

      if (durationMs > 0) {
        window.setTimeout(() => {
          dismiss(id)
        }, durationMs)
      }
    },
    [dismiss],
  )

  const value = useMemo(
    () => ({
      showToast,
      success: (title: string, description?: string) =>
        showToast({ tone: 'success', title, description }),
      error: (title: string, description?: string) =>
        showToast({ tone: 'error', title, description }),
      info: (title: string, description?: string) =>
        showToast({ tone: 'info', title, description }),
      warning: (title: string, description?: string) =>
        showToast({ tone: 'warning', title, description }),
    }),
    [showToast],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="toast toast-top toast-end z-50 w-full max-w-sm p-4 gap-2"
        >
          {toasts.map((item) => {
            const Icon = toneIcons[item.tone]
            return (
              <div
                key={item.id}
                role="status"
                className={cn(
                  'alert shadow-lg flex items-start justify-between gap-3 text-sm',
                  toneClasses[item.tone],
                )}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-semibold leading-snug">{item.title}</p>
                    {item.description && (
                      <p className="mt-0.5 text-xs opacity-90 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  className="btn btn-ghost btn-xs btn-square shrink-0"
                  aria-label="Tutup notifikasi"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </ToastContext.Provider>
  )
}
