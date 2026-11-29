export const STORE_TIMEZONE = 'Asia/Makassar'
export const STORE_TIMEZONE_LABEL = 'WITA'
const WITA_OFFSET_MS = 8 * 60 * 60 * 1000

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/
const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function getTodayWita(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + WITA_OFFSET_MS)
  const year = shifted.getUTCFullYear()
  const month = pad2(shifted.getUTCMonth() + 1)
  const day = pad2(shifted.getUTCDate())
  return `${year}-${month}-${day}`
}

export function getCurrentMonthWita(now: Date = new Date()): string {
  return getTodayWita(now).slice(0, 7)
}

export function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate()
}

export function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_REGEX.test(value)) {
    return false
  }
  const [yStr, mStr, dStr] = value.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  const day = Number(dStr)
  if (month < 1 || month > 12) {
    return false
  }
  const maxDay = getDaysInMonth(year, month)
  return day >= 1 && day <= maxDay
}

export function isValidMonthKey(value: string): boolean {
  if (!MONTH_KEY_REGEX.test(value)) {
    return false
  }
  const [yStr] = value.split('-')
  const year = Number(yStr)
  return year >= 2000 && year <= 2100
}

export interface WitaPeriodRange {
  start: Date
  endExclusive: Date
  entryDateStart: string
  entryDateEnd: string
  allDateKeys: Array<string>
}

export function getWitaDayRange(dateKey: string): WitaPeriodRange {
  const safeKey = isValidDateKey(dateKey) ? dateKey : getTodayWita()
  const start = new Date(`${safeKey}T00:00:00.000+08:00`)
  const endExclusive = new Date(start.getTime() + 24 * 60 * 60 * 1000)
  return {
    start,
    endExclusive,
    entryDateStart: safeKey,
    entryDateEnd: safeKey,
    allDateKeys: [safeKey],
  }
}

export function getWitaMonthRange(monthKey: string): WitaPeriodRange {
  const safeMonth = isValidMonthKey(monthKey) ? monthKey : getCurrentMonthWita()
  const [yStr, mStr] = safeMonth.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  const daysInMonth = getDaysInMonth(year, month)

  const start = new Date(`${year}-${pad2(month)}-01T00:00:00.000+08:00`)
  const nextYear = month === 12 ? year + 1 : year
  const nextMonth = month === 12 ? 1 : month + 1
  const endExclusive = new Date(
    `${nextYear}-${pad2(nextMonth)}-01T00:00:00.000+08:00`,
  )

  const allDateKeys: Array<string> = []
  for (let day = 1; day <= daysInMonth; day += 1) {
    allDateKeys.push(`${year}-${pad2(month)}-${pad2(day)}`)
  }

  return {
    start,
    endExclusive,
    entryDateStart: `${year}-${pad2(month)}-01`,
    entryDateEnd: `${year}-${pad2(month)}-${pad2(daysInMonth)}`,
    allDateKeys,
  }
}

export function toWitaDateKey(date: Date): string {
  return getTodayWita(date)
}

export function formatWitaDateLabel(dateKey: string): string {
  if (!isValidDateKey(dateKey)) {
    return dateKey
  }
  const [yStr, mStr, dStr] = dateKey.split('-')
  const monthName = MONTH_NAMES_ID[Number(mStr) - 1] ?? mStr
  return `${Number(dStr)} ${monthName} ${yStr}`
}

export function formatWitaMonthLabel(monthKey: string): string {
  if (!isValidMonthKey(monthKey)) {
    return monthKey
  }
  const [yStr, mStr] = monthKey.split('-')
  const monthName = MONTH_NAMES_ID[Number(mStr) - 1] ?? mStr
  return `${monthName} ${yStr}`
}

export function formatCompactRupiah(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) {
    return 'Rp0'
  }
  const abs = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toLocaleString('id-ID', {
      maximumFractionDigits: 1,
    })
    return `${sign}Rp${val} M`
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toLocaleString('id-ID', {
      maximumFractionDigits: 1,
    })
    return `${sign}Rp${val} jt`
  }
  if (abs >= 1_000) {
    const val = (abs / 1_000).toLocaleString('id-ID', {
      maximumFractionDigits: 0,
    })
    return `${sign}Rp${val} rb`
  }
  return `${sign}Rp${Math.round(abs).toLocaleString('id-ID')}`
}
