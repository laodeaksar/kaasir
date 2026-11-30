import {
  keepPreviousData,
  queryOptions,
  useQuery,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { BaseUnit, ProductType } from '@/lib/products'
import type {
  ReportDetailTab,
  ReportPeriodQuery,
  ReportType,
} from '@/validators/reports'

export const reportsKeys = {
  all: ['reports'] as const,
  summaries: () => [...reportsKeys.all, 'summary'] as const,
  summary: (period: ReportPeriodQuery) =>
    [...reportsKeys.summaries(), period] as const,
  details: () => [...reportsKeys.all, 'details'] as const,
  detail: (params: ReportDetailsParams) =>
    [...reportsKeys.details(), params] as const,
}

export interface DailySalesPoint {
  dateKey: string
  dayNumber: number
  totalSales: number
  transactionCount: number
}

export interface ReportSummaryData {
  period: {
    jenis: ReportType
    tanggal: string
    bulan: string
    label: string
    timezone: string
    timezoneLabel: string
    startIso: string
    endExclusiveIso: string
  }
  sales: {
    totalSales: number
    transactionCount: number
    paidTotal: number
    paidCount: number
    debtTotal: number
    debtCount: number
  }
  debts: {
    paymentsReceived: number
    paymentsCount: number
    currentRemainingDebt: number
    unpaidCustomersCount: number
  }
  stockIn: {
    entryCount: number
    uniqueProductsCount: number
  }
  dailySalesSeries: Array<DailySalesPoint>
}

export interface BestSellerRow {
  productId: string
  productName: string
  unit: ProductType
  baseUnit: BaseUnit
  totalQuantity: number
  totalBaseQuantity: number
  totalRevenue: number
  transactionCount: number
}

export interface StockInReportRow {
  productId: string
  productName: string
  unit: ProductType
  baseUnit: BaseUnit
  totalQuantity: number
  totalBaseQuantity: number
  entryCount: number
  lastEntryDate: string | null
}

export interface CurrentStockRow {
  productId: string
  productName: string
  unit: BaseUnit
  sellPrice: number
  stock: number
  updatedAt: string
}

export type ReportDetailsResponse =
  | {
      rincian: 'terlaris'
      data: Array<BestSellerRow>
      total: number
      page: number
      pageSize: number
    }
  | {
      rincian: 'barang_masuk'
      data: Array<StockInReportRow>
      total: number
      page: number
      pageSize: number
    }
  | {
      rincian: 'stok'
      data: Array<CurrentStockRow>
      total: number
      page: number
      pageSize: number
    }

export interface ReportDetailsParams {
  jenis: ReportType
  tanggal: string
  bulan: string
  rincian: ReportDetailTab
  q: string
  halaman: number
}

export const reportSummaryQueryOptions = (period: ReportPeriodQuery) =>
  queryOptions({
    queryKey: reportsKeys.summary(period),
    queryFn: async () => {
      const res = await apiClient.get<{ data: ReportSummaryData }>(
        '/api/reports/summary',
        {
          jenis: period.jenis,
          tanggal: period.tanggal,
          bulan: period.bulan,
        },
      )
      return res.data
    },
  })

export function useReportSummaryQuery(period: ReportPeriodQuery) {
  return useQuery(reportSummaryQueryOptions(period))
}

export const reportDetailsQueryOptions = (params: ReportDetailsParams) =>
  queryOptions({
    queryKey: reportsKeys.detail(params),
    queryFn: () =>
      apiClient.get<ReportDetailsResponse>('/api/reports/details', {
        jenis: params.jenis,
        tanggal: params.tanggal,
        bulan: params.bulan,
        rincian: params.rincian,
        q: params.q || undefined,
        halaman: params.halaman,
      }),
    placeholderData: keepPreviousData,
  })

export function useReportDetailsQuery(params: ReportDetailsParams) {
  return useQuery(reportDetailsQueryOptions(params))
}
