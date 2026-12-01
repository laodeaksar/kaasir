import { useState } from 'react'
import type { ReactNode } from 'react'
import { OfflineIndicator } from '@/components/molecules/OfflineIndicator'
import { Navbar } from '@/components/organisms/Navbar'
import { Sidebar } from '@/components/organisms/Sidebar'
import type { SessionUser } from '@/server/auth'

export interface AppLayoutProps {
  appName: string
  user?: SessionUser | null
  stockAlertCount?: number
  hasOutOfStock?: boolean
  showAdminSection?: boolean
  onLogout?: () => void
  isLoggingOut?: boolean
  children: ReactNode
}

export function AppLayout({
  appName,
  user,
  stockAlertCount = 0,
  hasOutOfStock = false,
  showAdminSection = false,
  onLogout,
  isLoggingOut = false,
  children,
}: AppLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="min-h-screen bg-base-200 text-base-content">
      <Sidebar
        appName={appName}
        user={user}
        stockAlertCount={stockAlertCount}
        hasOutOfStock={hasOutOfStock}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        showAdminSection={showAdminSection}
        onLogout={onLogout}
        isLoggingOut={isLoggingOut}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <Navbar
          appName={appName}
          user={user}
          stockAlertCount={stockAlertCount}
          hasOutOfStock={hasOutOfStock}
          onOpenSidebar={() => setSidebarOpen(true)}
          onLogout={onLogout}
          isLoggingOut={isLoggingOut}
        />

        <OfflineIndicator />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  )
}
