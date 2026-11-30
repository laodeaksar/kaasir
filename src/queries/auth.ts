import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import { getRootContextDataFn } from '@/lib/auth-server'
import type { RootContextData } from '@/lib/auth-server'
import type { ActiveSession } from '@/server/auth'
import type { LoginInput } from '@/validators/auth'

export const authKeys = {
  all: ['auth'] as const,
  rootContext: () => [...authKeys.all, 'root-context'] as const,
  session: () => [...authKeys.all, 'session'] as const,
  adminCheck: () => [...authKeys.all, 'admin-check'] as const,
}

export interface MeResponse {
  session: ActiveSession
}

export interface LoginResponse {
  ok: boolean
  session: ActiveSession | null
}

export interface AdminCheckResponse {
  ok: boolean
  role: 'admin' | 'kasir'
  username: string
}

export const rootContextQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.rootContext(),
    queryFn: (): Promise<RootContextData> => getRootContextDataFn(),
    staleTime: 60_000,
  })

export const sessionQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.session(),
    queryFn: async (): Promise<ActiveSession | null> => {
      try {
        const res = await apiClient.get<MeResponse>('/api/me')
        return res.session
      } catch {
        return null
      }
    },
    staleTime: 60_000,
  })

export const adminCheckQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.adminCheck(),
    queryFn: () => apiClient.get<AdminCheckResponse>('/api/admin/check'),
    retry: false,
  })

export function useSessionQuery() {
  return useQuery(sessionQueryOptions())
}

export function useAdminCheckQuery(enabled = true) {
  return useQuery({
    ...adminCheckQueryOptions(),
    enabled,
  })
}

export function useLoginMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: LoginInput) =>
      apiClient.post<LoginResponse>('/api/login', input),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: authKeys.rootContext() })
      await queryClient.invalidateQueries({ queryKey: authKeys.all })
    },
  })
}

export function useLogoutMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => apiClient.post<{ ok: boolean }>('/api/logout'),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: authKeys.rootContext() })
      queryClient.setQueryData(authKeys.session(), null)
      await queryClient.invalidateQueries({ queryKey: authKeys.all })
    },
  })
}
