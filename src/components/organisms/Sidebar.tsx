import { useEffect, useRef } from 'react'
import type { ComponentType } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  BarChart3,
  FlaskConical,
  Home,
  LogOut,
  Package,
  PackagePlus,
  Settings,
  ShoppingCart,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { ThemeToggle } from '@/components/atoms/ThemeToggle'
import { PWAInstallButton } from '@/components/molecules/PWAInstallButton'
import { cn } from '@/lib/cn'
import type { SessionUser } from '@/server/auth'

export interface SidebarNavItem {
  id: string
  label: string
  to?: string
  icon: ComponentType<{ className?: string }>
  disabled?: boolean
}

export interface SidebarProps {
  appName: string
  user?: SessionUser | null
  stockAlertCount?: number
  hasOutOfStock?: boolean
  open: boolean
  onClose: () => void
  showAdminSection?: boolean
  onLogout?: () => void
  isLoggingOut?: boolean
}

const mainNavItems: ReadonlyArray<SidebarNavItem> = [
  { id: 'beranda', label: 'Beranda', to: '/', icon: Home },
  { id: 'kasir', label: 'Kasir', to: '/kasir', icon: ShoppingCart },
  { id: 'barang-masuk', label: 'Barang Masuk', to: '/barang-masuk', icon: PackagePlus },
  { id: 'barang', label: 'Data Barang', to: '/barang', icon: Package },
  { id: 'utang', label: 'Utang', to: '/utang', icon: Wallet },
]

const adminNavItems: ReadonlyArray<SidebarNavItem> = [
  { id: 'laporan', label: 'Laporan', to: '/laporan', icon: BarChart3 },
  { id: 'akun-kasir', label: 'Akun Kasir', to: '/akun-kasir', icon: Users },
  { id: 'pengaturan', label: 'Pengaturan', to: '/pengaturan', icon: Settings },
]

function NavItemRow({
  item,
  currentPath,
  onNavigate,
  badgeCount = 0,
  badgeDanger = false,
}: {
  item: SidebarNavItem
  currentPath: string
  onNavigate: () => void
  badgeCount?: number
  badgeDanger?: boolean
}) {
  const Icon = item.icon
  const isActive = item.to
    ? item.to === '/'
      ? currentPath === '/'
      : currentPath === item.to || currentPath.startsWith(`${item.to}/`)
    : false

  if (item.disabled || !item.to) {
    return (
      <div
        aria-disabled="true"
        className="flex min-h-11 items-center gap-3 rounded-box px-3 py-2 text-sm font-medium text-base-content/40 cursor-not-allowed select-none"
      >
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </div>
    )
  }

  if (item.id === 'barang' && badgeCount > 0) {
    return (
      <div
        className={cn(
          'flex min-h-11 items-center gap-1 rounded-box transition-colors',
          isActive
            ? 'bg-primary text-primary-content'
            : 'text-base-content/80 hover:bg-base-200 hover:text-base-content',
        )}
      >
        <Link
          to={item.to}
          onClick={onNavigate}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 pl-3 pr-1 py-2 text-sm font-medium whitespace-nowrap"
        >
          <Icon className="size-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </Link>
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
          onClick={onNavigate}
          className="flex items-center pr-2.5 py-2 shrink-0"
          aria-label={`${badgeCount} nama barang stok hampir habis atau habis. Buka daftar barang menipis.`}
          title="Lihat barang stok menipis & habis"
        >
          <span
            className={cn(
              'badge badge-sm font-semibold tabular-nums',
              badgeDanger ? 'badge-error' : 'badge-warning',
            )}
          >
            {badgeCount}
          </span>
        </Link>
      </div>
    )
  }

  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-box px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap',
        isActive
          ? 'bg-primary text-primary-content'
          : 'text-base-content/80 hover:bg-base-200 hover:text-base-content',
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{item.label}</span>
    </Link>
  )
}

