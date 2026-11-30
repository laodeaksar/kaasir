import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/atoms/Button'
import { MonthlySalesChart } from '@/components/organisms/reports/MonthlySalesChart'
import { getErrorMessage } from '@/lib/api-client'
import { formatNumber, formatRupiah } from '@/lib/format'
import {
  formatWitaMonthLabel,
  getCurrentMonthWita,
  getTodayWita,
} from '@/lib/wita'
import { useReportSummaryQuery } from '@/queries/reports'

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  const totalMonths = year * 12 + (month - 1) + deltaMonths
  const nextYear = Math.floor(totalMonths / 12)
  const nextMonth = (totalMonths % 12) + 1
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`
}

function DashboardSalesSkeleton() {
  return (
    <div
      className="space-y-4"
      aria-busy="true"
      aria-label="Memuat grafik penjualan bulanan"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-box border border-base-300 bg-base-100 p-4 space-y-2.5"
          >
            <div className="skeleton h-3.5 w-24" />
            <div className="skeleton h-6 w-36" />
            <div className="skeleton h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="rounded-box border border-base-300 bg-base-100 p-5 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="skeleton h-4 w-52" />
            <div className="skeleton h-3 w-72 max-w-full" />
          </div>
          <div className="skeleton h-3.5 w-40" />
        </div>
        <div className="skeleton h-[260px] w-full rounded-box" />
      </div>
    </div>
  )
}

export function MonthlySalesDashboard() {
  const currentMonth = useMemo(() => getCurrentMonthWita(), [])
  const today = useMemo(() => getTodayWita(), [])
  const [selectedMonth, setSelectedMonth] = useState(currentMonth)

  const summaryQuery = useReportSummaryQuery({
    jenis: 'bulanan',
    tanggal: today,
    bulan: selectedMonth,
  })

  const isCurrentMonth = selectedMonth >= currentMonth
  const monthLabel = formatWitaMonthLabel(selectedMonth)
  const summary = summaryQuery.data

  const activeDaysStats = useMemo(() => {
    if (!summary) {
      return { activeDays: 0, averagePerActiveDay: 0 }
    }
    const activeDays = summary.dailySalesSeries.filter(
      (point) => point.totalSales > 0,
    ).length
    const averagePerActiveDay =
      activeDays > 0 ? Math.round(summary.sales.totalSales / activeDays) : 0
    return { activeDays, averagePerActiveDay }
  }, [summary])

  return (
    <section
      aria-labelledby="dashboard-penjualan-bulanan-heading"
      className="space-y-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="dashboard-penjualan-bulanan-heading"
            className="text-base font-bold text-base-content"
          >
            Ringkasan Penjualan Bulanan
          </h2>
          <p className="text-xs text-base-content/70 mt-0.5">
            Pantau tren omzet harian dan perbandingan tunai maupun utang untuk
            pemilik toko.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="join border border-base-300 rounded-field bg-base-100"
            role="group"
            aria-label="Pilih bulan penjualan"
          >
            <button
              type="button"
              onClick={() =>
                setSelectedMonth((prev) => shiftMonthKey(prev, -1))
              }
              className="btn btn-ghost btn-sm join-item min-h-9 px-2.5"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>

            <span className="join-item inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-base-content whitespace-nowrap">
              <CalendarRange
                className="size-3.5 text-primary shrink-0"
                aria-hidden="true"
              />
              <span>{monthLabel}</span>
            </span>

            <button
              type="button"
              disabled={isCurrentMonth}
              onClick={() =>
                setSelectedMonth((prev) => {
                  const next = shiftMonthKey(prev, 1)
                  return next > currentMonth ? currentMonth : next
                })
              }
              className="btn btn-ghost btn-sm join-item min-h-9 px-2.5"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>

          {!isCurrentMonth && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedMonth(currentMonth)}
            >
              Bulan Ini
            </Button>
          )}

          <Link
            to="/laporan"
            search={{ jenis: 'bulanan', bulan: selectedMonth }}
            className="btn btn-outline btn-sm min-h-9 gap-1.5"
          >
            <span>Laporan Lengkap</span>
            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {summaryQuery.isPending ? (
        <DashboardSalesSkeleton />
      ) : summaryQuery.isError ? (
        <div
          role="alert"
          className="rounded-box border border-error/30 bg-base-100 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 size-5 shrink-0 text-error"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-base-content">
                Gagal memuat grafik penjualan bulanan
              </p>
              <p className="text-xs text-base-content/75">
                {getErrorMessage(
                  summaryQuery.error,
                  'Terjadi kendala saat mengambil ringkasan penjualan.',
                )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void summaryQuery.refetch()}
            leftIcon={<RefreshCw className="size-4" aria-hidden="true" />}
          >
            Coba Lagi
          </Button>
        </div>
      ) : summary ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-base-content/70">
                <span>Total Penjualan</span>
                <span className="flex size-7 items-center justify-center rounded-field bg-primary/10 text-primary">
                  <TrendingUp className="size-3.5" aria-hidden="true" />
                </span>
              </div>
              <p className="text-lg font-bold text-base-content tabular-nums">
                {formatRupiah(summary.sales.totalSales)}
              </p>
              <p className="text-xs text-base-content/65 tabular-nums">
                {formatNumber(summary.sales.transactionCount)} transaksi pada{' '}
                {summary.period.label}
              </p>
            </div>

            <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-base-content/70">
                <span>Penjualan Tunai (Lunas)</span>
                <span className="flex size-7 items-center justify-center rounded-field bg-success/10 text-success">
                  <Banknote className="size-3.5" aria-hidden="true" />
                </span>
              </div>
              <p className="text-lg font-bold text-success tabular-nums">
                {formatRupiah(summary.sales.paidTotal)}
              </p>
              <p className="text-xs text-base-content/65 tabular-nums">
                {formatNumber(summary.sales.paidCount)} transaksi tunai
              </p>
            </div>

            <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-base-content/70">
                <span>Penjualan Utang</span>
                <span className="flex size-7 items-center justify-center rounded-field bg-warning/15 text-warning">
                  <Wallet className="size-3.5" aria-hidden="true" />
                </span>
              </div>
              <p className="text-lg font-bold text-base-content tabular-nums">
                {formatRupiah(summary.sales.debtTotal)}
              </p>
              <p className="text-xs text-base-content/65 tabular-nums">
                {formatNumber(summary.sales.debtCount)} transaksi · Sisa utang:{' '}
                {formatRupiah(summary.debts.currentRemainingDebt)}
              </p>
            </div>

            <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-base-content/70">
                <span>Rata-rata / Hari Aktif</span>
                <span className="flex size-7 items-center justify-center rounded-field bg-info/15 text-info">
                  <ShoppingBag className="size-3.5" aria-hidden="true" />
                </span>
              </div>
              <p className="text-lg font-bold text-base-content tabular-nums">
                {formatRupiah(activeDaysStats.averagePerActiveDay)}
              </p>
              <p className="text-xs text-base-content/65 tabular-nums">
                {formatNumber(activeDaysStats.activeDays)} hari ada transaksi
              </p>
            </div>
          </div>

          <MonthlySalesChart
            data={summary.dailySalesSeries}
            monthLabel={summary.period.label}
            emptyAction={
              <Link
                to="/kasir"
                search={{ kembali: '/' }}
                className="btn btn-primary min-h-11 gap-2"
              >
                <ShoppingCart className="size-4 shrink-0" aria-hidden="true" />
                <span>Mulai Transaksi di Kasir</span>
              </Link>
            }
          />
        </div>
      ) : null}
    </section>
  )
}
