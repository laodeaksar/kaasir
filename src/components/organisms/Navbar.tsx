import { LogOut, Menu, Store, TriangleAlert } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { ThemeToggle } from '@/components/atoms/ThemeToggle'
import { PWAInstallButton } from '@/components/molecules/PWAInstallButton'
import { cn } from '@/lib/cn'
import type { SessionUser } from '@/server/auth'

export interface NavbarProps {
  appName: string
  user?: SessionUser | null
  stockAlertCount?: number
  hasOutOfStock?: boolean
  onOpenSidebar: () => void
  onLogout?: () => void
  isLoggingOut?: boolean
}

export function Navbar({
  appName,
  user,
  stockAlertCount = 0,
  hasOutOfStock = false,
  onOpenSidebar,
  onLogout,
  isLoggingOut = false,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-base-300 bg-base-100 px-4 lg:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="btn btn-ghost btn-sm btn-square min-h-10 w-10 lg:hidden"
          aria-label="Buka menu navigasi"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <Link
          to="/"
          className="flex items-center gap-2.5 text-base font-bold tracking-tight text-base-content whitespace-nowrap shrink-0 lg:hidden"
        >
          <span className="flex size-8 items-center justify-center rounded-box bg-primary text-primary-content">
            <Store className="size-4" aria-hidden="true" />
          </span>
          <span className="truncate">{appName}</span>
        </Link>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {user && stockAlertCount > 0 && (
          <Link
            to="/barang"
            search={{
              q: '',
              halaman: 1,
              stok: 'menipis',
              aksi: '',
              id: '',
              kembali: '',
            }}
            className="btn btn-ghost btn-sm min-h-10 gap-1.5 px-2.5 text-base-content/85 whitespace-nowrap shrink-0"
            aria-label={`${stockAlertCount} nama barang stok hampir habis atau habis. Buka daftar barang.`}
            title="Lihat barang stok hampir habis & habis"
          >
            <TriangleAlert
              className={cn(
                'size-4 shrink-0',
                hasOutOfStock ? 'text-error' : 'text-warning',
              )}
              aria-hidden="true"
            />
            <span className="hidden md:inline text-xs font-medium">
              Stok Menipis
            </span>
            <span
              className={cn(
                'badge badge-sm font-semibold tabular-nums',
                hasOutOfStock ? 'badge-error' : 'badge-warning',
              )}
            >
              {stockAlertCount}
            </span>
          </Link>
        )}

        {user && (
          <div className="hidden sm:flex items-center gap-2 pr-1 text-sm text-base-content/75">
            <span className="font-medium text-base-content truncate max-w-40">
              {user.name}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-xs">
              {user.role === 'admin' ? 'Admin' : 'Kasir'}
            </span>
          </div>
        )}

        <PWAInstallButton variant="navbar" appName={appName} />

        <ThemeToggle compact />

        {user && onLogout && (
          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            className="btn btn-ghost btn-sm min-h-10 gap-1.5 text-base-content/80 hover:text-error whitespace-nowrap shrink-0"
            aria-label="Keluar dari akun"
            title="Keluar"
          >
            {isLoggingOut ? (
              <span
                className="loading loading-spinner loading-xs"
                aria-hidden="true"
              />
            ) : (
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline text-sm">Keluar</span>
          </button>
        )}
      </div>
    </header>
  )
}
