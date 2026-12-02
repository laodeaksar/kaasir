import { Hono } from 'hono'
import * as v from 'valibot'
import {
  getActiveSessionFromHeaders,
  getAppNameFromDb,
  getAuth,
} from '@/server/auth'
import { isDatabaseConfigured } from '@/server/db'
import {
  extractDatabaseError,
  isDatabaseConnectionError,
  isSchemaOutdatedError,
} from '@/server/db/errors'
import { loginSchema } from '@/validators/auth'
import {
  getAuthSession,
  requireAdmin,
  requireAuth,
  verifySameOrigin,
} from './middleware'
import type { ApiEnv } from './middleware'
import { customersApi } from './customers'
import { debtsApi } from './debts'
import { productsApi } from './products'
import { reportsApi } from './reports'
import { salesApi } from './sales'
import { settingsApi } from './settings'
import { stockAlertsApi } from './stock-alerts'
import { stockEntriesApi } from './stock-entries'
import { usersApi } from './users'

const BLOCKED_AUTH_PATHS = [
  '/api/auth/sign-up',
  '/api/auth/change-password',
  '/api/auth/reset-password',
  '/api/auth/forget-password',
  '/api/auth/request-password-reset',
]

function isBlockedAuthPath(pathname: string): boolean {
  return BLOCKED_AUTH_PATHS.some(
    (blocked) => pathname === blocked || pathname.startsWith(`${blocked}/`),
  )
}

function collectValidationErrors(
  issues: ReadonlyArray<v.BaseIssue<unknown>>,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {}
  for (const issue of issues) {
    const key = issue.path?.[0]?.key
    if (typeof key === 'string' && !fieldErrors[key]) {
      fieldErrors[key] = issue.message
    }
  }
  return fieldErrors
}

function copySetCookies(from: Headers, to: Headers): void {
  const getSetCookie = (from as Headers & { getSetCookie?: () => Array<string> })
    .getSetCookie
  if (typeof getSetCookie === 'function') {
    for (const cookie of getSetCookie.call(from)) {
      to.append('set-cookie', cookie)
    }
    return
  }
  const single = from.get('set-cookie')
  if (single) {
    to.append('set-cookie', single)
  }
}

function translateAuthError(error: unknown): { status: 401 | 403 | 500; message: string } {
  const errObj = error as {
    statusCode?: number
    body?: { code?: string; message?: string }
    message?: string
  } | null

  const code = errObj?.body?.code ?? ''
  const rawMessage = (errObj?.body?.message ?? errObj?.message ?? '').toLowerCase()

  if (
    code === 'ACCOUNT_INACTIVE' ||
    rawMessage.includes('dinonaktifkan') ||
    errObj?.statusCode === 403
  ) {
    return {
      status: 403,
      message: 'Akun Anda dinonaktifkan. Hubungi pemilik toko.',
    }
  }

  if (
    code === 'INVALID_USERNAME_OR_PASSWORD' ||
    code === 'INVALID_EMAIL_OR_PASSWORD' ||
    code === 'USER_NOT_FOUND' ||
    code === 'INVALID_PASSWORD' ||
    errObj?.statusCode === 401 ||
    rawMessage.includes('invalid') ||
    rawMessage.includes('password') ||
    rawMessage.includes('credential')
  ) {
    return {
      status: 401,
      message: 'Username atau password salah.',
    }
  }

  return {
    status: 500,
    message: 'Gagal memproses login. Pastikan database sudah terhubung.',
  }
}

export const apiApp = new Hono<ApiEnv>().basePath('/api')

apiApp.use('*', verifySameOrigin())

function buildManifestShortName(appName: string): string {
  const cleaned = appName.trim() || 'Kasiar'
  if (cleaned.length <= 12) {
    return cleaned
  }
  const firstWord = cleaned.split(/\s+/)[0] ?? cleaned
  if (firstWord.length > 0 && firstWord.length <= 12) {
    return firstWord
  }
  return cleaned.slice(0, 12).trim()
}

// Konfigurasi publik non-sensitif (nama aplikasi dibaca dari tabel settings)
apiApp.get('/app-config', async (c) => {
  const appName = await getAppNameFromDb()
  return c.json({
    appName,
    databaseConfigured: isDatabaseConfigured(),
  })
})

// Web App Manifest dinamis mengikuti Nama Aplikasi dari tabel settings
apiApp.get('/manifest.webmanifest', async () => {
  const appName = await getAppNameFromDb()
  const manifest = {
    id: '/',
    name: appName,
    short_name: buildManifestShortName(appName),
    description:
      'Aplikasi web sederhana untuk mencatat barang masuk, penjualan kasir, dan utang pembeli toko sembako.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    lang: 'id',
    theme_color: '#ffffff',
    background_color: '#f8f9fb',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }

  return new Response(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  })
})

