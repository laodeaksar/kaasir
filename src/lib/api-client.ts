import { createIsomorphicFn } from '@tanstack/react-start'

export type FieldErrors = Record<string, string>

export interface ApiErrorShape {
  message: string
  fieldErrors?: FieldErrors
  code?: string
  details?: Record<string, unknown>
}

export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: FieldErrors
  readonly code?: string
  readonly details?: Record<string, unknown>

  constructor(
    status: number,
    message: string,
    options?: {
      fieldErrors?: FieldErrors
      code?: string
      details?: Record<string, unknown>
    },
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = options?.fieldErrors ?? {}
    this.code = options?.code
    this.details = options?.details
  }
}

export const OFFLINE_WRITE_MESSAGE =
  'Koneksi internet terputus. Pencatatan kasir, barang masuk, dan perubahan data memerlukan internet agar stok tetap akurat. Sambungkan internet lalu coba simpan kembali.'

export const OFFLINE_READ_MESSAGE =
  'Koneksi internet terputus. Tidak dapat memuat data terbaru dari server. Periksa koneksi internet Anda lalu coba lagi.'

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

export function isOfflineError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'OFFLINE' || error.status === 0)
  )
}

export function getErrorMessage(
  error: unknown,
  fallback = 'Terjadi kesalahan. Silakan coba lagi.',
): string {
  if (error instanceof ApiError) {
    return error.message
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return fallback
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  params?: Record<string, string | number | boolean | null | undefined>
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | null | undefined>,
): string {
  if (!params) {
    return path
  }
  const searchParams = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value))
    }
  }
  const query = searchParams.toString()
  if (!query) {
    return path
  }
  return path.includes('?') ? `${path}&${query}` : `${path}?${query}`
}

function parseErrorPayload(payload: unknown, status: number): ApiError {
  if (payload && typeof payload === 'object') {
    const data = payload as Record<string, unknown>
    const message =
      typeof data.message === 'string' && data.message.trim().length > 0
        ? data.message
        : typeof data.error === 'string' && data.error.trim().length > 0
          ? data.error
          : defaultStatusMessage(status)

    const fieldErrors: FieldErrors = {}
    if (data.fieldErrors && typeof data.fieldErrors === 'object') {
      for (const [key, val] of Object.entries(
        data.fieldErrors as Record<string, unknown>,
      )) {
        if (typeof val === 'string') {
          fieldErrors[key] = val
        } else if (Array.isArray(val) && typeof val[0] === 'string') {
          fieldErrors[key] = val[0]
        }
      }
    }

    return new ApiError(status, message, {
      fieldErrors,
      code: typeof data.code === 'string' ? data.code : undefined,
      details:
        data.details && typeof data.details === 'object'
          ? (data.details as Record<string, unknown>)
          : undefined,
    })
  }

  return new ApiError(status, defaultStatusMessage(status))
}

function defaultStatusMessage(status: number): string {
  if (status === 400) return 'Data yang dimasukkan belum sesuai.'
  if (status === 401) return 'Sesi login telah berakhir. Silakan masuk kembali.'
  if (status === 403) return 'Anda tidak memiliki izin untuk tindakan ini.'
  if (status === 404) return 'Data yang dicari tidak ditemukan.'
  if (status === 409) return 'Data sudah ada atau bertentangan dengan data lain.'
  if (status >= 500) return 'Terjadi gangguan pada server. Silakan coba lagi.'
  return 'Permintaan gagal diproses. Silakan coba lagi.'
}

const executeApiFetch = createIsomorphicFn()
  .client(async (url: string, init: RequestInit): Promise<Response> => {
    return fetch(url, {
      credentials: 'include',
      ...init,
    })
  })
  .server(async (url: string, init: RequestInit): Promise<Response> => {
    const [{ getRequestHeaders }, { apiApp }] = await Promise.all([
      import('@tanstack/react-start/server'),
      import('@/server/api'),
    ])

    const incomingHeaders: unknown = getRequestHeaders()
    const requestHeaders = new Headers(init.headers)

    const forwardHeader = (name: string) => {
      if (requestHeaders.has(name)) return
      const value =
        incomingHeaders instanceof Headers
          ? incomingHeaders.get(name)
          : typeof incomingHeaders === 'object' && incomingHeaders !== null
            ? (
                incomingHeaders as Record<
                  string,
                  string | Array<string> | undefined
                >
              )[name]
            : undefined

      if (typeof value === 'string' && value.length > 0) {
        requestHeaders.set(name, value)
      } else if (Array.isArray(value) && value.length > 0) {
        requestHeaders.set(name, value.join('; '))
      }
    }

    forwardHeader('cookie')
    forwardHeader('host')
    forwardHeader('x-forwarded-host')
    forwardHeader('x-forwarded-proto')
    forwardHeader('user-agent')

    const proto = requestHeaders.get('x-forwarded-proto') || 'http'
    const host =
      requestHeaders.get('x-forwarded-host') ||
      requestHeaders.get('host') ||
      'localhost:3000'

    const absoluteUrl = /^https?:\/\//i.test(url)
      ? url
      : new URL(url, `${proto}://${host}`).toString()

    const method = (init.method ?? 'GET').toUpperCase()
    const serverRequest = new Request(absoluteUrl, {
      method,
      headers: requestHeaders,
      body: method !== 'GET' && method !== 'HEAD' ? init.body : undefined,
    })

    return apiApp.fetch(serverRequest)
  })

export async function apiRequest<TResponse>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<TResponse> {
  const { body, params, headers, ...rest } = options
  const url = buildUrl(path, params)

  const requestHeaders = new Headers(headers)
  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders.set('Content-Type', 'application/json')
  }

  const method = (rest.method ?? 'GET').toUpperCase()
  const isWriteMethod = !['GET', 'HEAD', 'OPTIONS'].includes(method)

  if (typeof window !== 'undefined' && window.navigator.onLine === false) {
    throw new ApiError(
      503,
      isWriteMethod ? OFFLINE_WRITE_MESSAGE : OFFLINE_READ_MESSAGE,
      { code: 'OFFLINE' },
    )
  }

  let response: Response
  try {
    response = await executeApiFetch(url, {
      ...rest,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
    })
  } catch {
    const isBrowserOffline =
      typeof window !== 'undefined' && window.navigator.onLine === false
    throw new ApiError(
      isBrowserOffline ? 503 : 0,
      isBrowserOffline
        ? isWriteMethod
          ? OFFLINE_WRITE_MESSAGE
          : OFFLINE_READ_MESSAGE
        : 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.',
      { code: isBrowserOffline ? 'OFFLINE' : 'NETWORK_ERROR' },
    )
  }

  const contentType = response.headers.get('content-type') ?? ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? await response.json().catch(() => null) : null

  if (!response.ok) {
    throw parseErrorPayload(payload, response.status)
  }

  if (response.status === 204) {
    return undefined as TResponse
  }

  return payload as TResponse
}

export const apiClient = {
  get: <TResponse>(
    path: string,
    params?: ApiRequestOptions['params'],
    options?: Omit<ApiRequestOptions, 'method' | 'params' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'GET', params }),

  post: <TResponse>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'POST', body }),

  put: <TResponse>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'PUT', body }),

  patch: <TResponse>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'PATCH', body }),

  delete: <TResponse>(
    path: string,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>,
  ) => apiRequest<TResponse>(path, { ...options, method: 'DELETE' }),
}
