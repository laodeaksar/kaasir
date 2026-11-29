import type { Context, MiddlewareHandler } from 'hono'
import { getActiveSessionFromHeaders } from '@/server/auth'
import type { ActiveSession } from '@/server/auth'

export interface ApiEnv {
  Variables: {
    session: ActiveSession
  }
}

export function verifySameOrigin(): MiddlewareHandler {
  return async (c, next) => {
    const method = c.req.method.toUpperCase()
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next()
    }

    const origin = c.req.header('origin')
    if (!origin) {
      return next()
    }

    const forwardedHost = c.req.header('x-forwarded-host')
    const host = forwardedHost || c.req.header('host')
    if (!host) {
      return next()
    }

    try {
      const originHost = new URL(origin).host
      if (originHost !== host) {
        return c.json(
          { message: 'Permintaan ditolak karena asal permintaan tidak sesuai.' },
          403,
        )
      }
    } catch {
      return c.json(
        { message: 'Permintaan ditolak karena asal permintaan tidak valid.' },
        403,
      )
    }

    return next()
  }
}

export const requireAuth: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const session = await getActiveSessionFromHeaders(c.req.raw.headers)
  if (!session) {
    return c.json(
      {
        code: 'UNAUTHORIZED',
        message: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.',
      },
      401,
    )
  }

  c.set('session', session)
  return next()
}

export const requireAdmin: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const session = c.get('session')
  if (!session) {
    return c.json(
      {
        code: 'UNAUTHORIZED',
        message: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.',
      },
      401,
    )
  }

  if (session.user.role !== 'admin') {
    return c.json(
      {
        code: 'FORBIDDEN',
        message: 'Akses ditolak. Fitur ini hanya untuk admin (pemilik toko).',
      },
      403,
    )
  }

  return next()
}

export function getAuthSession(c: Context<ApiEnv>): ActiveSession {
  return c.get('session')
}
