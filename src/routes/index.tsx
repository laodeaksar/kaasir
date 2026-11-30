import { Link, createFileRoute } from '@tanstack/react-router'
import {
  BarChart3,
  FlaskConical,
  Package,
  PackagePlus,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wallet,
} from 'lucide-react'
import { Badge } from '@/components/atoms/Badge'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import { MonthlySalesDashboard } from '@/components/organisms/dashboard/MonthlySalesDashboard'
import { requireSession } from '@/lib/route-guards'
import { getCurrentMonthWita, getTodayWita } from '@/lib/wita'
import { useAdminCheckQuery } from '@/queries/auth'
import { reportSummaryQueryOptions } from '@/queries/reports'

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    const session = requireSession(context)
    return { session }
  },
  loader: ({ context }) => {
    if (context.session.user.role === 'admin') {
      void context.queryClient
        .ensureQueryData(
          reportSummaryQueryOptions({
            jenis: 'bulanan',
            tanggal: getTodayWita(),
            bulan: getCurrentMonthWita(),
          }),
        )
        .catch(() => undefined)
    }
  },
  component: HomePage,
})

function HomePage() {
  const { session, appName } = Route.useRouteContext()
  const isDev = import.meta.env.DEV
  const isAdmin = session?.user.role === 'admin'
  const adminCheckQuery = useAdminCheckQuery(isAdmin)

  return (
    <section className="space-y-6">
      <PageHeader
        title="Beranda"
        description={`Selamat datang di ${appName}, ${session?.user.name ?? 'Pengguna'}.`}
        action={
          isDev ? (
            <Link to="/uji-komponen">
              <HeaderButton icon={<FlaskConical className="size-4" aria-hidden="true" />}>
                Uji Komponen
              </HeaderButton>
            </Link>
          ) : undefined
        }
      />

      <div className="rounded-box border border-base-300 bg-base-100 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-base-content">
              {session?.user.name}
            </h2>
            <Badge tone={isAdmin ? 'primary' : 'neutral'}>
              {isAdmin ? 'Admin' : 'Kasir'}
            </Badge>
          </div>
          <p className="text-sm text-base-content/70">
            Username: <span className="font-medium text-base-content">@{session?.user.username}</span>
          </p>
        </div>

        {isAdmin && adminCheckQuery.data?.ok && (
          <div className="flex items-center gap-2 text-xs font-medium text-success">
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            <span>Akses admin terverifikasi di server</span>
          </div>
        )}
      </div>

      {isAdmin && <MonthlySalesDashboard />}

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-base-content/70">
          Menu Utama
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/kasir"
            className="group rounded-box border border-base-300 bg-base-100 p-4 space-y-2 transition-colors hover:border-primary/50 hover:bg-base-200/40"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-box bg-primary/10 text-primary">
                <ShoppingCart className="size-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-base-content group-hover:text-primary transition-colors">
                Kasir
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-base-content/70">
              Catat penjualan tunai maupun utang dan kurangi stok otomatis.
            </p>
          </Link>

          <Link
            to="/barang-masuk"
            className="group rounded-box border border-base-300 bg-base-100 p-4 space-y-2 transition-colors hover:border-primary/50 hover:bg-base-200/40"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-box bg-primary/10 text-primary">
                <PackagePlus className="size-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-base-content group-hover:text-primary transition-colors">
                Barang Masuk
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-base-content/70">
              Catat stok barang yang baru datang agar jumlah selalu akurat.
            </p>
          </Link>

          <Link
            to="/barang"
            className="group rounded-box border border-base-300 bg-base-100 p-4 space-y-2 transition-colors hover:border-primary/50 hover:bg-base-200/40"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-box bg-primary/10 text-primary">
                <Package className="size-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-base-content group-hover:text-primary transition-colors">
                Data Barang
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-base-content/70">
              Kelola daftar sembako, satuan, harga jual, dan stok saat ini.
            </p>
          </Link>

          <Link
            to="/utang"
            className="group rounded-box border border-base-300 bg-base-100 p-4 space-y-2 transition-colors hover:border-primary/50 hover:bg-base-200/40"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-box bg-primary/10 text-primary">
                <Wallet className="size-4" aria-hidden="true" />
              </span>
              <h3 className="text-sm font-semibold text-base-content group-hover:text-primary transition-colors">
                Utang
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-base-content/70">
              Pantau sisa utang pembeli dan catat pembayaran cicilan hingga lunas.
            </p>
          </Link>
        </div>
      </div>

      {isAdmin && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-base-content/70">
            Menu Admin
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                title: 'Laporan',
                desc: 'Lihat ringkasan penjualan harian & bulanan, grafik, utang, barang masuk, dan stok.',
                to: '/laporan' as const,
                icon: BarChart3,
              },
              {
                title: 'Akun Kasir',
                desc: 'Buat, ubah, nonaktifkan, dan aktifkan kembali akun kasir.',
                to: '/akun-kasir' as const,
                icon: Users,
              },
              {
                title: 'Pengaturan',
                desc: 'Ubah nama aplikasi dan batas jumlah akun kasir aktif.',
                to: '/pengaturan' as const,
                icon: Settings,
              },
            ].map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.title}
                  to={item.to}
                  className="group rounded-box border border-base-300 bg-base-100 p-4 space-y-2 transition-colors hover:border-primary/50 hover:bg-base-200/40"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-9 items-center justify-center rounded-box bg-primary/10 text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-semibold text-base-content group-hover:text-primary transition-colors">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-base-content/70">
                    {item.desc}
                  </p>
                </Link>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
