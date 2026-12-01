import { useState } from 'react'
import { Download, PlusSquare, Share, Smartphone } from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { Modal } from '@/components/organisms/Modal'
import { cn } from '@/lib/cn'
import { usePWAInstall } from '@/lib/pwa'
import { useToast } from '@/lib/toast'

export interface PWAInstallButtonProps {
  variant?: 'navbar' | 'sidebar'
  appName?: string
  onActionComplete?: () => void
  className?: string
}

export function PWAInstallButton({
  variant = 'navbar',
  appName = 'Kasiar',
  onActionComplete,
  className,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall()
  const toast = useToast()
  const [showIOSGuide, setShowIOSGuide] = useState(false)
  const [isInstalling, setIsInstalling] = useState(false)

  // Sembunyikan tombol jika aplikasi sudah berjalan dalam mode terpasang (standalone)
  if (isInstalled) {
    return null
  }

  // Tampilkan hanya pada perangkat yang mendukung pemasangan atau iOS Safari
  if (!isInstallable && !isIOS) {
    return null
  }

  const handleClick = async () => {
    if (isInstallable) {
      setIsInstalling(true)
      try {
        const accepted = await install()
        if (accepted) {
          toast.success(
            'Aplikasi berhasil dipasang',
            `${appName} kini tersedia di layar utama perangkat Anda.`,
          )
          onActionComplete?.()
        }
      } finally {
        setIsInstalling(false)
      }
      return
    }

    if (isIOS) {
      setShowIOSGuide(true)
    }
  }

  const handleCloseIOSGuide = () => {
    setShowIOSGuide(false)
    onActionComplete?.()
  }

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          disabled={isInstalling}
          className={cn(
            'btn btn-outline btn-primary btn-sm min-h-10 w-full justify-start gap-2 whitespace-nowrap',
            className,
          )}
          aria-label={`Pasang aplikasi ${appName} ke perangkat`}
        >
          {isInstalling ? (
            <span
              className="loading loading-spinner loading-xs"
              aria-hidden="true"
            />
          ) : (
            <Download className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span>Pasang Aplikasi</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          disabled={isInstalling}
          className={cn(
            'btn btn-outline btn-primary btn-sm min-h-10 gap-1.5 px-2.5 whitespace-nowrap shrink-0',
            className,
          )}
          aria-label={`Pasang aplikasi ${appName} ke perangkat`}
          title={`Pasang ${appName} ke layar utama`}
        >
          {isInstalling ? (
            <span
              className="loading loading-spinner loading-xs"
              aria-hidden="true"
            />
          ) : (
            <Download className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span className="hidden md:inline text-xs font-medium">Pasang</span>
        </button>
      )}

      {isIOS && (
        <Modal
          open={showIOSGuide}
          onClose={handleCloseIOSGuide}
          title={`Pasang ${appName} di iPhone / iPad`}
          description="Ikuti 2 langkah mudah berikut di browser Safari agar aplikasi tampil di layar utama."
          size="sm"
          footer={
            <Button
              type="button"
              variant="primary"
              onClick={handleCloseIOSGuide}
              className="w-full sm:w-auto"
            >
              Mengerti
            </Button>
          }
        >
          <ol className="space-y-3 text-sm text-base-content/85">
            <li className="flex items-start gap-3 rounded-box border border-base-300 bg-base-200/50 p-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-box bg-primary/15 text-primary">
                <Share className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-base-content">
                  1. Ketuk tombol Bagikan (Share)
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-base-content/70">
                  Ketuk ikon kotak dengan panah ke atas di bilah bawah atau atas
                  Safari.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3 rounded-box border border-base-300 bg-base-200/50 p-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-box bg-primary/15 text-primary">
                <PlusSquare className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-base-content">
                  2. Pilih &ldquo;Tambahkan ke Layar Utama&rdquo;
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-base-content/70">
                  Gulir ke bawah pada menu yang muncul, pilih{' '}
                  <strong className="text-base-content">
                    Tambahkan ke Layar Utama
                  </strong>
                  , lalu ketuk <strong className="text-base-content">Tambah</strong>.
                </p>
              </div>
            </li>

            <li className="flex items-center gap-2 px-1 text-xs text-base-content/65">
              <Smartphone className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Setelah terpasang, buka {appName} langsung dari layar utama HP
                Anda.
              </span>
            </li>
          </ol>
        </Modal>
      )}
    </>
  )
}
