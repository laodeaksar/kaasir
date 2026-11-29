import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { ProductUnit } from '@/validators/products'
import type {
  CreateStockEntryOutput,
  StockEntriesListSearch,
} from '@/validators/stock-entries'
import { productsKeys } from './products'

export const stockEntriesKeys = {
  all: ['stock-entries'] as const,
  lists: () => [...stockEntriesKeys.all, 'list'] as const,
  list: (params: StockEntriesListSearch) =>
    [...stockEntriesKeys.lists(), params] as const,
}

export interface StockEntryItem {
  id: string
  productId: string
  productName: string
  productUnit: ProductUnit
  quantity: number
  entryDate: string
  createdByName: string
  createdAt: string
}

export interface StockEntriesListResponse {
  data: Array<StockEntryItem>
  total: number
  page: number
  pageSize: number
}

export interface CreatedStockEntry extends StockEntryItem {
  newStock: number
}

export interface CreateStockEntryResponse {
  data: CreatedStockEntry
}

export const stockEntriesListQueryOptions = (params: StockEntriesListSearch) =>
  queryOptions({
    queryKey: stockEntriesKeys.list(params),
    queryFn: () =>
      apiClient.get<StockEntriesListResponse>('/api/stock-entries', {
        q: params.q || undefined,
        halaman: params.halaman,
      }),
    placeholderData: keepPreviousData,
  })

export function useStockEntriesListQuery(params: StockEntriesListSearch) {
  return useQuery(stockEntriesListQueryOptions(params))
}

export function useCreateStockEntryMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateStockEntryOutput) =>
      apiClient.post<CreateStockEntryResponse>('/api/stock-entries', payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: stockEntriesKeys.all }),
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
      ])
    },
  })
}
