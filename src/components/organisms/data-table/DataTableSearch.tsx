import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface DataTableSearchProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  debounceMs?: number
  className?: string
  ariaLabel?: string
}

export function DataTableSearch({
  value,
  onChange,
  placeholder = 'Cari data...',
  debounceMs = 350,
  className,
  ariaLabel = 'Cari data',
}: DataTableSearchProps) {
  const [prevPropValue, setPrevPropValue] = useState(value)
  const [localValue, setLocalValue] = useState(value)
  const timerRef = useRef<number | null>(null)

  if (value !== prevPropValue) {
    setPrevPropValue(value)
    setLocalValue(value)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const scheduleChange = (nextValue: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      const trimmed = nextValue.trim()
      if (trimmed !== value) {
        onChange(trimmed)
      }
    }, debounceMs)
  }

  const handleInputChange = (nextValue: string) => {
    setLocalValue(nextValue)
    scheduleChange(nextValue)
  }

  const handleClear = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setLocalValue('')
    if (value !== '') {
      onChange('')
    }
  }

  return (
    <label
      className={cn(
        'input input-bordered input-sm flex min-h-8 w-full sm:max-w-xs items-center gap-2 bg-base-100 pr-2',
        className,
      )}
    >
      <Search className="size-4 shrink-0 text-base-content/50" aria-hidden="true" />
      <input
        type="search"
        value={localValue}
        onChange={(e) => handleInputChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full grow bg-transparent text-sm text-base-content outline-none"
      />
      {localValue.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          className="btn btn-ghost btn-xs btn-square text-base-content/60"
          aria-label="Hapus pencarian"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </label>
  )
}
