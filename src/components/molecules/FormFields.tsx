import { useId, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/cn'
import { getFieldErrorMessage } from '@/lib/form'
import { formatRupiahInput, parseRupiahInput } from '@/lib/format'
import { evaluatePasswordStrength } from '@/lib/password-strength'
import { FieldWrapper } from './FieldWrapper'
import { PasswordRequirementsPopover } from './PasswordRequirementsPopover'
import { PasswordStrengthMeter } from './PasswordStrengthMeter'

export interface TanStackFieldAdapter<TValue> {
  name: string
  state: {
    value: TValue
    meta: {
      errors: ReadonlyArray<unknown>
      isTouched?: boolean
    }
  }
  handleChange: (value: TValue) => void
  handleBlur: () => void
}

interface BaseFieldProps {
  label: string
  placeholder?: string
  hint?: string
  required?: boolean
  optional?: boolean
  disabled?: boolean
  className?: string
  error?: string
  showErrorBeforeTouch?: boolean
}

function resolveError<TValue>(
  field: TanStackFieldAdapter<TValue>,
  explicitError?: string,
  showErrorBeforeTouch = true,
): string | undefined {
  if (explicitError) {
    return explicitError
  }
  const hasErrors = field.state.meta.errors.length > 0
  if (!hasErrors) {
    return undefined
  }
  if (!showErrorBeforeTouch && !field.state.meta.isTouched) {
    return undefined
  }
  return getFieldErrorMessage(field.state.meta.errors)
}

export interface TextFieldProps extends BaseFieldProps {
  field: TanStackFieldAdapter<string>
  autoComplete?: string
  maxLength?: number
}

export function TextField({
  field,
  label,
  placeholder,
  hint,
  required,
  optional,
  disabled,
  className,
  error,
  showErrorBeforeTouch,
  autoComplete,
  maxLength,
}: TextFieldProps) {
  const autoId = useId()
  const id = `${field.name}-${autoId}`
  const errorMsg = resolveError(field, error, showErrorBeforeTouch)

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      error={errorMsg}
      className={className}
    >
      <input
        id={id}
        name={field.name}
        type="text"
        value={field.state.value ?? ''}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete={autoComplete}
        maxLength={maxLength}
        aria-invalid={Boolean(errorMsg)}
        aria-describedby={errorMsg ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(
          'input input-bordered w-full min-h-11 bg-base-100 text-base-content',
          errorMsg && 'input-error',
        )}
      />
    </FieldWrapper>
  )
}

export interface PasswordFieldProps extends BaseFieldProps {
  field: TanStackFieldAdapter<string>
  showStrength?: boolean
  username?: string
  autoComplete?: string
}

export function PasswordField({
  field,
  label,
  placeholder,
  hint,
  required,
  optional,
  disabled,
  className,
  error,
  showErrorBeforeTouch,
  showStrength = false,
  username,
  autoComplete,
}: PasswordFieldProps) {
  const autoId = useId()
  const id = `${field.name}-${autoId}`
  const [visible, setVisible] = useState(false)
  const [focused, setFocused] = useState(false)
  const errorMsg = resolveError(field, error, showErrorBeforeTouch)
  const value = field.state.value ?? ''
  const strength = showStrength
    ? evaluatePasswordStrength(value, username)
    : null

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      error={errorMsg}
      className={className}
    >
      <div className="relative">
        {strength && (
          <PasswordRequirementsPopover result={strength} isOpen={focused} />
        )}
        <div
          className={cn(
            'input input-bordered flex w-full min-h-11 items-center gap-2 bg-base-100 pr-2',
            errorMsg && 'input-error',
          )}
        >
          <input
            id={id}
            name={field.name}
            type={visible ? 'text' : 'password'}
            value={value}
            onChange={(e) => field.handleChange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false)
              field.handleBlur()
            }}
            placeholder={placeholder}
            disabled={disabled}
            autoComplete={autoComplete}
            aria-invalid={Boolean(errorMsg)}
            aria-describedby={
              errorMsg ? `${id}-error` : hint ? `${id}-hint` : undefined
            }
            className="w-full grow bg-transparent text-base-content outline-none"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setVisible((prev) => !prev)}
            className="btn btn-ghost btn-xs btn-square text-base-content/70"
            aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'}
            disabled={disabled}
          >
            {visible ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {strength && (
        <PasswordStrengthMeter result={strength} visible={value.length > 0} />
      )}
    </FieldWrapper>
  )
}

export interface NumberFieldProps extends BaseFieldProps {
  field: TanStackFieldAdapter<number | null>
  min?: number
  max?: number
  step?: number | 'any'
  unit?: string
}

