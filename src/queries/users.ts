import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type {
  CreateCashierInput,
  ToggleCashierStatusInput,
  UpdateCashierInput,
  UsersListSearch,
} from '@/validators/users'
import { settingsKeys } from './settings'

export const usersKeys = {
  all: ['users'] as const,
  lists: () => [...usersKeys.all, 'list'] as const,
  list: (params: UsersListSearch) => [...usersKeys.lists(), params] as const,
}

export interface CashierItem {
  id: string
  username: string
  displayUsername: string
  name: string
  role: 'admin' | 'kasir'
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface UsersListResponse {
  data: Array<CashierItem>
  total: number
  page: number
  pageSize: number
  summary: {
    activeCashiers: number
    maxCashiers: number
  }
}

export interface CashierMutationResponse {
  data: CashierItem
}

export const usersListQueryOptions = (params: UsersListSearch) =>
  queryOptions({
    queryKey: usersKeys.list(params),
    queryFn: () =>
      apiClient.get<UsersListResponse>('/api/users', {
        q: params.q || undefined,
        halaman: params.halaman,
        status: params.status,
      }),
    placeholderData: keepPreviousData,
  })

export function useUsersListQuery(params: UsersListSearch) {
  return useQuery(usersListQueryOptions(params))
}

export function useCreateCashierMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateCashierInput) =>
      apiClient.post<CashierMutationResponse>('/api/users', payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
        queryClient.invalidateQueries({ queryKey: settingsKeys.all }),
      ])
    },
  })
}

export function useUpdateCashierMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: UpdateCashierInput
    }) => apiClient.patch<CashierMutationResponse>(`/api/users/${id}`, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
        queryClient.invalidateQueries({ queryKey: settingsKeys.all }),
      ])
    },
  })
}

export function useToggleCashierStatusMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      isActive,
    }: { id: string } & ToggleCashierStatusInput) =>
      apiClient.patch<CashierMutationResponse>(`/api/users/${id}/status`, {
        isActive,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
        queryClient.invalidateQueries({ queryKey: settingsKeys.all }),
      ])
    },
  })
}
