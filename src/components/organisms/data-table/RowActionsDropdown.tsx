import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MoreVertical } from 'lucide-react'
import { cn } from '@/lib/cn'

export type RowActionItemTone = 'default' | 'warning' | 'success' | 'danger'

export interface RowActionDropdownItem {
  id: string
  label: string
  icon?: ReactNode
  tone?: RowActionItemTone
  disabled?: boolean
  dividerBefore?: boolean
  onSelect: () => void
}

export interface RowActionsDropdownProps {
  items: ReadonlyArray<RowActionDropdownItem>
  ariaLabel?: string
  className?: string
}

interface FloatingPosition {
  top?: number
  bottom?: number
  right: number
}

const MENU_WIDTH_PX = 200
const ITEM_HEIGHT_PX = 42
const MENU_PADDING_PX = 16
const VIEWPORT_GAP_PX = 8

const itemToneClasses: Record<RowActionItemTone, string> = {
  default: 'text-base-content hover:bg-base-200 focus-visible:bg-base-200',
  warning: 'text-warning hover:bg-warning/10 focus-visible:bg-warning/10',
  success: 'text-success hover:bg-success/10 focus-visible:bg-success/10',
  danger: 'text-error hover:bg-error/10 focus-visible:bg-error/10',
}

function calculateFloatingPosition(
  triggerRect: DOMRect,
  itemCount: number,
): FloatingPosition {
  const estimatedHeight = itemCount * ITEM_HEIGHT_PX + MENU_PADDING_PX
  const spaceBelow = window.innerHeight - triggerRect.bottom - VIEWPORT_GAP_PX
  const spaceAbove = triggerRect.top - VIEWPORT_GAP_PX
  const openUpward = spaceBelow < estimatedHeight && spaceAbove > spaceBelow

  const rawRight = window.innerWidth - triggerRect.right
  const maxRight = Math.max(
    VIEWPORT_GAP_PX,
    window.innerWidth - MENU_WIDTH_PX - VIEWPORT_GAP_PX,
  )
  const right = Math.min(Math.max(VIEWPORT_GAP_PX, rawRight), maxRight)

  if (openUpward) {
    return {
      bottom: Math.max(
        VIEWPORT_GAP_PX,
        window.innerHeight - triggerRect.top + 6,
      ),
      right,
    }
  }

  return {
    top: Math.min(
      triggerRect.bottom + 6,
      Math.max(VIEWPORT_GAP_PX, window.innerHeight - estimatedHeight - VIEWPORT_GAP_PX),
    ),
    right,
  }
}

export function RowActionsDropdown({
  items,
  ariaLabel = 'Menu aksi',
  className,
}: RowActionsDropdownProps) {
  const menuId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<FloatingPosition | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null
      if (!target) {
        return
      }
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return
      }
      setOpen(false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    const handleViewportChange = () => {
      setOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleViewportChange, true)
    window.addEventListener('resize', handleViewportChange)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleViewportChange, true)
      window.removeEventListener('resize', handleViewportChange)
    }
  }, [open])

  if (items.length === 0) {
    return null
  }

  const handleToggle = () => {
    if (open) {
      setOpen(false)
      return
    }

    const triggerEl = triggerRef.current
    if (triggerEl && typeof window !== 'undefined') {
      setPosition(
        calculateFloatingPosition(
          triggerEl.getBoundingClientRect(),
          items.length,
        ),
      )
    }
    setOpen(true)
  }

  return (
    <div className={cn('relative inline-flex', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={cn(
          'btn btn-ghost btn-sm btn-square min-h-10 min-w-10 text-base-content/75 hover:bg-base-200 hover:text-base-content',
          open && 'bg-base-200 text-base-content',
        )}
      >
        <MoreVertical className="size-4 shrink-0" aria-hidden="true" />
      </button>

      {open &&
        position &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={ariaLabel}
            style={{
              top: position.top !== undefined ? `${position.top}px` : undefined,
              bottom:
                position.bottom !== undefined
                  ? `${position.bottom}px`
                  : undefined,
              right: `${position.right}px`,
            }}
            className="fixed z-50 w-50 rounded-box border border-base-300 bg-base-100 p-1.5 shadow-lg"
          >
            <ul className="space-y-0.5">
              {items.map((item) => {
                const tone = item.tone ?? 'default'
                return (
                  <li
                    key={item.id}
                    role="none"
                    className={cn(
                      item.dividerBefore &&
                        'mt-1 border-t border-base-300/80 pt-1',
                    )}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpen(false)
                        item.onSelect()
                      }}
                      className={cn(
                        'flex min-h-10 w-full items-center gap-2.5 rounded-field px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45',
                        itemToneClasses[tone],
                      )}
                    >
                      {item.icon && (
                        <span className="shrink-0" aria-hidden="true">
                          {item.icon}
                        </span>
                      )}
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>,
          document.body,
        )}
    </div>
  )
}
