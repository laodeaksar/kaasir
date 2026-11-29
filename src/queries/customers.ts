import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import type { CreateCustomerOutput } from '@/validators/customers'

export const customersKeys = {
  all: ['customers'] as const,
  options: () => [...customersKeys.all, 'options'] as const,
}

export interface CustomerOption {
  id: string
  name: string
  phone: string | null
  createdAt: string
}

interface CustomersListResponse {
  data: Array<CustomerOption>
}

interface CreateCustomerResponse {
  data: CustomerOption
}

export const customerOptionsQueryOptions = () =>
  queryOptions({
    queryKey: customersKeys.options(),
    queryFn: () => apiClient.get<CustomersListResponse>('/api/customers'),
    select: (res) => res.data,
  })

export function useCustomerOptionsQuery(enabled = true) {
  return useQuery({
    ...customerOptionsQueryOptions(),
    enabled,
  })
}

export function useCreateCustomerMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateCustomerOutput) =>
      apiClient.post<CreateCustomerResponse>('/api/customers', payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: customersKeys.all })
    },
  })
}
