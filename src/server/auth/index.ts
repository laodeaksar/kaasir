import crypto from 'node:crypto'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { username } from 'better-auth/plugins'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { eq } from 'drizzle-orm'
import { getDb, isDatabaseConfigured } from '@/server/db'
import * as schema from '@/server/db/schema'
import type { UserRole } from '@/server/db/schema'

export interface SessionUser {
  id: string
  username: string
  name: string
  role: UserRole
  isActive: boolean
}

export interface ActiveSession {
  sessionId: string
  expiresAt: string
  user: SessionUser
}

const fallbackEphemeralSecret = crypto.randomBytes(32).toString('hex')

function resolveAuthSecret(): string {
  const envSecret = process.env.BETTER_AUTH_SECRET?.trim()
  if (envSecret && envSecret.length >= 16) {
    return envSecret
  }
  return fallbackEphemeralSecret
}

function normalizeOriginUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) {
    return null
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`
  try {
    return new URL(withProtocol).origin
  } catch {
    return null
  }
}

function resolveBaseUrl(): string {
  return (
    normalizeOriginUrl(process.env.BETTER_AUTH_URL) ||
    normalizeOriginUrl(process.env.APP_URL) ||
    normalizeOriginUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
    normalizeOriginUrl(process.env.VERCEL_URL) ||
    'http://localhost:3000'
  )
}

function resolveTrustedOrigins(): Array<string> {
  const origins = new Set<string>(['http://localhost:3000'])
  for (const candidate of [
    process.env.BETTER_AUTH_URL,
    process.env.APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ]) {
    const origin = normalizeOriginUrl(candidate)
    if (origin) {
      origins.add(origin)
    }
  }
  return Array.from(origins)
}

type AuthInstance = ReturnType<typeof createAuthInstance>

let cachedAuth: AuthInstance | null = null

function createAuthInstance() {
  const db = getDb()
  const baseURL = resolveBaseUrl()
  const isHttps = baseURL.startsWith('https://')

  return betterAuth({
    secret: resolveAuthSecret(),
    baseURL,
    trustedOrigins: resolveTrustedOrigins(),
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: false,
      minPasswordLength: 1,
    },
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: true,
          defaultValue: 'kasir',
          input: false,
        },
        isActive: {
          type: 'boolean',
          required: true,
          defaultValue: true,
          input: false,
        },
      },
    },
    advanced: {
      useSecureCookies: isHttps,
      defaultCookieAttributes: isHttps
        ? {
            httpOnly: true,
            secure: true,
            sameSite: 'none',
            partitioned: true,
          }
        : {
            httpOnly: true,
            sameSite: 'lax',
          },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (sessionData) => {
            const rows = await db
              .select({
                id: schema.user.id,
                isActive: schema.user.isActive,
              })
              .from(schema.user)
              .where(eq(schema.user.id, sessionData.userId))
              .limit(1)

            const found = rows[0]
            if (!found || !found.isActive) {
              throw new APIError('FORBIDDEN', {
                code: 'ACCOUNT_INACTIVE',
                message: 'Akun Anda dinonaktifkan. Hubungi pemilik toko.',
              })
            }
            return { data: sessionData }
          },
        },
      },
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 30,
      }),
      tanstackStartCookies(),
    ],
  })
}

export function getAuth(): AuthInstance {
  if (!cachedAuth) {
    cachedAuth = createAuthInstance()
  }
  return cachedAuth
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  if (!isDatabaseConfigured()) {
    return
  }
  const db = getDb()
  await db.delete(schema.session).where(eq(schema.session.userId, userId))
}

export async function getActiveSessionFromHeaders(
  headers: Headers,
): Promise<ActiveSession | null> {
  if (!isDatabaseConfigured()) {
    return null
  }
  try {
    const auth = getAuth()
    const result = await auth.api.getSession({ headers })
    if (!result?.session || !result?.user) {
      return null
    }

    const db = getDb()
    const rows = await db
      .select({
        id: schema.user.id,
        username: schema.user.username,
        name: schema.user.name,
        role: schema.user.role,
        isActive: schema.user.isActive,
      })
      .from(schema.user)
      .where(eq(schema.user.id, result.user.id))
      .limit(1)

    const dbUser = rows[0]
    if (!dbUser || !dbUser.isActive) {
      await revokeAllUserSessions(result.user.id)
      return null
    }

    return {
      sessionId: result.session.id,
      expiresAt:
        result.session.expiresAt instanceof Date
          ? result.session.expiresAt.toISOString()
          : String(result.session.expiresAt),
      user: {
        id: dbUser.id,
        username: dbUser.username,
        name: dbUser.name,
        role: dbUser.role,
        isActive: dbUser.isActive,
      },
    }
  } catch {
    return null
  }
}

export async function getAppNameFromDb(): Promise<string> {
  if (!isDatabaseConfigured()) {
    return 'Kasiar'
  }
  try {
    const db = getDb()
    const rows = await db
      .select({ appName: schema.settings.appName })
      .from(schema.settings)
      .where(eq(schema.settings.id, 1))
      .limit(1)
    const name = rows[0]?.appName?.trim()
    return name && name.length > 0 ? name : 'Kasiar'
  } catch {
    return 'Kasiar'
  }
}
