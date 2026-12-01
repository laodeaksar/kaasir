import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { BaseUnit, ProductType } from '@/lib/products'
import type { StockAlertStatus } from '@/lib/stock-alerts'
import type {
  CreateProductInput,
  ProductNameFormOutput,
  ProductsListSearch,
  UpdateProductInput,
} from '@/validators/products'
import { stockAlertsKeys } from './stock-alerts'
import { stockEntriesKeys } from './stock-entries'

export const productsKeys = {
  all: ['products'] as const,
  lists: () => [...productsKeys.all, 'list'] as const,
  list: (params: ProductsListSearch) => [...productsKeys.lists(), params] as const,
  options: () => [...productsKeys.all, 'options'] as const,
  names: () => [...productsKeys.all, 'names'] as const,
}

export interface ProductOption {
  id: string
  productNameId: string
  productName: string
  label: string
  type: ProductType
  contentSize: number
  baseUnit: BaseUnit
  sellPrice: number
  stock: number
  isActive: boolean
}

export interface ProductItem {
  id: string
  productNameId: string
  productName: string
  label: string
  type: ProductType
  contentSize: number
  baseUnit: BaseUnit
  sellPrice: number
  stock: number
  lowStockThreshold: number | null
  effectiveLowStockThreshold: number
  stockStatus: StockAlertStatus
  isActive: boolean
  hasHistory: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductNameKarungVariant {
  id: string
  size: number
  sellPrice: number
  label: string
}

export interface ProductNameItem {
  id: string
  name: string
  baseUnit: BaseUnit
  stock: number
  lowStockThreshold: number | null
  productCount: number
  activeProductCount: number
  inactiveProductCount: number
  existingKarungSizes: Array<number>
  karungProducts: Array<ProductNameKarungVariant>
  createdAt: string
  updatedAt: string
}

export interface ProductsListResponse {
  data: Array<ProductItem>
  total: number
  page: number
  pageSize: number
}

export interface CreateProductResponse {
  data: {
    productNameId: string
    productName: string
    baseUnit: BaseUnit
    stock: number
    createdCount: number
    totalBaseQuantityAdded: number
    products: Array<{
      id: string
      label: string
      type: ProductType
      contentSize: number
      sellPrice: number
      initialStock: number
      baseQuantityAdded: number
    }>
  }
}

export interface UpdateProductResponse {
  data: ProductItem
}

export interface DeleteProductResponse {
  ok: true
  id: string
  label: string
}

export const productsListQueryOptions = (params: ProductsListSearch) =>
  queryOptions({
    queryKey: productsKeys.list(params),
    queryFn: () =>
      apiClient.get<ProductsListResponse>('/api/products', {
        q: params.q || undefined,
        halaman: params.halaman,
        status: params.status !== 'semua' ? params.status : undefined,
        stok: params.stok !== 'semua' ? params.stok : undefined,
      }),
    placeholderData: keepPreviousData,
  })

export function useProductsListQuery(params: ProductsListSearch) {
  return useQuery(productsListQueryOptions(params))
}

export const productOptionsQueryOptions = () =>
  queryOptions({
    queryKey: productsKeys.options(),
    queryFn: async () => {
      const res = await apiClient.get<{ data: Array<ProductOption> }>(
        '/api/products/options',
      )
      return res.data
    },
  })

export function useProductOptionsQuery() {
  return useQuery(productOptionsQueryOptions())
}

export const productNamesQueryOptions = () =>
  queryOptions({
    queryKey: productsKeys.names(),
    queryFn: async () => {
      const res = await apiClient.get<{ data: Array<ProductNameItem> }>(
        '/api/products/names',
      )
      return res.data
    },
  })

export function useProductNamesQuery() {
  return useQuery(productNamesQueryOptions())
}

export function useCreateProductMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateProductInput) =>
      apiClient.post<CreateProductResponse>('/api/products', payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockEntriesKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}

export function useUpdateProductMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: UpdateProductInput
    }) => apiClient.patch<UpdateProductResponse>(`/api/products/${id}`, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}

export function useToggleProductStatusMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.patch<{ data: { id: string; isActive: boolean } }>(
        `/api/products/${id}/status`,
        { isActive },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}

export function useDeleteProductMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) =>
      apiClient.delete<DeleteProductResponse>(`/api/products/${id}`),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}

export function useRenameProductNameMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: ProductNameFormOutput
    }) =>
      apiClient.patch<{
        data: { id: string; name: string; baseUnit: BaseUnit; stock: number }
      }>(`/api/products/names/${id}`, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockEntriesKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}

export function useToggleProductNameStatusMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiClient.patch<{
        data: {
          id: string
          name: string
          isActive: boolean
          updatedCount: number
        }
      }>(`/api/products/names/${id}/status`, { isActive }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}

export function useDeleteProductNameMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) =>
      apiClient.delete<{ ok: true; id: string; name: string }>(
        `/api/products/names/${id}`,
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productsKeys.all }),
        queryClient.invalidateQueries({ queryKey: stockAlertsKeys.all }),
      ])
    },
  })
}
