import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

export type ConfirmVariant = 'warning' | 'danger' | 'info' | 'confirm'

export interface ConfirmOptions {
  variant?: ConfirmVariant
  title: string
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  hideCancel?: boolean
  onConfirm?: () => void | Promise<void>
}

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

export const ConfirmContext = createContext<ConfirmFn | null>(null)

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext)
  if (!ctx) {
    throw new Error('useConfirm harus digunakan di dalam ConfirmProvider')
  }
  return ctx
}
