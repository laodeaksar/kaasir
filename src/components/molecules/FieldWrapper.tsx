import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface FieldWrapperProps {
  id: string
  label: string
  required?: boolean
  optional?: boolean
  hint?: string
  error?: string
  className?: string
  children: ReactNode
}

export function FieldWrapper({
  id,
  label,
  required = false,
  optional = false,
  hint,
  error,
  className,
  children,
}: FieldWrapperProps) {
  return (
    <div className={cn('form-control w-full space-y-1.5', className)}>
      <label
        htmlFor={id}
        className="flex items-center justify-between gap-2 text-sm font-medium text-base-content"
      >
        <span>
          {label}
          {required && (
            <span className="ml-1 text-error" aria-hidden="true">
              *
            </span>
          )}
        </span>
        {optional && (
          <span className="text-xs font-normal text-base-content/60">
            Opsional
          </span>
        )}
      </label>

      {children}

      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-base-content/60">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
