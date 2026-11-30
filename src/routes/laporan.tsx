import { useMemo } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  AlertCircle,
  Banknote,
  Calendar,
  CalendarRange,
  CheckCircle2,
  Clock,
  Package,
  PackagePlus,
  Plus,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Badge } from '@/components/atoms/Badge'
import { Button } from '@/components/atoms/Button'
import { Skeleton } from '@/components/atoms/Skeleton'
import { EmptyState } from '@/components/molecules/EmptyState'
import { HeaderButton } from '@/components/molecules/HeaderButton'
import { PageHeader } from '@/components/molecules/PageHeader'
import {
  DataTable,
  DataTableSearch,
  DataTableToolbar,
} from '@/components/organisms/data-table'
import { MonthlySalesChart } from '@/components/organisms/reports/MonthlySalesChart'
import {
  createBestSellerColumns,
  createCurrentStockColumns,
  createStockInColumns,
} from '@/components/organisms/reports/columns'
import { getErrorMessage } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { formatNumber, formatRupiah } from '@/lib/format'
import { requireAdminRole } from '@/lib/route-guards'
import {
  STORE_TIMEZONE_LABEL,
  formatWitaDateLabel,
  formatWitaMonthLabel,
  getCurrentMonthWita,
  getTodayWita,
} from '@/lib/wita'
import {
  useReportDetailsQuery,
  useReportSummaryQuery,
} from '@/queries/reports'
import type {
  BestSellerRow,
  CurrentStockRow,
  StockInReportRow,
} from '@/queries/reports'
import { reportsSearchSchema } from '@/validators/reports'
import type { ReportDetailTab, ReportType } from '@/validators/reports'

export const Route = createFileRoute('/laporan')({
  beforeLoad: ({ context }) => {
    const session = requireAdminRole(context)
    return { session }
  },
  validateSearch: reportsSearchSchema,
  component: LaporanPage,
})

const REPORT_TYPE_OPTIONS: ReadonlyArray<{
  value: ReportType
  label: string
}> = [
  { value: 'harian', label: 'Harian' },
  { value: 'bulanan', label: 'Bulanan' },
]

const DETAIL_TAB_OPTIONS: ReadonlyArray<{
  value: ReportDetailTab
  label: string
}> = [
  { value: 'terlaris', label: 'Barang Terlaris' },
  { value: 'barang_masuk', label: 'Barang Masuk' },
  { value: 'stok', label: 'Stok Saat Ini' },
]

const EMPTY_BEST_SELLERS: Array<BestSellerRow> = []
const EMPTY_STOCK_IN: Array<StockInReportRow> = []
const EMPTY_CURRENT_STOCK: Array<CurrentStockRow> = []

function LaporanPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })

  const summaryQuery = useReportSummaryQuery({
    jenis: search.jenis,
    tanggal: search.tanggal,
    bulan: search.bulan,
  })

  const detailsQuery = useReportDetailsQuery({
    jenis: search.jenis,
    tanggal: search.tanggal,
    bulan: search.bulan,
    rincian: search.rincian,
    q: search.q,
    halaman: search.halaman,
  })

  const bestSellerColumns = useMemo(() => createBestSellerColumns(), [])
  const stockInColumns = useMemo(() => createStockInColumns(), [])
  const currentStockColumns = useMemo(() => createCurrentStockColumns(), [])

  const activePeriodLabel =
    summaryQuery.data?.period.label ??
    (search.jenis === 'bulanan'
      ? formatWitaMonthLabel(search.bulan)
      : formatWitaDateLabel(search.tanggal))

  const handleReportTypeChange = (nextJenis: ReportType) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        jenis: nextJenis,
        halaman: 1,
      }),
      replace: true,
    })
  }

  const handleDateChange = (nextTanggal: string) => {
    if (!nextTanggal) {
      return
    }
    void navigate({
      search: (prev) => ({
        ...prev,
        tanggal: nextTanggal,
        halaman: 1,
      }),
      replace: true,
    })
  }

  const handleMonthChange = (nextBulan: string) => {
    if (!nextBulan) {
      return
    }
    void navigate({
      search: (prev) => ({
        ...prev,
        bulan: nextBulan,
        halaman: 1,
      }),
      replace: true,
    })
  }

  const handleJumpToCurrentPeriod = () => {
    if (search.jenis === 'bulanan') {
      handleMonthChange(getCurrentMonthWita())
    } else {
      handleDateChange(getTodayWita())
    }
  }

  const handleDetailTabChange = (nextRincian: ReportDetailTab) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        rincian: nextRincian,
        q: '',
        halaman: 1,
      }),
      replace: true,
    })
  }

  const handleSearchChange = (nextQ: string) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        q: nextQ,
        halaman: 1,
      }),
      replace: true,
    })
  }

  const handlePageChange = (nextPage: number) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        halaman: nextPage,
      }),
    })
  }

  const handleRefreshAll = () => {
    void summaryQuery.refetch()
    void detailsQuery.refetch()
  }

  const isRefreshing =
    (summaryQuery.isFetching && !summaryQuery.isPending) ||
    (detailsQuery.isFetching && !detailsQuery.isPending)

  const summary = summaryQuery.data
  const hasActiveSearch = search.q.length > 0
  const isPeriodEmpty =
    summary !== undefined &&
    summary.sales.transactionCount === 0 &&
    summary.debts.paymentsCount === 0 &&
    summary.stockIn.entryCount === 0

  const bestSellerRows =
    detailsQuery.data?.rincian === 'terlaris'
      ? detailsQuery.data.data
      : EMPTY_BEST_SELLERS

  const stockInRows =
    detailsQuery.data?.rincian === 'barang_masuk'
      ? detailsQuery.data.data
      : EMPTY_STOCK_IN

  const currentStockRows =
    detailsQuery.data?.rincian === 'stok'
      ? detailsQuery.data.data
      : EMPTY_CURRENT_STOCK

  const detailErrorMessage = detailsQuery.isError
    ? getErrorMessage(detailsQuery.error, 'Gagal memuat rincian laporan.')
    : undefined

  const detailToolbar = (
    <DataTableToolbar
      search={
        <DataTableSearch
          value={search.q}
          onChange={handleSearchChange}
          placeholder="Cari nama barang..."
        />
      }
      filters={
        <div
          className="join flex-wrap"
          role="tablist"
          aria-label="Pilih rincian laporan"
        >
          {DETAIL_TAB_OPTIONS.map((tab) => {
            const active = search.rincian === tab.value
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleDetailTabChange(tab.value)}
                className={cn(
                  'btn join-item btn-sm min-h-11 px-3.5',
                  active
                    ? 'btn-primary'
                    : 'btn-ghost border border-base-300 bg-base-100 text-base-content/80',
                )}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      }
    />
  )

  return (
    <section className="space-y-6">
      <PageHeader
        title="Laporan"
        description="Ringkasan penjualan, pembayaran utang, barang masuk, dan stok saat ini (hanya baca, khusus admin)."
        action={
          <HeaderButton
            icon={
              <RefreshCw
                className={cn('size-4', isRefreshing && 'animate-spin')}
                aria-hidden="true"
              />
            }
            onClick={handleRefreshAll}
            disabled={isRefreshing}
          >
            Muat Ulang
          </HeaderButton>
        }
      />

      {/* Kontrol Periode Laporan */}
      <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="join"
              role="group"
              aria-label="Pilih jenis laporan"
            >
              {REPORT_TYPE_OPTIONS.map((opt) => {
                const active = search.jenis === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleReportTypeChange(opt.value)}
                    aria-pressed={active}
                    className={cn(
                      'btn join-item btn-sm min-h-11 px-4',
                      active
                        ? 'btn-primary'
                        : 'btn-ghost border border-base-300 bg-base-100 text-base-content/80',
                    )}
                  >
                    {opt.value === 'harian' ? (
                      <Calendar className="size-4" aria-hidden="true" />
                    ) : (
                      <CalendarRange className="size-4" aria-hidden="true" />
                    )}
                    <span>{opt.label}</span>
                  </button>
                )
              })}
            </div>

            {search.jenis === 'harian' ? (
              <label className="flex items-center gap-2 text-sm">
                <span className="sr-only">Pilih tanggal laporan</span>
                <input
                  type="date"
                  value={search.tanggal}
                  onChange={(event) => handleDateChange(event.target.value)}
                  className="input input-bordered min-h-11 text-sm tabular-nums"
                  aria-label="Tanggal laporan"
                />
              </label>
            ) : (
              <label className="flex items-center gap-2 text-sm">
                <span className="sr-only">Pilih bulan laporan</span>
                <input
                  type="month"
                  value={search.bulan}
                  onChange={(event) => handleMonthChange(event.target.value)}
                  className="input input-bordered min-h-11 text-sm tabular-nums"
                  aria-label="Bulan laporan"
                />
              </label>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={handleJumpToCurrentPeriod}
            >
              {search.jenis === 'bulanan' ? 'Bulan Ini' : 'Hari Ini'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-base-content/70">
            <Badge tone="neutral">
              <Clock className="mr-1 size-3" aria-hidden="true" />
              Zona waktu: {STORE_TIMEZONE_LABEL}
            </Badge>
            <span className="font-medium text-base-content">
              Periode: {activePeriodLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Ringkasan Angka */}
      {summaryQuery.isPending ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton variant="cards" rows={3} />
          <Skeleton variant="cards" rows={3} className="hidden sm:block" />
        </div>
      ) : summaryQuery.isError ? (
        <div
          role="alert"
          className="rounded-box border border-error/30 bg-error/10 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 size-5 shrink-0 text-error"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-base-content">
                Gagal memuat ringkasan laporan
              </p>
              <p className="text-xs text-base-content/75">
                {getErrorMessage(
                  summaryQuery.error,
                  'Terjadi kesalahan saat menghitung laporan di server.',
                )}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void summaryQuery.refetch()}
          >
            Coba Lagi
          </Button>
        </div>
      ) : (
        summary && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {/* Total Penjualan */}
              <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-base-content/70">
                    Total Penjualan
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-box bg-primary/10 text-primary">
                    <TrendingUp className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="text-2xl font-bold text-base-content tabular-nums">
                  {formatRupiah(summary.sales.totalSales)}
                </p>
                <p className="text-xs text-base-content/65">
                  {formatNumber(summary.sales.transactionCount)} transaksi
                  (Lunas &amp; Utang)
                </p>
              </div>

              {/* Penjualan Lunas */}
              <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-base-content/70">
                    Penjualan Lunas
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-box bg-success/10 text-success">
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="text-2xl font-bold text-success tabular-nums">
                  {formatRupiah(summary.sales.paidTotal)}
                </p>
                <p className="text-xs text-base-content/65">
                  {formatNumber(summary.sales.paidCount)} transaksi dibayar
                  langsung
                </p>
              </div>

              {/* Penjualan Utang */}
              <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-base-content/70">
                    Penjualan Utang
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-box bg-warning/15 text-warning">
                    <ShoppingBag className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="text-2xl font-bold text-base-content tabular-nums">
                  {formatRupiah(summary.sales.debtTotal)}
                </p>
                <p className="text-xs text-base-content/65">
                  {formatNumber(summary.sales.debtCount)} transaksi dicatat
                  sebagai utang
                </p>
              </div>

              {/* Pembayaran Utang Diterima */}
              <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-base-content/70">
                    Pembayaran Utang Diterima
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-box bg-info/15 text-info">
                    <Banknote className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="text-2xl font-bold text-base-content tabular-nums">
                  {formatRupiah(summary.debts.paymentsReceived)}
                </p>
                <p className="text-xs text-base-content/65">
                  {formatNumber(summary.debts.paymentsCount)} kali pembayaran
                  pada periode ini
                </p>
              </div>

              {/* Total Sisa Utang Saat Ini */}
              <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-base-content/70">
                    Total Sisa Utang Saat Ini
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-box bg-error/10 text-error">
                    <Wallet className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p
                  className={cn(
                    'text-2xl font-bold tabular-nums',
                    summary.debts.currentRemainingDebt > 0
                      ? 'text-error'
                      : 'text-success',
                  )}
                >
                  {formatRupiah(summary.debts.currentRemainingDebt)}
                </p>
                <p className="text-xs text-base-content/65">
                  {formatNumber(summary.debts.unpaidCustomersCount)} pembeli
                  belum lunas (kondisi terkini)
                </p>
              </div>

              {/* Barang Masuk pada Periode */}
              <div className="rounded-box border border-base-300 bg-base-100 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-base-content/70">
                    Aktivitas Barang Masuk
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-box bg-base-200 text-base-content/80">
                    <PackagePlus className="size-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="text-2xl font-bold text-base-content tabular-nums">
                  {formatNumber(summary.stockIn.entryCount)} kali
                </p>
                <p className="text-xs text-base-content/65">
                  {formatNumber(summary.stockIn.uniqueProductsCount)} jenis
                  barang masuk (tanpa nilai rupiah)
                </p>
              </div>
            </div>

            {isPeriodEmpty && (
              <EmptyState
                icon={<Calendar className="size-6" aria-hidden="true" />}
                title={`Belum ada transaksi pada ${activePeriodLabel}`}
                description="Tidak ada penjualan, pembayaran utang, maupun barang masuk yang tercatat pada periode ini. Anda bisa memilih tanggal atau bulan lain di atas."
                className="py-8"
              />
            )}

            {/* Grafik Penjualan per Hari — HANYA tampil di Laporan Bulanan */}
            {search.jenis === 'bulanan' && (
              <MonthlySalesChart
                data={summary.dailySalesSeries}
                monthLabel={summary.period.label}
              />
            )}
          </div>
        )
      )}

      {/* Rincian Tabel */}
      <div className="space-y-3">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-base font-semibold text-base-content">
            Rincian Laporan
          </h2>
          <p className="text-xs text-base-content/65">
            {search.rincian === 'terlaris'
              ? `Urut dari jumlah barang terjual terbanyak pada ${activePeriodLabel}.`
              : search.rincian === 'barang_masuk'
                ? `Total jumlah barang masuk per barang pada ${activePeriodLabel} (tanpa harga beli).`
                : 'Menampilkan stok terkini seluruh barang yang terdaftar di toko.'}
          </p>
        </div>

        {search.rincian === 'terlaris' && (
          <DataTable
            columns={bestSellerColumns}
            data={bestSellerRows}
            total={detailsQuery.data?.total ?? 0}
            page={detailsQuery.data?.page ?? search.halaman}
            pageSize={detailsQuery.data?.pageSize}
            onPageChange={handlePageChange}
            getRowId={(row) => row.productId}
            isLoading={detailsQuery.isPending}
            isError={detailsQuery.isError}
            errorMessage={detailErrorMessage}
            onRetry={() => void detailsQuery.refetch()}
            hasActiveSearch={hasActiveSearch}
            toolbar={detailToolbar}
            emptyState={{
              icon: <ShoppingBag className="size-6" aria-hidden="true" />,
              title: 'Belum ada barang terjual',
              description: `Tidak ada transaksi penjualan yang tercatat pada ${activePeriodLabel}.`,
            }}
            searchEmptyState={{
              title: 'Barang tidak ditemukan',
              description:
                'Tidak ada barang terjual pada periode ini yang cocok dengan kata kunci pencarian.',
              onResetSearch: () => handleSearchChange(''),
            }}
          />
        )}

        {search.rincian === 'barang_masuk' && (
          <DataTable
            columns={stockInColumns}
            data={stockInRows}
            total={detailsQuery.data?.total ?? 0}
            page={detailsQuery.data?.page ?? search.halaman}
            pageSize={detailsQuery.data?.pageSize}
            onPageChange={handlePageChange}
            getRowId={(row) => row.productId}
            isLoading={detailsQuery.isPending}
            isError={detailsQuery.isError}
            errorMessage={detailErrorMessage}
            onRetry={() => void detailsQuery.refetch()}
            hasActiveSearch={hasActiveSearch}
            toolbar={detailToolbar}
            emptyState={{
              icon: <PackagePlus className="size-6" aria-hidden="true" />,
              title: 'Belum ada barang masuk',
              description: `Tidak ada pencatatan barang masuk pada ${activePeriodLabel}.`,
            }}
            searchEmptyState={{
              title: 'Barang tidak ditemukan',
              description:
                'Tidak ada barang masuk pada periode ini yang cocok dengan kata kunci pencarian.',
              onResetSearch: () => handleSearchChange(''),
            }}
          />
        )}

        {search.rincian === 'stok' && (
          <DataTable
            columns={currentStockColumns}
            data={currentStockRows}
            total={detailsQuery.data?.total ?? 0}
            page={detailsQuery.data?.page ?? search.halaman}
            pageSize={detailsQuery.data?.pageSize}
            onPageChange={handlePageChange}
            getRowId={(row) => row.productId}
            isLoading={detailsQuery.isPending}
            isError={detailsQuery.isError}
            errorMessage={detailErrorMessage}
            onRetry={() => void detailsQuery.refetch()}
            hasActiveSearch={hasActiveSearch}
            toolbar={detailToolbar}
            emptyState={{
              icon: <Package className="size-6" aria-hidden="true" />,
              title: 'Belum ada data barang',
              description:
                'Daftar stok saat ini akan tampil setelah barang ditambahkan di menu Data Barang.',
              action: (
                <Link
                  to="/barang"
                  search={{ aksi: 'tambah', kembali: '/laporan' }}
                  className="btn btn-primary min-h-11 gap-2"
                >
                  <Plus className="size-4 shrink-0" aria-hidden="true" />
                  <span>Tambah Barang</span>
                </Link>
              ),
            }}
            searchEmptyState={{
              title: 'Barang tidak ditemukan',
              description:
                'Tidak ada barang yang cocok dengan kata kunci pencarian Anda.',
              onResetSearch: () => handleSearchChange(''),
            }}
          />
        )}
      </div>
    </section>
  )
}
