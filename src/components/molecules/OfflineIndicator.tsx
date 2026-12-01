import { useEffect, useRef } from 'react'
import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '@/lib/pwa'
import { useToast } from '@/lib/toast'

export function OfflineIndicator() {
  const isOnline = useOnlineStatus()
  const toast = useToast()
  const wasOfflineRef = useRef(false)

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true
      return
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false
      toast.success(
        'Koneksi internet kembali terhubung',
        'Pencatatan stok dan kasir sudah dapat dilanjutkan.',
      )
    }
  }, [isOnline, toast])

  if (isOnline) {
    return null
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-warning/40 bg-warning/15 px-4 py-2.5 text-base-content lg:px-6"
    >
      <div className="mx-auto flex w-full max-w-6xl items-start gap-2.5 text-xs sm:items-center sm:text-sm">
        <WifiOff
          className="mt-0.5 size-4 shrink-0 text-warning sm:mt-0"
          aria-hidden="true"
        />
        <p className="leading-snug">
          <strong className="font-semibold">Koneksi internet terputus.</strong>{' '}
          <span className="text-base-content/80">
            Pencatatan kasir, barang masuk, data barang, dan utang memerlukan
            internet agar stok tetap akurat.
          </span>
        </p>
      </div>
    </div>
  )
}