// Helper murni untuk mengecek apakah guliran di sidebar akan merambat ke halaman utama
function shouldBlockSidebarScroll(
  container: HTMLElement,
  target: EventTarget | null,
  deltaY: number,
): boolean {
  const scrollArea = container.querySelector<HTMLElement>(
    '[data-sidebar-scroll="true"]',
  )
  const targetNode = target instanceof Node ? target : null

  if (!scrollArea || !targetNode || !scrollArea.contains(targetNode)) {
    return true
  }

  const maxScroll = scrollArea.scrollHeight - scrollArea.clientHeight
  if (maxScroll <= 0) {
    return true
  }

  const isScrollingUp = deltaY < 0
  const isScrollingDown = deltaY > 0
  const atTop = scrollArea.scrollTop <= 0
  const atBottom =
    scrollArea.scrollTop + scrollArea.clientHeight >=
    scrollArea.scrollHeight - 1

  return (isScrollingUp && atTop) || (isScrollingDown && atBottom)
}

export function Sidebar({
  appName,
  user,
  stockAlertCount = 0,
  hasOutOfStock = false,
  open,
  onClose,
  showAdminSection = false,
  onLogout,
  isLoggingOut = false,
}: SidebarProps) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const isDev = import.meta.env.DEV
  const desktopAsideRef = useRef<HTMLElement | null>(null)
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null)

  // Kunci gulir halaman utama saat laci sidebar HP terbuka & tutup dengan tombol Escape
  useEffect(() => {
    if (!open || typeof window === 'undefined') {
      return
    }

    const desktopMediaQuery = window.matchMedia('(min-width: 1024px)')
    if (desktopMediaQuery.matches) {
      return
    }

    const html = document.documentElement
    const body = document.body

    const prevHtmlOverflow = html.style.overflow
    const prevBodyOverflow = body.style.overflow
    const prevHtmlOverscroll = html.style.overscrollBehavior
    const prevBodyOverscroll = body.style.overscrollBehavior
    const prevBodyPaddingRight = body.style.paddingRight

    const scrollbarWidth = window.innerWidth - html.clientWidth
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'
    body.style.overscrollBehavior = 'none'
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    const handleMediaChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    desktopMediaQuery.addEventListener('change', handleMediaChange)

    return () => {
      html.style.overflow = prevHtmlOverflow
      body.style.overflow = prevBodyOverflow
      html.style.overscrollBehavior = prevHtmlOverscroll
      body.style.overscrollBehavior = prevBodyOverscroll
      body.style.paddingRight = prevBodyPaddingRight
      window.removeEventListener('keydown', handleKeyDown)
      desktopMediaQuery.removeEventListener('change', handleMediaChange)
    }
  }, [open, onClose])

  // Cegah rambatan gulir roda mouse/touchpad dari sidebar desktop ke halaman utama
  useEffect(() => {
    const aside = desktopAsideRef.current
    if (!aside) {
      return
    }

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.deltaY === 0) {
        return
      }
      if (shouldBlockSidebarScroll(aside, event.target, event.deltaY)) {
        event.preventDefault()
      }
    }

    aside.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      aside.removeEventListener('wheel', handleWheel)
    }
  }, [])

  // Cegah rambatan gulir sentuh & roda mouse pada laci sidebar HP (termasuk iOS Safari)
  useEffect(() => {
    if (!open) {
      return
    }

    const drawer = mobileDrawerRef.current
    if (!drawer) {
      return
    }

    let lastTouchY = 0

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.deltaY === 0) {
        return
      }
      if (shouldBlockSidebarScroll(drawer, event.target, event.deltaY)) {
        event.preventDefault()
      }
    }

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 1) {
        lastTouchY = event.touches[0].clientY
      }
    }

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        return
      }
      const currentY = event.touches[0].clientY
      const deltaY = lastTouchY - currentY
      lastTouchY = currentY

      if (deltaY === 0) {
        return
      }
      if (shouldBlockSidebarScroll(drawer, event.target, deltaY)) {
        event.preventDefault()
      }
    }

    drawer.addEventListener('wheel', handleWheel, { passive: false })
    drawer.addEventListener('touchstart', handleTouchStart, { passive: true })
    drawer.addEventListener('touchmove', handleTouchMove, { passive: false })

    return () => {
      drawer.removeEventListener('wheel', handleWheel)
      drawer.removeEventListener('touchstart', handleTouchStart)
      drawer.removeEventListener('touchmove', handleTouchMove)
    }
  }, [open])

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col bg-base-100 border-r border-base-300 overscroll-contain">
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-base-300 px-4">
        <Link
          to="/"
          onClick={onClose}
          className="flex items-center gap-2.5 text-base font-bold tracking-tight text-base-content whitespace-nowrap min-w-0"
        >
          <span className="flex size-8 items-center justify-center rounded-box bg-primary text-primary-content shrink-0">
            <Store className="size-4" aria-hidden="true" />
          </span>
          <span className="truncate">{appName}</span>
        </Link>

        <button
          type="button"
          onClick={onClose}
          className="btn btn-ghost btn-sm btn-square lg:hidden"
          aria-label="Tutup menu navigasi"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <nav
        data-sidebar-scroll="true"
        aria-label="Navigasi utama"
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain touch-pan-y px-3 py-4 space-y-6"
      >
        <div className="space-y-1">
          <p className="px-3 pb-1 text-xs font-semibold text-base-content/50">
            Menu Utama
          </p>
          {mainNavItems.map((item) => (
            <NavItemRow
              key={item.id}
              item={item}
              currentPath={pathname}
              onNavigate={onClose}
              badgeCount={item.id === 'barang' ? stockAlertCount : 0}
              badgeDanger={hasOutOfStock}
            />
          ))}
        </div>

        {showAdminSection && (
          <div className="space-y-1">
            <p className="px-3 pb-1 text-xs font-semibold text-base-content/50">
              Admin
            </p>
            {adminNavItems.map((item) => (
              <NavItemRow
                key={item.id}
                item={item}
                currentPath={pathname}
                onNavigate={onClose}
              />
            ))}
          </div>
        )}

        {isDev && (
          <div className="space-y-1 border-t border-base-300 pt-4">
            <p className="px-3 pb-1 text-xs font-semibold text-base-content/50">
              Pengembangan
            </p>
            <NavItemRow
              item={{
                id: 'uji-komponen',
                label: 'Uji Komponen',
                to: '/uji-komponen',
                icon: FlaskConical,
              }}
              currentPath={pathname}
              onNavigate={onClose}
            />
          </div>
        )}
      </nav>

      <div className="shrink-0 border-t border-base-300 p-3 space-y-2">
        {user && (
          <div className="px-2 py-1 text-xs text-base-content/70">
            <p className="font-semibold text-base-content truncate">{user.name}</p>
            <p className="truncate">
              @{user.username} · {user.role === 'admin' ? 'Admin' : 'Kasir'}
            </p>
          </div>
        )}

        <PWAInstallButton
          variant="sidebar"
          appName={appName}
          onActionComplete={onClose}
        />

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-base-content/60 px-2">
            Tampilan
          </span>
          <ThemeToggle compact={false} className="btn-xs min-h-9" />
        </div>

        {user && onLogout && (
          <button
            type="button"
            onClick={() => {
              onClose()
              onLogout()
            }}
            disabled={isLoggingOut}
            className="btn btn-ghost btn-sm min-h-10 w-full justify-start gap-2 text-error hover:bg-error/10"
          >
            {isLoggingOut ? (
              <span className="loading loading-spinner loading-xs" aria-hidden="true" />
            ) : (
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
            )}
            <span>Keluar</span>
          </button>
        )}
      </div>
    </div>
  )

  return (
    <>
      <aside
        ref={desktopAsideRef}
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:h-dvh lg:w-64 overscroll-contain"
      >
        {sidebarContent}
      </aside>

      {open && (
        <div
          ref={mobileDrawerRef}
          className="fixed inset-0 z-50 overscroll-none lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className="fixed inset-0 bg-neutral/40 touch-none overscroll-none"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 h-dvh w-72 max-w-[85vw] overscroll-contain shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  )
}
