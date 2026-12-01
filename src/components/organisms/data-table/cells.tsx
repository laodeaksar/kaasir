import type { ReactNode } from 'react'
import { Badge } from '@/components/atoms/Badge'
import type { BadgeTone } from '@/components/atoms/Badge'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime, formatNumber, formatRupiah } from '@/lib/format'

export interface RupiahCellProps {
  value: number
  className?: string
}

export function RupiahCell({ value, className }: RupiahCellProps) {
  return (
    <span className={cn('font-medium tabular-nums whitespace-nowrap', className)}>
      {formatRupiah(value)}
    </span>
  )
}

export interface DateCellProps {
  value: Date | string | number | null | undefined
  includeTime?: boolean
  variant?: 'short' | 'long'
  className?: string
}

export function DateCell({
  value,
  includeTime = false,
  variant = 'short',
  className,
}: DateCellProps) {
  const formatted = includeTime
    ? formatDateTime(value)
    : formatDate(value, variant)

  return (
    <span className={cn('tabular-nums whitespace-nowrap text-base-content/80', className)}>
      {formatted}
    </span>
  )
}

export type StatusBadgePreset =
  | 'aktif'
  | 'nonaktif'
  | 'lunas'
  | 'cicil'
  | 'utang'
  | 'belum_lunas'

const statusPresetMap: Record<
  StatusBadgePreset,
  { label: string; tone: BadgeTone }
> = {
  aktif: { label: 'Aktif', tone: 'success' },
  nonaktif: { label: 'Nonaktif', tone: 'neutral' },
  lunas: { label: 'Lunas', tone: 'success' },
  cicil: { label: 'Bayar Sebagian', tone: 'info' },
  utang: { label: 'Utang', tone: 'warning' },
  belum_lunas: { label: 'Belum Lunas', tone: 'warning' },
}

export interface StatusBadgeCellProps {
  status?: StatusBadgePreset
  label?: string
  tone?: BadgeTone
  className?: string
}

export function StatusBadgeCell({
  status,
  label,
  tone,
  className,
}: StatusBadgeCellProps) {
  const preset = status ? statusPresetMap[status] : undefined
  const resolvedLabel = label ?? preset?.label ?? '-'
  const resolvedTone = tone ?? preset?.tone ?? 'neutral'

  return (
    <Badge tone={resolvedTone} className={className}>
      {resolvedLabel}
    </Badge>
  )
}

export interface QuantityUnitCellProps {
  value: number
  unit: string
  className?: string
}

export function QuantityUnitCell({
  value,
  unit,
  className,
}: QuantityUnitCellProps) {
  return (
    <span className={cn('tabular-nums whitespace-nowrap', className)}>
      <span className="font-medium text-base-content">{formatNumber(value)}</span>{' '}
      <span className="text-base-content/65">{unit}</span>
    </span>
  )
}

export interface RowActionsCellProps {
  children: ReactNode
  className?: string
}

export function RowActionsCell({ children, className }: RowActionsCellProps) {
  return (
    <div
      className={cn('inline-flex items-center justify-end gap-1.5', className)}
    >
      {children}
    </div>
  )
}
