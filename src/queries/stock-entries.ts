import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { BaseUnit, ProductType } from '@/lib/products'
import type {
  CreateStockEntryInput,
  StockEntriesListSearch,
} from '@/validators/stock-entries'
import { productsKeys } from './products'
import { stockAlertsKeys } from './stock-alerts'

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
  productLabel: string
  productType: ProductType
  baseUnit: BaseUnit
  quantity: number
  contentSize: number
  baseQuantity: number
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

export interface CreatedStockEntryResponse {
  data: {
    mode: 'single' | 'karung'
    entriesCount: number
    productName: string
    productLabel?: string
    baseUnit: BaseUnit
    totalBaseQuantity: number
    newStock: number
    entryDate: string
    createdByName: string
  }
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
    mutationFn: (payload: CreateStockEntryInput) =>
      apiClient.post<CreatedStockEntryResponse>('/api/stock-entries', payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: stockEntriesKeys.all }),
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}
