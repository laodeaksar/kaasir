import { useEffect } from 'react'
import type { ReactNode } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  redirect,
  useNavigate,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { AlertTriangle, FileQuestion, Home, RefreshCw } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { PWAProvider } from '@/components/atoms/PWAProvider'
import { ThemeProvider } from '@/components/atoms/ThemeProvider'
import { OfflineIndicator } from '@/components/molecules/OfflineIndicator'
import { ConfirmProvider } from '@/components/organisms/ConfirmProvider'
import { StockAlertLoginTrigger } from '@/components/organisms/StockAlertLoginTrigger'
import { ToastProvider } from '@/components/organisms/ToastProvider'
import { AppLayout } from '@/components/templates/AppLayout'
import { THEME_INIT_SCRIPT } from '@/lib/theme'
import {
  authKeys,
  rootContextQueryOptions,
  useLogoutMutation,
} from '@/queries/auth'
import { useAppConfigQuery } from '@/queries/settings'
import { useStockAlertsSummaryQuery } from '@/queries/stock-alerts'
import type { ActiveSession } from '@/server/auth'
import appCss from '@/styles/app.css?url'

export interface RouterContext {
  queryClient: QueryClient
  session: ActiveSession | null
  appName: string
  databaseConfigured: boolean
}

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context, location }) => {
    const data = await context.queryClient.ensureQueryData({
      ...rootContextQueryOptions(),
      revalidateIfStale: true,
    })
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
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1, viewport-fit=cover',
        },
        { title: `${appName} — Pencatatan Stok Sembako` },
        {
          name: 'description',
          content:
            'Aplikasi web sederhana untuk mencatat barang masuk, penjualan kasir, dan utang pembeli toko sembako.',
        },
        { name: 'theme-color', content: '#ffffff' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: appName },
      ],
      links: [
        { rel: 'stylesheet', href: appCss },
        { rel: 'manifest', href: '/api/manifest.webmanifest' },
        { rel: 'icon', type: 'image/svg+xml', href: '/icon.svg' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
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
  shellComponent: RootDocument,
  component: RootRouteComponent,
  errorComponent: ({ reset }) => <RootErrorPage reset={reset} />,
  notFoundComponent: () => <RootNotFoundPage />,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="id" data-theme="light" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>
          <PWAProvider>
            <ToastProvider>
              <ConfirmProvider>{children}</ConfirmProvider>
            </ToastProvider>
          </PWAProvider>
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  )
}

function RootRouteComponent() {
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
  const stockAlertsQuery = useStockAlertsSummaryQuery(
    Boolean(session) && !isLoginRoute,
  )

  const handleLogout = async () => {
    await logoutMutation.mutateAsync()
    await router.invalidate()
    await navigate({ to: '/login' })
  }

  useEffect(() => {
    if (typeof document === 'undefined' || !appName) {
      return
    }
    document.title = `${appName} — Pencatatan Stok Sembako`
    const appleTitle = document.querySelector(
      'meta[name="apple-mobile-web-app-title"]',
    )
    if (appleTitle) {
      appleTitle.setAttribute('content', appName)
    }
    try {
      window.localStorage.setItem('kasiar-app-name', appName)
    } catch {
      // Abaikan jika penyimpanan lokal browser dibatasi
    }
  }, [appName])

  if (isLoginRoute) {
    return (
      <>
        <OfflineIndicator />
        <Outlet />
      </>
    )
  }

  return (
    <AppLayout
      appName={appName}
      user={session?.user ?? null}
      stockAlertCount={stockAlertsQuery.data?.totalAlertCount ?? 0}
      hasOutOfStock={(stockAlertsQuery.data?.outOfStockCount ?? 0) > 0}
      showAdminSection={session?.user.role === 'admin'}
      onLogout={session ? () => void handleLogout() : undefined}
      isLoggingOut={logoutMutation.isPending}
    >
      {session && (
        <StockAlertLoginTrigger
          sessionId={session.sessionId}
          summary={stockAlertsQuery.data}
          isSuccess={stockAlertsQuery.isSuccess}
        />
      )}
      <Outlet />
    </AppLayout>
  )
}

function RootErrorPage({ reset }: { reset: () => void }) {
  const router = useRouter()

  const handleRetry = () => {
    router.options.context.queryClient.removeQueries({
      queryKey: authKeys.rootContext(),
    })
    reset()
    void router.invalidate()
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-base-200 px-4 py-10">
      <div className="w-full max-w-md rounded-box border border-base-300 bg-base-100 p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-error/15 text-error">
          <AlertTriangle className="size-7" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight text-base-content">
            Terjadi Gangguan
          </h1>
          <p className="text-sm leading-relaxed text-base-content/75">
            Halaman mengalami kendala saat ditampilkan. Silakan muat ulang atau
            kembali ke beranda.
          </p>
        </div>
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-center">
          <Link to="/" className="btn btn-ghost min-h-11 gap-2">
            <Home className="size-4" aria-hidden="true" />
            <span>Beranda</span>
          </Link>
          <Button
            type="button"
            variant="primary"
            onClick={handleRetry}
            leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
          >
            Coba Lagi
          </Button>
        </div>
      </div>
    </main>
  )
}

function RootNotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-base-200 px-4 py-10">
      <div className="w-full max-w-md rounded-box border border-base-300 bg-base-100 p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-warning/15 text-warning">
          <FileQuestion className="size-7" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight text-base-content">
            Halaman Tidak Ditemukan
          </h1>
          <p className="text-sm leading-relaxed text-base-content/75">
            Alamat halaman yang Anda buka tidak tersedia atau sudah dipindahkan.
          </p>
        </div>
        <div className="pt-1 flex justify-center">
          <Link to="/" className="btn btn-primary min-h-11 gap-2">
            <Home className="size-4" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </div>
    </main>
  )
}
