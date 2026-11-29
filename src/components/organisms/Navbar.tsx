import { Menu, Store } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { ThemeToggle } from '@/components/atoms/ThemeToggle'

export interface NavbarProps {
  appName: string
  onOpenSidebar: () => void
}

export function Navbar({ appName, onOpenSidebar }: NavbarProps) {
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
        <ThemeToggle compact />
      </div>
    </header>
  )
}
