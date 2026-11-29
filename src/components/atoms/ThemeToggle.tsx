import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/use-theme'

export interface ThemeToggleProps {
  compact?: boolean
  className?: string
}

export function ThemeToggle({ compact = true, className }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        'btn btn-ghost btn-sm min-h-10 gap-2 font-medium text-base-content whitespace-nowrap shrink-0',
        compact ? 'btn-square w-10 px-0' : 'px-3 justify-start',
        className,
      )}
      aria-label={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      title={isDark ? 'Mode terang' : 'Mode gelap'}
    >
      {isDark ? (
        <Sun className="size-4 shrink-0" aria-hidden="true" />
      ) : (
        <Moon className="size-4 shrink-0" aria-hidden="true" />
      )}
      {!compact && (
        <span className="text-sm">
          {isDark ? 'Mode Terang' : 'Mode Gelap'}
        </span>
      )}
    </button>
  )
}
