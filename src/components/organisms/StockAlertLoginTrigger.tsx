import { useEffect, useRef } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Badge } from '@/components/atoms/Badge'
import { useConfirm } from '@/lib/confirm'
import { formatQuantity } from '@/lib/products'
import type { StockAlertsSummary } from '@/queries/stock-alerts'

const STORAGE_KEY_PREFIX = 'kasiar:low-stock-alert-seen:'

function hasSeenAlertForSession(sessionId: string): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${sessionId}`) === '1'
  } catch {
    return false
  }
}

function markAlertSeenForSession(sessionId: string): void {
  if (typeof window === 'undefined') return
  try {
    // Bersihkan catatan sesi login lama agar storage tetap rapi
    const keysToRemove: Array<string> = []
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key && key.startsWith(STORAGE_KEY_PREFIX)) {
        keysToRemove.push(key)
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key)
    }
    window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${sessionId}`, '1')
  } catch {
    // Abaikan jika browser membatasi akses storage
  }
}

export interface StockAlertLoginTriggerProps {
  sessionId: string
  summary: StockAlertsSummary | undefined
  isSuccess: boolean
}

export function StockAlertLoginTrigger({
  sessionId,
  summary,
  isSuccess,
}: StockAlertLoginTriggerProps) {
  const confirm = useConfirm()
  const navigate = useNavigate()
  const triggeredSessionRef = useRef<string | null>(null)

  useEffect(() => {
    if (!sessionId || !isSuccess || !summary) {
      return
    }
    if (triggeredSessionRef.current === sessionId) {
      return
    }
    if (hasSeenAlertForSession(sessionId)) {
      triggeredSessionRef.current = sessionId
      return
    }

    triggeredSessionRef.current = sessionId
    markAlertSeenForSession(sessionId)

    if (summary.totalAlertCount <= 0) {
      return
    }

    const remainingCount = Math.max(
      0,
      summary.totalAlertCount - summary.items.length,
    )

    const detailParts: Array<string> = []
    if (summary.outOfStockCount > 0) {
      detailParts.push(`${summary.outOfStockCount} habis`)
    }
    if (summary.lowStockCount > 0) {
      detailParts.push(`${summary.lowStockCount} hampir habis`)
    }
    const detailSuffix =
      detailParts.length > 0 ? ` (${detailParts.join(', ')})` : ''

    void confirm({
      variant: 'warning',
      title: 'Peringatan Stok Hampir Habis',
      description: (
        <div className="space-y-3 text-left">
          <p className="text-center text-sm text-base-content/80">
            Ada{' '}
            <strong className="text-base-content tabular-nums">
              {summary.totalAlertCount} nama barang
            </strong>{' '}
            yang stoknya menipis atau habis{detailSuffix}.
          </p>

          <ul className="divide-y divide-base-300 rounded-box border border-base-300 bg-base-200/40 text-xs sm:text-sm">
            {summary.items.map((item) => (
              <li
                key={item.productNameId}
                className="flex items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-base-content">
                    {item.name}
                  </p>
                  <p className="text-xs text-base-content/65 tabular-nums">
                    Sisa: {formatQuantity(item.stock)} {item.baseUnit}
                  </p>
                </div>
                <Badge tone={item.status === 'habis' ? 'error' : 'warning'}>
                  {item.status === 'habis' ? 'Habis' : 'Hampir habis'}
                </Badge>
              </li>
            ))}
          </ul>

          {remainingCount > 0 && (
            <p className="text-center text-xs text-base-content/65">
              Dan {remainingCount} nama barang lainnya di Daftar Barang.
            </p>
          )}
        </div>
      ),
      confirmLabel: 'Lihat Daftar Barang',
      cancelLabel: 'Tutup',
      onConfirm: () => {
        void navigate({
          to: '/barang',
          search: {
            q: '',
            halaman: 1,
            stok: 'menipis',
            aksi: '',
            id: '',
            kembali: '',
          },
        })
      },
    })
  }, [confirm, isSuccess, navigate, sessionId, summary])

  return null
}
