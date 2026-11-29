import type { QueryClient } from '@tanstack/react-query'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  redirect,
  useNavigate,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { ThemeProvider } from '@/components/atoms/ThemeProvider'
import { AppLayout } from '@/components/templates/AppLayout'
import { getRootContextDataFn } from '@/lib/auth-server'
import { THEME_INIT_SCRIPT } from '@/lib/theme'
import { useLogoutMutation } from '@/queries/auth'
import { useAppConfigQuery } from '@/queries/settings'
import type { ActiveSession } from '@/server/auth'
import appCss from '@/styles/app.css?url'

export interface RouterContext {
  queryClient: QueryClient
  session: ActiveSession | null
  appName: string
  databaseConfigured: boolean
}

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ location }) => {
    const data = await getRootContextDataFn()
    const isLoginRoute = location.pathname === '/login'
    const isDevShowcaseRoute =
      import.meta.env.DEV && location.pathname === '/uji-komponen'

    if (!data.session && !isLoginRoute && !isDevShowcaseRoute) {
      throw redirect({ to: '/login' })
    }

    if (data.session && isLoginRoute) {
      throw redirect({ to: '/' })
    }

    return data
  },
  head: ({ match }) => {
    const appName = match.context.appName || 'Kasiar'
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: `${appName} — Pencatatan Stok Sembako` },
        {
          name: 'description',
          content:
            'Aplikasi web sederhana untuk mencatat barang masuk, penjualan kasir, dan utang pembeli toko sembako.',
        },
      ],
      links: [
        { rel: 'stylesheet', href: appCss },
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        {
          rel: 'preconnect',
          href: 'https://fonts.gstatic.com',
          crossOrigin: 'anonymous',
        },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
        },
      ],
    }
  },
  component: RootDocument,
})

function RootDocument() {
  const context = Route.useRouteContext()
  const router = useRouter()
  const navigate = useNavigate()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const logoutMutation = useLogoutMutation()
  const appConfigQuery = useAppConfigQuery()

  const appName = appConfigQuery.data?.appName || context.appName
  const session = context.session
  const isLoginRoute = pathname === '/login'

  const handleLogout = async () => {
    await logoutMutation.mutateAsync()
    await router.invalidate()
    await navigate({ to: '/login' })
  }

  return (
    <html lang="id" data-theme="light" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>
          {isLoginRoute ? (
            <Outlet />
          ) : (
            <AppLayout
              appName={appName}
              user={session?.user ?? null}
              showAdminSection={session?.user.role === 'admin'}
              onLogout={session ? () => void handleLogout() : undefined}
              isLoggingOut={logoutMutation.isPending}
            >
              <Outlet />
            </AppLayout>
          )}
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  )
}
