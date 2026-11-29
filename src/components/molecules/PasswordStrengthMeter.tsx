import { cn } from '@/lib/cn'
import type { PasswordStrengthResult } from '@/lib/password-strength'

export interface PasswordStrengthMeterProps {
  result: PasswordStrengthResult
  visible: boolean
}

const barColorByLevel = {
  weak: 'bg-error',
  medium: 'bg-warning',
  strong: 'bg-success',
} as const

const textColorByLevel = {
  weak: 'text-error',
  medium: 'text-warning',
  strong: 'text-success',
} as const

export function PasswordStrengthMeter({
  result,
  visible,
}: PasswordStrengthMeterProps) {
  if (!visible) {
    return null
  }

  return (
    <div className="space-y-1.5 pt-1" aria-live="polite">
      <div className="grid grid-cols-3 gap-1.5">
        {[1, 2, 3].map((step) => {
          const isFilled = step <= result.score
          return (
            <div
              key={step}
              className={cn(
                'h-1.5 rounded-full transition-colors duration-150',
                isFilled ? barColorByLevel[result.level] : 'bg-base-300',
              )}
            />
          )
        })}
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-base-content/70">Kekuatan password</span>
        <span className={cn('font-semibold', textColorByLevel[result.level])}>
          {result.label}
        </span>
      </div>
    </div>
  )
}
