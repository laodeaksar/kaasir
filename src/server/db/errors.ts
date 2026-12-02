export interface DatabaseErrorDetails {
  code?: string
  message?: string
  detail?: string
  hint?: string
  routine?: string
}

const CONNECTION_ERROR_CODES = new Set([
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '53300',
  '53400',
  '57P01',
  '57P02',
  '57P03',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EPIPE',
  'CONNECT_TIMEOUT',
  'CONNECTION_CLOSED',
  'CONNECTION_ENDED',
])

export function extractDatabaseError(error: unknown): DatabaseErrorDetails {
  let current: unknown = error
  const details: DatabaseErrorDetails = {}

  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth += 1) {
    const obj = current as {
      code?: unknown
      message?: unknown
      detail?: unknown
      hint?: unknown
      routine?: unknown
      cause?: unknown
    }

    if (typeof obj.code === 'string' && obj.code.length > 0) {
      details.code = obj.code
    }
    if (typeof obj.detail === 'string' && obj.detail.length > 0) {
      details.detail = obj.detail
    }
    if (typeof obj.hint === 'string' && obj.hint.length > 0) {
      details.hint = obj.hint
    }
    if (typeof obj.routine === 'string' && obj.routine.length > 0) {
      details.routine = obj.routine
    }
    if (typeof obj.message === 'string' && obj.message.length > 0) {
      // Ambil pesan paling dalam (biasanya pesan asli PostgreSQL) bila tersedia
      details.message = obj.message
    }

    if (!obj.cause || obj.cause === current) {
      break
    }
    current = obj.cause
  }

  return details
}

export function isUndefinedColumnError(error: unknown): boolean {
  const details = extractDatabaseError(error)
  return details.code === '42703'
}

export function isSchemaOutdatedError(error: unknown): boolean {
  const details = extractDatabaseError(error)
  if (details.code === '42703' || details.code === '42P01') {
    return true
  }
  if (details.code === '22P02') {
    const msg = (details.message ?? '').toLowerCase()
    return msg.includes('enum') || msg.includes('sale_payment_status')
  }
  return false
}

export function isDatabaseConnectionError(error: unknown): boolean {
  const details = extractDatabaseError(error)
  if (details.code && CONNECTION_ERROR_CODES.has(details.code)) {
    return true
  }
  const msg = (details.message ?? '').toLowerCase()
  return (
    msg.includes('maxclientsinsessionmode') ||
    msg.includes('max clients reached') ||
    msg.includes('too many clients') ||
    msg.includes('connection terminated') ||
    msg.includes('connection closed') ||
    msg.includes('connect_timeout') ||
    msg.includes('timeout expired')
  )
}

export function extractQueryRows<T>(result: unknown): ReadonlyArray<T> {
  if (Array.isArray(result)) {
    return result as ReadonlyArray<T>
  }
  if (
    result &&
    typeof result === 'object' &&
    'rows' in result &&
    Array.isArray((result as { rows?: unknown }).rows)
  ) {
    return (result as { rows: ReadonlyArray<T> }).rows
  }
  return []
}
