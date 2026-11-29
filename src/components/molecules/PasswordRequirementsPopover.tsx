import { Check, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { PasswordStrengthResult } from '@/lib/password-strength'

export interface PasswordRequirementsPopoverProps {
  result: PasswordStrengthResult
  isOpen: boolean
}

export function PasswordRequirementsPopover({
  result,
  isOpen,
}: PasswordRequirementsPopoverProps) {
  if (!isOpen) {
    return null
  }

  const requiredItems = result.requirements.filter((r) => r.kind === 'required')
  const recommendedItems = result.requirements.filter(
    (r) => r.kind === 'recommended',
  )

  return (
    <div
      role="status"
      aria-label="Syarat kekuatan password"
      className="absolute bottom-full left-0 right-0 z-30 mb-2 rounded-box border border-base-300 bg-base-100 p-3.5 shadow-lg"
    >
      <div className="space-y-2.5 text-xs">
        <div>
          <p className="mb-1.5 font-semibold text-base-content">Syarat wajib</p>
          <ul className="space-y-1">
            {requiredItems.map((item) => (
              <li
                key={item.key}
                className={cn(
                  'flex items-start gap-2',
                  item.met ? 'text-success' : 'text-error',
                )}
              >
                {item.met ? (
                  <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <X className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-base-300 pt-2">
          <p className="mb-1.5 font-semibold text-base-content/80">
            Disarankan (minimal 3 untuk Kuat)
          </p>
          <ul className="space-y-1">
            {recommendedItems.map((item) => (
              <li
                key={item.key}
                className={cn(
                  'flex items-start gap-2',
                  item.met ? 'text-success' : 'text-error',
                )}
              >
                {item.met ? (
                  <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <X className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
