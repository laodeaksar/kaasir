import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { RootContextData } from '@/lib/auth-server'
import type { UpdateSettingsInput } from '@/validators/settings'
import { authKeys } from './auth'
import { productsKeys } from './products'
import { stockAlertsKeys } from './stock-alerts'

export const settingsKeys = {
  all: ['settings'] as const,
  publicConfig: () => [...settingsKeys.all, 'public-config'] as const,
  admin: () => [...settingsKeys.all, 'admin'] as const,
}

export interface PublicAppConfig {
  appName: string
  databaseConfigured: boolean
}

export interface AdminSettingsData {
  appName: string
  maxCashiers: number
  lowStockThresholdPcs: number
  lowStockThresholdButir: number
  lowStockThresholdKg: number
  activeCashiers: number
  updatedAt: string | null
}

interface AdminSettingsResponse {
  data: AdminSettingsData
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

export const adminSettingsQueryOptions = () =>
  queryOptions({
    queryKey: settingsKeys.admin(),
    queryFn: () => apiClient.get<AdminSettingsResponse>('/api/settings'),
    select: (res) => res.data,
  })

export function useAdminSettingsQuery() {
  return useQuery(adminSettingsQueryOptions())
}

export function useUpdateSettingsMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: UpdateSettingsInput) =>
      apiClient.patch<AdminSettingsResponse>('/api/settings', payload),
    onSuccess: async (res) => {
      queryClient.setQueryData(settingsKeys.admin(), res)
      queryClient.setQueryData<RootContextData>(
        authKeys.rootContext(),
        (prev) => (prev ? { ...prev, appName: res.data.appName } : prev),
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: settingsKeys.all }),
        queryClient.invalidateQueries({ queryKey: authKeys.rootContext() }),
        queryClient.invalidateQueries({ queryKey: ['users'] }),
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}
