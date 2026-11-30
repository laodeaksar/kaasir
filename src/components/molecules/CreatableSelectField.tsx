import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Plus, X } from 'lucide-react'
import { cn } from '@/lib/cn'
import { FieldWrapper } from './FieldWrapper'

export interface CreatableSelectOption {
  value: string
  label: string
  meta?: string
}

export interface CreatableSelectFieldProps {
  label: string
  placeholder?: string
  hint?: string
  required?: boolean
  disabled?: boolean
  error?: string
  className?: string
  options: ReadonlyArray<CreatableSelectOption>
  selectedValue: string
  createdLabel: string
  onSelectExisting: (value: string) => void
  onCreateNew: (newName: string) => void
  onClear?: () => void
  createPromptPrefix?: string
  emptyMessage?: string
}

export function CreatableSelectField({
  label,
  placeholder = 'Cari atau ketik nama baru...',
  hint,
  required,
  disabled,
  error,
  className,
  options,
  selectedValue,
  createdLabel,
  onSelectExisting,
  onCreateNew,
  onClear,
  createPromptPrefix = 'Tambah nama baru',
  emptyMessage = 'Belum ada daftar nama. Ketik nama baru untuk menambahkan.',
}: CreatableSelectFieldProps) {
  const autoId = useId()
  const id = `creatable-select-${autoId}`
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === selectedValue) ?? null,
    [options, selectedValue],
  )

  const [isOpen, setIsOpen] = useState(false)
  const [searchText, setSearchText] = useState('')

  // Sinkronkan teks input ketika nilai terpilih berubah dari luar (mis. reset form)
  const displayText = isOpen
    ? searchText
    : selectedOption
      ? selectedOption.label
      : createdLabel

  const trimmedQuery = searchText.trim()

  const filteredOptions = useMemo(() => {
    if (!trimmedQuery) return options
    const lower = trimmedQuery.toLowerCase()
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(lower) ||
        (opt.meta?.toLowerCase().includes(lower) ?? false),
    )
  }, [options, trimmedQuery])

  const exactMatch = useMemo(() => {
    if (!trimmedQuery) return null
    const lower = trimmedQuery.toLowerCase()
    return options.find((opt) => opt.label.toLowerCase() === lower) ?? null
  }, [options, trimmedQuery])

  const canCreate = trimmedQuery.length >= 2 && !exactMatch

  useEffect(() => {
    if (!isOpen) return
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [isOpen])

  function handleOpen() {
    if (disabled) return
    setSearchText(selectedOption?.label ?? createdLabel ?? '')
    setIsOpen(true)
  }

  function handleSelectOption(opt: CreatableSelectOption) {
    onSelectExisting(opt.value)
    setSearchText(opt.label)
    setIsOpen(false)
  }

  function handlePickNewName(rawName: string) {
    const clean = rawName.trim()
    if (!clean) return
    const matched = options.find(
      (opt) => opt.label.toLowerCase() === clean.toLowerCase(),
    )
    if (matched) {
      handleSelectOption(matched)
      return
    }
    onCreateNew(clean)
    setSearchText(clean)
    setIsOpen(false)
  }

  function handleClearSelection() {
    setSearchText('')
    if (onClear) {
      onClear()
    } else {
      onCreateNew('')
    }
    inputRef.current?.focus()
  }

  const isNewMode = !selectedValue && createdLabel.trim().length > 0

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      hint={hint}
      error={error}
      className={className}
    >
      <div ref={containerRef} className="relative">
        <div
          className={cn(
            'input input-bordered flex w-full min-h-11 items-center gap-2 bg-base-100 pr-2',
            error && 'input-error',
            disabled && 'bg-base-200/70 opacity-75',
          )}
        >
          <input
            ref={inputRef}
            id={id}
            type="text"
            role="combobox"
            aria-expanded={isOpen}
            aria-autocomplete="list"
            aria-invalid={Boolean(error)}
            disabled={disabled}
            placeholder={placeholder}
            value={displayText}
            onFocus={handleOpen}
            onChange={(e) => {
              const next = e.target.value
              setSearchText(next)
              if (!isOpen) setIsOpen(true)
              const clean = next.trim()
              if (!clean) {
                if (onClear) {
                  onClear()
                } else {
                  onCreateNew('')
                }
                return
              }
              const matched = options.find(
                (opt) => opt.label.toLowerCase() === clean.toLowerCase(),
              )
              if (matched) {
                onSelectExisting(matched.value)
              } else {
                onCreateNew(clean)
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsOpen(false)
              } else if (e.key === 'Enter' && isOpen) {
                e.preventDefault()
                if (exactMatch) {
                  handleSelectOption(exactMatch)
                } else if (canCreate) {
                  handlePickNewName(trimmedQuery)
                } else if (filteredOptions.length === 1) {
                  handleSelectOption(filteredOptions[0])
                }
              }
            }}
            className="w-full grow bg-transparent text-base-content outline-none"
          />

          {isNewMode && !disabled && (
            <span className="badge badge-primary badge-soft badge-xs shrink-0">
              Baru
            </span>
          )}

          {(selectedValue || createdLabel) && !disabled && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClearSelection}
              className="btn btn-ghost btn-xs btn-square text-base-content/60"
              aria-label="Hapus pilihan"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (isOpen ? setIsOpen(false) : handleOpen())}
            className="btn btn-ghost btn-xs btn-square text-base-content/60"
            aria-label="Buka daftar pilihan"
          >
            <ChevronDown
              className={cn(
                'size-4 transition-transform',
                isOpen && 'rotate-180',
              )}
              aria-hidden="true"
            />
          </button>
        </div>

        {isOpen && !disabled && (
          <div
            role="listbox"
            className="absolute left-0 right-0 z-30 mt-1.5 max-h-60 overflow-y-auto rounded-box border border-base-300 bg-base-100 p-1.5 shadow-lg"
          >
            {canCreate && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handlePickNewName(trimmedQuery)}
                className="flex w-full items-center gap-2 rounded-field bg-primary/10 px-3 py-2.5 text-left text-sm font-semibold text-primary transition-colors hover:bg-primary/15"
              >
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {createPromptPrefix}: &ldquo;{trimmedQuery}&rdquo;
                </span>
              </button>
            )}

            {filteredOptions.length === 0 && !canCreate ? (
              <p className="px-3 py-3 text-center text-xs text-base-content/60">
                {trimmedQuery.length === 1
                  ? 'Ketik minimal 2 huruf untuk menambah nama baru.'
                  : emptyMessage}
              </p>
            ) : (
              <div className={cn(canCreate && filteredOptions.length > 0 && 'mt-1 border-t border-base-200 pt-1')}>
                {filteredOptions.map((opt) => {
                  const isSelected = opt.value === selectedValue
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectOption(opt)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-field px-3 py-2 text-left text-sm transition-colors hover:bg-base-200',
                        isSelected && 'bg-primary/10 font-semibold text-primary',
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate">{opt.label}</p>
                        {opt.meta && (
                          <p className="truncate text-xs font-normal text-base-content/60">
                            {opt.meta}
                          </p>
                        )}
                      </div>
                      {isSelected && (
                        <Check
                          className="size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </FieldWrapper>
  )
}
