import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { isApiError } from './api-client'

export interface CreateQueryClientOptions {
  onUnauthorized?: () => void
}

export function createQueryClient(
  options: CreateQueryClientOptions = {},
): QueryClient {
  let handlingAuthError = false

  const onAuthError = (error: unknown) => {
    if (!isApiError(error) || error.status !== 401) {
      return
    }
    if (typeof window === 'undefined') {
      return
    }
    if (window.location.pathname === '/login' || handlingAuthError) {
      return
    }

    handlingAuthError = true

    queueMicrotask(() => {
      queryClient.clear()
      if (options.onUnauthorized) {
        options.onUnauthorized()
      } else {
        window.location.replace('/login')
      }
    })

    window.setTimeout(() => {
      handlingAuthError = false
    }, 1_000)
  }

  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: onAuthError,
    }),
    mutationCache: new MutationCache({
      onError: onAuthError,
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (isApiError(error) && error.status >= 400 && error.status < 500) {
            return false
          }
          return failureCount < 2
        },
      },
      mutations: {
        retry: false,
      },
    },
  })

  return queryClient
}
