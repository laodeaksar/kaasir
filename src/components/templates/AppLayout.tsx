import { useState } from 'react'
import type { ReactNode } from 'react'
import { Navbar } from '@/components/organisms/Navbar'
import { Sidebar } from '@/components/organisms/Sidebar'

export interface AppLayoutProps {
  appName?: string
  showAdminSection?: boolean
  children: ReactNode
}

export function AppLayout({
  appName = 'Kasiar',
  showAdminSection = false,
  children,
}: AppLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="min-h-screen bg-base-200 text-base-content">
      <Sidebar
        appName={appName}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        showAdminSection={showAdminSection}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <Navbar
          appName={appName}
          onOpenSidebar={() => setSidebarOpen(true)}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  )
}
