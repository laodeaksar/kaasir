import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { BaseUnit, ProductType } from '@/lib/products'
import type { DebtStatusFilter } from '@/validators/debts'
import type { PaymentStatus } from '@/validators/sales'
import { reportsKeys } from './reports'

export const debtsKeys = {
  all: ['debts'] as const,
  lists: () => [...debtsKeys.all, 'list'] as const,
  list: (params: { q: string; halaman: number; status: DebtStatusFilter }) =>
    [...debtsKeys.lists(), params] as const,
  unpaidOptions: () => [...debtsKeys.all, 'unpaid-options'] as const,
  details: () => [...debtsKeys.all, 'detail'] as const,
  detail: (customerId: string) => [...debtsKeys.details(), customerId] as const,
}

export type DebtCustomerStatus = 'belum_lunas' | 'lunas'

export interface DebtSummaryRow {
  customerId: string
  customerName: string
  customerPhone: string | null
  totalDebt: number
  totalPaid: number
  remainingDebt: number
  status: DebtCustomerStatus
  debtSalesCount: number
  lastSaleDate: string | null
  lastPaymentDate: string | null
}

export interface DebtsListResponse {
  data: Array<DebtSummaryRow>
  total: number
  page: number
  pageSize: number
  summary: {
    unpaidCustomersCount: number
    totalRemainingDebt: number
  }
}

export interface UnpaidCustomerOption {
  customerId: string
  customerName: string
  customerPhone: string | null
  remainingDebt: number
}

export interface DebtSaleItemDetail {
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

export interface DebtSaleRecord {
  id: string
  saleDate: string
  total: number
  paidAmount: number
  paymentStatus: PaymentStatus
  createdByName: string
  items: Array<DebtSaleItemDetail>
}

export interface DebtPaymentRecord {
  id: string
  amount: number
  paymentDate: string
  createdByName: string
  isInitialPayment: boolean
}

export interface CustomerDebtDetail {
  customer: {
    id: string
    name: string
    phone: string | null
  }
  totalDebt: number
  totalPaid: number
  remainingDebt: number
  status: DebtCustomerStatus
  sales: Array<DebtSaleRecord>
  payments: Array<DebtPaymentRecord>
}

export interface CreateDebtPaymentResponse {
  data: {
    payment: {
      id: string
      amount: number
      paymentDate: string
    }
    customerId: string
    customerName: string
    totalDebt: number
    totalPaid: number
    remainingDebt: number
    status: DebtCustomerStatus
  }
}

export const debtsListQueryOptions = (params: {
  q: string
  halaman: number
  status: DebtStatusFilter
}) =>
  queryOptions({
    queryKey: debtsKeys.list(params),
    queryFn: () =>
      apiClient.get<DebtsListResponse>('/api/debts', {
        q: params.q || undefined,
        halaman: params.halaman,
        status: params.status,
      }),
    placeholderData: keepPreviousData,
  })

export function useDebtsListQuery(params: {
  q: string
  halaman: number
  status: DebtStatusFilter
}) {
  return useQuery(debtsListQueryOptions(params))
}

export const unpaidCustomersQueryOptions = () =>
  queryOptions({
    queryKey: debtsKeys.unpaidOptions(),
    queryFn: async () => {
      const res = await apiClient.get<{ data: Array<UnpaidCustomerOption> }>(
        '/api/debts/unpaid-options',
      )
      return res.data
    },
  })

export function useUnpaidCustomersQuery(enabled = true) {
  return useQuery({
    ...unpaidCustomersQueryOptions(),
    enabled,
  })
}

export const customerDebtDetailQueryOptions = (customerId: string) =>
  queryOptions({
    queryKey: debtsKeys.detail(customerId),
    queryFn: async () => {
      const res = await apiClient.get<{ data: CustomerDebtDetail }>(
        `/api/debts/${encodeURIComponent(customerId)}`,
      )
      return res.data
    },
    enabled: customerId.length > 0,
  })

export function useCustomerDebtDetailQuery(customerId: string) {
  return useQuery(customerDebtDetailQueryOptions(customerId))
}

export function useCreateDebtPaymentMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: { customerId: string; amount: number }) =>
      apiClient.post<CreateDebtPaymentResponse>(
        `/api/debts/${encodeURIComponent(payload.customerId)}/payments`,
        { amount: payload.amount },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: debtsKeys.all }),
        queryClient.invalidateQueries({ queryKey: reportsKeys.all }),
      ])
    },
  })
}
