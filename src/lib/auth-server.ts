import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { getActiveSessionFromHeaders, getAppNameFromDb } from '@/server/auth'
import type { ActiveSession } from '@/server/auth'
import { isDatabaseConfigured } from '@/server/db'

export interface RootContextData {
  session: ActiveSession | null
  appName: string
  databaseConfigured: boolean
}

export const getRootContextDataFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<RootContextData> => {
    const rawHeaders = getRequestHeaders()
    const headers =
      rawHeaders instanceof Headers ? new Headers(rawHeaders) : new Headers()

    if (
      !(rawHeaders instanceof Headers) &&
      rawHeaders &&
      typeof rawHeaders === 'object'
    ) {
      for (const [key, value] of Object.entries(rawHeaders)) {
        if (typeof value === 'string') {
          headers.set(key, value)
        } else if (Array.isArray(value)) {
          for (const item of value) {
            if (typeof item === 'string') {
              headers.append(key, item)
            }
          }
        }
      }
    }

    const [session, appName] = await Promise.all([
      getActiveSessionFromHeaders(headers),
      getAppNameFromDb(),
    ])

    return {
      session,
      appName,
      databaseConfigured: isDatabaseConfigured(),
    }
  },
)