// Login dengan username dan password (tanpa cek kekuatan password sesuai PRD)
apiApp.post('/login', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json(
      {
        code: 'DATABASE_NOT_CONFIGURED',
        message:
          'Database belum dikonfigurasi. Lengkapi DATABASE_URL di file .env lalu jalankan migrasi dan seed terlebih dahulu.',
      },
      503,
    )
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data login tidak valid.' }, 400)
  }

  const parsed = v.safeParse(loginSchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali username dan password Anda.',
        fieldErrors: collectValidationErrors(parsed.issues),
      },
      400,
    )
  }

  try {
    const auth = getAuth()
    const result = await auth.api.signInUsername({
      body: {
        username: parsed.output.username.toLowerCase(),
        password: parsed.output.password,
      },
      headers: c.req.raw.headers,
      returnHeaders: true,
    })

    const outHeaders = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
    })
    if (result.headers) {
      copySetCookies(result.headers, outHeaders)
    }

    const setCookieValues = result.headers
      ? typeof (
          result.headers as Headers & { getSetCookie?: () => Array<string> }
        ).getSetCookie === 'function'
        ? (
            result.headers as Headers & { getSetCookie: () => Array<string> }
          ).getSetCookie()
        : result.headers.get('set-cookie')
          ? [result.headers.get('set-cookie') as string]
          : []
      : []

    const cookieHeader = setCookieValues
      .map((entry) => entry.split(';', 1)[0]?.trim())
      .filter((pair): pair is string => Boolean(pair))
      .join('; ')

    const activeSession = await getActiveSessionFromHeaders(
      cookieHeader
        ? new Headers({ cookie: cookieHeader })
        : c.req.raw.headers,
    )

    return new Response(
      JSON.stringify({
        ok: true,
        session: activeSession,
      }),
      {
        status: 200,
        headers: outHeaders,
      },
    )
  } catch (error) {
    const translated = translateAuthError(error)
    return c.json({ message: translated.message }, translated.status)
  }
})

// Logout
apiApp.post('/logout', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ ok: true })
  }

  try {
    const auth = getAuth()
    const result = await auth.api.signOut({
      headers: c.req.raw.headers,
      returnHeaders: true,
    })

    const outHeaders = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
    })
    if (result.headers) {
      copySetCookies(result.headers, outHeaders)
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: outHeaders,
    })
  } catch {
    return c.json({ ok: true })
  }
})

// Endpoint Better Auth dengan blokir pendaftaran mandiri & ganti password mandiri
apiApp.all('/auth/*', async (c) => {
  const pathname = new URL(c.req.url).pathname
  if (isBlockedAuthPath(pathname)) {
    return c.json(
      {
        code: 'FORBIDDEN',
        message:
          'Tindakan ini tidak tersedia. Pengelolaan akun dan password hanya dilakukan oleh pemilik toko.',
      },
      403,
    )
  }

  if (!isDatabaseConfigured()) {
    return c.json(
      {
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'Database belum dikonfigurasi.',
      },
      503,
    )
  }

  const auth = getAuth()
  return auth.handler(c.req.raw)
})

// Endpoint sesi aktif (wajib login)
apiApp.get('/me', requireAuth, (c) => {
  const session = getAuthSession(c)
  return c.json({ session })
})

// Endpoint verifikasi akses admin (wajib login + wajib admin di server)
apiApp.get('/admin/check', requireAuth, requireAdmin, (c) => {
  const session = getAuthSession(c)
  return c.json({
    ok: true,
    role: session.user.role,
    username: session.user.username,
  })
})

// Endpoint fitur operasional (kasir & admin, wajib login)
apiApp.route('/products', productsApi)
apiApp.route('/stock-entries', stockEntriesApi)
apiApp.route('/stock-alerts', stockAlertsApi)
apiApp.route('/customers', customersApi)
apiApp.route('/sales', salesApi)
apiApp.route('/debts', debtsApi)

// Endpoint khusus admin: manajemen akun kasir, pengaturan aplikasi, dan laporan
apiApp.route('/users', usersApi)
apiApp.route('/settings', settingsApi)
apiApp.route('/reports', reportsApi)

apiApp.notFound((c) => {
  return c.json({ message: 'Endpoint API tidak ditemukan.' }, 404)
})

apiApp.onError((err, c) => {
  const dbErr = extractDatabaseError(err)
  console.error('[API Error]', {
    method: c.req.method,
    path: c.req.path,
    message: err.message,
    dbCode: dbErr.code,
    dbMessage: dbErr.message,
    dbDetail: dbErr.detail,
    dbHint: dbErr.hint,
  })

  if (isSchemaOutdatedError(err)) {
    return c.json(
      {
        code: 'DB_SCHEMA_OUTDATED',
        message:
          'Struktur database belum sinkron dengan versi aplikasi terbaru. Pastikan migrasi database sudah dijalankan ke database aktif, lalu muat ulang halaman.',
      },
      503,
    )
  }

  if (isDatabaseConnectionError(err)) {
    return c.json(
      {
        code: 'DB_CONNECTION_ERROR',
        message:
          'Koneksi ke database sedang sibuk atau terputus sementara. Tunggu beberapa detik lalu coba lagi.',
      },
      503,
    )
  }

  return c.json(
    {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Terjadi gangguan pada server. Silakan coba lagi.',
    },
    500,
  )
})
