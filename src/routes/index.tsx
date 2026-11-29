import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowRight, FlaskConical, Layers } from 'lucide-react'
import { EmptyState } from '@/components/molecules/EmptyState'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'

export const Route = createFileRoute('/')({
  component: HomePlaceholderPage,
})

function HomePlaceholderPage() {
  const isDev = import.meta.env.DEV

  return (
    <section className="space-y-6">
      <PageHeader
        title="Beranda"
        description="Fondasi tampilan dan komponen bersama Kasiar sudah siap digunakan untuk tahap berikutnya."
        action={
          isDev ? (
            <Link to="/uji-komponen">
              <HeaderButton icon={<FlaskConical className="size-4" aria-hidden="true" />}>
                Buka Uji Komponen
              </HeaderButton>
            </Link>
          ) : undefined
        }
      />

      <EmptyState
        icon={<Layers className="size-6" aria-hidden="true" />}
        title="Fondasi Tampilan Tahap 1 Siap"
        description="Halaman fitur (Login, Akun Kasir, Pengaturan, Data Barang, Barang Masuk, Kasir, dan Utang) akan dibangun pada tahap-tahap berikutnya."
        action={
          isDev ? (
            <Link
              to="/uji-komponen"
              className="btn btn-primary min-h-11 gap-2"
            >
              <span>Lihat Semua Komponen di /uji-komponen</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : undefined
        }
      />
    </section>
  )
}
