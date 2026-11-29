import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type {
  ProductFormOutput,
  ProductUnit,
  ProductsListSearch,
} from '@/validators/products'

export const productsKeys = {
  all: ['products'] as const,
  lists: () => [...productsKeys.all, 'list'] as const,
  list: (params: ProductsListSearch) => [...productsKeys.lists(), params] as const,
  options: () => [...productsKeys.all, 'options'] as const,
}

export interface ProductOption {
  id: string
  name: string
  unit: ProductUnit
  sellPrice: number
  stock: number
}

export interface ProductItem {
  id: string
  name: string
  unit: ProductUnit
  sellPrice: number
  stock: number
  createdAt: string
  updatedAt: string
}

export interface ProductsListResponse {
  data: Array<ProductItem>
  total: number
  page: number
  pageSize: number
}

export interface ProductMutationResponse {
  data: ProductItem
}

export interface DeleteProductResponse {
  ok: true
  id: string
  name: string
}

export const productsListQueryOptions = (params: ProductsListSearch) =>
  queryOptions({
    queryKey: productsKeys.list(params),
    queryFn: () =>
      apiClient.get<ProductsListResponse>('/api/products', {
        q: params.q || undefined,
        halaman: params.halaman,
      }),
    placeholderData: keepPreviousData,
  })

export function useProductsListQuery(params: ProductsListSearch) {
  return useQuery(productsListQueryOptions(params))
}

export const productOptionsQueryOptions = () =>
  queryOptions({
    queryKey: productsKeys.options(),
    queryFn: () =>
      apiClient.get<{ data: Array<ProductOption> }>('/api/products/options'),
    select: (res) => res.data,
  })

export function useProductOptionsQuery() {
  return useQuery(productOptionsQueryOptions())
}

export function useCreateProductMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: ProductFormOutput) =>
      apiClient.post<ProductMutationResponse>('/api/products', payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: productsKeys.all })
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
      payload: ProductFormOutput
    }) => apiClient.patch<ProductMutationResponse>(`/api/products/${id}`, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: productsKeys.all })
    },
  })
}

export function useDeleteProductMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) =>
      apiClient.delete<DeleteProductResponse>(`/api/products/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: productsKeys.all })
    },
  })
}
