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
  CreateSaleOutput,
  PaymentStatus,
  SalesListSearch,
} from '@/validators/sales'
import { debtsKeys } from './debts'
import { productsKeys } from './products'
import { reportsKeys } from './reports'
import { stockAlertsKeys } from './stock-alerts'

export const salesKeys = {
  all: ['sales'] as const,
  lists: () => [...salesKeys.all, 'list'] as const,
  list: (params: SalesListSearch) => [...salesKeys.lists(), params] as const,
}

export interface SaleHistoryLineItem {
  productLabel: string
  productName: string
  productType: ProductType
  contentSize: number
  baseUnit: BaseUnit
  quantity: number
  baseQuantity: number
  unitPrice: number
  subtotal: number
}

export interface SaleHistoryItem {
  id: string
  saleDate: string
  total: number
  paidAmount: number
  remainingDebt: number
  paymentStatus: PaymentStatus
  customerId: string | null
  customerName: string | null
  createdByName: string
  items: Array<SaleHistoryLineItem>
}

export interface SalesListResponse {
  data: Array<SaleHistoryItem>
  total: number
  page: number
  pageSize: number
}

export interface CreatedSaleResponse {
  data: {
    id: string
    saleDate: string
    total: number
    paidAmount: number
    remainingDebt: number
    paymentStatus: PaymentStatus
    customerName: string | null
    itemsCount: number
  }
}

export const salesListQueryOptions = (params: SalesListSearch) =>
  queryOptions({
    queryKey: salesKeys.list(params),
    queryFn: () =>
      apiClient.get<SalesListResponse>('/api/sales', {
        halaman: params.halaman,
      }),
    placeholderData: keepPreviousData,
  })

export function useSalesListQuery(params: SalesListSearch) {
  return useQuery(salesListQueryOptions(params))
}

export function useCreateSaleMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateSaleOutput) =>
      apiClient.post<CreatedSaleResponse>('/api/sales', payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: salesKeys.all }),
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: debtsKeys.all }),
        queryClient.invalidateQueries({ queryKey: reportsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}