export function NumberField({
  field,
  label,
  placeholder,
  hint,
  required,
  optional,
  disabled,
  className,
  error,
  showErrorBeforeTouch,
  min,
  max,
  step = 1,
  unit,
}: NumberFieldProps) {
  const autoId = useId()
  const id = `${field.name}-${autoId}`
  const errorMsg = resolveError(field, error, showErrorBeforeTouch)
  const displayValue =
    field.state.value === null || Number.isNaN(field.state.value)
      ? ''
      : String(field.state.value)

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      error={errorMsg}
      className={className}
    >
      <div
        className={cn(
          'input input-bordered flex w-full min-h-11 items-center gap-2 bg-base-100',
          errorMsg && 'input-error',
        )}
      >
        <input
          id={id}
          name={field.name}
          type="number"
          inputMode={step === 1 ? 'numeric' : 'decimal'}
          min={min}
          max={max}
          step={step}
          value={displayValue}
          onChange={(e) => {
            const raw = e.target.value
            if (raw === '') {
              field.handleChange(null)
              return
            }
            const parsed = Number(raw)
            field.handleChange(Number.isFinite(parsed) ? parsed : null)
          }}
          onBlur={field.handleBlur}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={Boolean(errorMsg)}
          aria-describedby={
            errorMsg ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
          className="w-full grow bg-transparent text-base-content tabular-nums outline-none"
        />
        {unit && (
          <span className="shrink-0 text-xs font-medium text-base-content/60">
            {unit}
          </span>
        )}
      </div>
    </FieldWrapper>
  )
}

export interface RupiahFieldProps extends BaseFieldProps {
  field: TanStackFieldAdapter<number | null>
}

export function RupiahField({
  field,
  label,
  placeholder = '0',
  hint,
  required,
  optional,
  disabled,
  className,
  error,
  showErrorBeforeTouch,
}: RupiahFieldProps) {
  const autoId = useId()
  const id = `${field.name}-${autoId}`
  const errorMsg = resolveError(field, error, showErrorBeforeTouch)
  const formatted = formatRupiahInput(field.state.value)

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      error={errorMsg}
      className={className}
    >
      <div
        className={cn(
          'input input-bordered flex w-full min-h-11 items-center gap-2 bg-base-100',
          errorMsg && 'input-error',
        )}
      >
        <span className="shrink-0 text-sm font-semibold text-base-content/70">
          Rp
        </span>
        <input
          id={id}
          name={field.name}
          type="text"
          inputMode="numeric"
          value={formatted}
          onChange={(e) => {
            const parsed = parseRupiahInput(e.target.value)
            field.handleChange(parsed)
          }}
          onBlur={field.handleBlur}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={Boolean(errorMsg)}
          aria-describedby={
            errorMsg ? `${id}-error` : hint ? `${id}-hint` : undefined
          }
          className="w-full grow bg-transparent text-base-content tabular-nums outline-none"
        />
      </div>
    </FieldWrapper>
  )
}

export interface PhoneFieldProps extends BaseFieldProps {
  field: TanStackFieldAdapter<string>
}

export function PhoneField({
  field,
  label,
  placeholder = 'Contoh: 081234567890',
  hint,
  required,
  optional,
  disabled,
  className,
  error,
  showErrorBeforeTouch,
}: PhoneFieldProps) {
  const autoId = useId()
  const id = `${field.name}-${autoId}`
  const errorMsg = resolveError(field, error, showErrorBeforeTouch)

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      error={errorMsg}
      className={className}
    >
      <input
        id={id}
        name={field.name}
        type="tel"
        inputMode="tel"
        value={field.state.value ?? ''}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="tel"
        aria-invalid={Boolean(errorMsg)}
        aria-describedby={
          errorMsg ? `${id}-error` : hint ? `${id}-hint` : undefined
        }
        className={cn(
          'input input-bordered w-full min-h-11 bg-base-100 text-base-content tabular-nums',
          errorMsg && 'input-error',
        )}
      />
    </FieldWrapper>
  )
}

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectFieldProps extends BaseFieldProps {
  field: TanStackFieldAdapter<string>
  options: ReadonlyArray<SelectOption>
}

export function SelectField({
  field,
  label,
  placeholder = 'Pilih salah satu...',
  hint,
  required,
  optional,
  disabled,
  className,
  error,
  showErrorBeforeTouch,
  options,
}: SelectFieldProps) {
  const autoId = useId()
  const id = `${field.name}-${autoId}`
  const errorMsg = resolveError(field, error, showErrorBeforeTouch)

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      error={errorMsg}
      className={className}
    >
      <select
        id={id}
        name={field.name}
        value={field.state.value ?? ''}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        disabled={disabled}
        aria-invalid={Boolean(errorMsg)}
        aria-describedby={
          errorMsg ? `${id}-error` : hint ? `${id}-hint` : undefined
        }
        className={cn(
          'select select-bordered w-full min-h-11 bg-base-100 text-base-content',
          errorMsg && 'select-error',
        )}
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    </FieldWrapper>
  )
}

export interface DateFieldProps extends BaseFieldProps {
  field: TanStackFieldAdapter<string>
  min?: string
  max?: string
}

export function DateField({
  field,
  label,
  hint,
  required,
  optional,
  disabled,
  className,
  error,
  showErrorBeforeTouch,
  min,
  max,
}: DateFieldProps) {
  const autoId = useId()
  const id = `${field.name}-${autoId}`
  const errorMsg = resolveError(field, error, showErrorBeforeTouch)

  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      optional={optional}
      hint={hint}
      error={errorMsg}
      className={className}
    >
      <input
        id={id}
        name={field.name}
        type="date"
        min={min}
        max={max}
        value={field.state.value ?? ''}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        disabled={disabled}
        aria-invalid={Boolean(errorMsg)}
        aria-describedby={
          errorMsg ? `${id}-error` : hint ? `${id}-hint` : undefined
        }
        className={cn(
          'input input-bordered w-full min-h-11 bg-base-100 text-base-content tabular-nums',
          errorMsg && 'input-error',
        )}
      />
    </FieldWrapper>
  )
}
