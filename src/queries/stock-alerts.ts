import { queryOptions, useQuery } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { BaseUnit } from '@/lib/products'
import type { GlobalLowStockThresholds } from '@/lib/stock-alerts'

export const stockAlertsKeys = {
  all: ['stock-alerts'] as const,
  summary: () => [...stockAlertsKeys.all, 'summary'] as const,
}

export interface StockAlertItem {
  productNameId: string
  name: string
  baseUnit: BaseUnit
  stock: number
  lowStockThreshold: number | null
  effectiveThreshold: number
  status: 'habis' | 'hampir_habis'
}

export interface StockAlertsSummary {
  totalAlertCount: number
  outOfStockCount: number
  lowStockCount: number
  previewLimit: number
  items: Array<StockAlertItem>
  globalThresholds: GlobalLowStockThresholds
}

interface StockAlertsSummaryResponse {
  data: StockAlertsSummary
}

export const stockAlertsSummaryQueryOptions = () =>
  queryOptions({
    queryKey: stockAlertsKeys.summary(),
    queryFn: async () => {
      const res = await apiClient.get<StockAlertsSummaryResponse>(
        '/api/stock-alerts/summary',
      )
      return res.data
    },
    staleTime: 30_000,
  })

export function useStockAlertsSummaryQuery(enabled = true) {
  return useQuery({
    ...stockAlertsSummaryQueryOptions(),
    enabled,
  })
}
