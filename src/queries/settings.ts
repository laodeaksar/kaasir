import { queryOptions, useQuery } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'

export const settingsKeys = {
  all: ['settings'] as const,
  publicConfig: () => [...settingsKeys.all, 'public-config'] as const,
}

export interface PublicAppConfig {
  appName: string
  databaseConfigured: boolean
}

export const appConfigQueryOptions = () =>
  queryOptions({
    queryKey: settingsKeys.publicConfig(),
    queryFn: () => apiClient.get<PublicAppConfig>('/api/app-config'),
    staleTime: 60_000,
  })

export function useAppConfigQuery() {
  return useQuery(appConfigQueryOptions())
}
