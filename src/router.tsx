import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { createQueryClient } from '@/lib/query-client'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  let navigateToLogin: (() => void) | undefined

  const queryClient = createQueryClient({
    onUnauthorized: () => {
      if (navigateToLogin) {
        navigateToLogin()
        return
      }
      window.location.replace('/login')
    },
  })

  const router = createRouter({
    routeTree,
    context: {
      queryClient,
      session: null,
      appName: '',
      databaseConfigured: false,
    },
    defaultPreload: 'intent',
    scrollRestoration: true,
  })

  navigateToLogin = () => {
    void router.navigate({ to: '/login', replace: true })
  }

  setupRouterSsrQueryIntegration({
    router,
    queryClient,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
