const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
})

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 2,
})

const integerFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
})

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const longDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function toValidDate(value: Date | string | number): Date | null {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatRupiah(amount: number): string {
  if (!Number.isFinite(amount)) {
    return rupiahFormatter.format(0)
  }
  return rupiahFormatter.format(Math.round(amount))
}

export function formatRupiahInput(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') {
    return ''
  }
  const numeric = typeof amount === 'number' ? amount : parseRupiahInput(amount)
  if (numeric === null) {
    return ''
  }
  return integerFormatter.format(Math.round(numeric))
}

export function parseRupiahInput(raw: string): number | null {
  const digits = raw.replace(/\D/g, '')
  if (!digits) {
    return null
  }
  const parsed = Number.parseInt(digits, 10)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0'
  }
  return numberFormatter.format(value)
}

export function formatDate(
  value: Date | string | number | null | undefined,
  variant: 'short' | 'long' = 'short',
): string {
  if (value === null || value === undefined || value === '') {
    return '-'
  }
  const date = toValidDate(value)
  if (!date) {
    return '-'
  }
  return variant === 'long'
    ? longDateFormatter.format(date)
    : shortDateFormatter.format(date)
}

export function formatDateTime(
  value: Date | string | number | null | undefined,
): string {
  if (value === null || value === undefined || value === '') {
    return '-'
  }
  const date = toValidDate(value)
  if (!date) {
    return '-'
  }
  return dateTimeFormatter.format(date)
}

export function toDateInputValue(value: Date | string | number = new Date()): string {
  const date = toValidDate(value) ?? new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
