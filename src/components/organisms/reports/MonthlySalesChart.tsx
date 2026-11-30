import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { barY, defineChart } from '@tanstack/charts'
import { Chart } from '@tanstack/charts/react/tooltip'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { tooltip } from '@tanstack/charts/tooltip'
import { BarChart3 } from 'lucide-react'
import { EmptyState } from '@/components/molecules/EmptyState'
import { formatNumber, formatRupiah } from '@/lib/format'
import { formatCompactRupiah, formatWitaDateLabel } from '@/lib/wita'
import type { DailySalesPoint } from '@/queries/reports'

export interface MonthlySalesChartProps {
  data: ReadonlyArray<DailySalesPoint>
  monthLabel: string
  emptyAction?: ReactNode
}

export function MonthlySalesChart({
  data,
  monthLabel,
  emptyAction,
}: MonthlySalesChartProps) {
  const stats = useMemo(() => {
    let maxSales = 0
    let activeDays = 0
    let peakDay: DailySalesPoint | null = null

    for (const point of data) {
      if (point.totalSales > 0) {
        activeDays += 1
      }
      if (point.totalSales > maxSales) {
        maxSales = point.totalSales
        peakDay = point
      }
    }

    return { maxSales, activeDays, peakDay }
  }, [data])

  const definition = useMemo(() => {
    const dayLabels = data.map((point) => String(point.dayNumber))
    const yMax = stats.maxSales > 0 ? stats.maxSales : 100_000

    return defineChart({
      marks: [
        barY(data, {
          id: 'daily-sales',
          x: (d) => String(d.dayNumber),
          y: 'totalSales',
          key: 'dateKey',
          fill: 'var(--color-primary)',
          radius: { end: 4 },
          maxThickness: 28,
        }),
      ],
      scales: {
        x: {
          scale: scaleBand<string>().domain(dayLabels).padding(0.28),
          axis: {
            line: {
              stroke: 'var(--color-base-300)',
              strokeWidth: 1,
            },
            ticks: {
              line: false,
              padding: 6,
            },
            tickLabels: {
              thin: {
                minGap: 18,
                priority: 'ends',
              },
              fontSize: 11,
            },
          },
        },
        y: {
          scale: scaleLinear().domain([0, yMax]),
          nice: true,
          grid: {
            stroke: 'var(--color-base-300)',
            strokeOpacity: 0.7,
          },
          axis: {
            line: false,
            ticks: {
              count: 4,
              line: false,
              padding: 8,
              format: (value) => formatCompactRupiah(Number(value)),
            },
            tickLabels: {
              fontSize: 11,
            },
          },
        },
      },
      theme: {
        foreground: 'var(--color-base-content)',
        muted: 'color-mix(in oklab, var(--color-base-content) 65%, transparent)',
        grid: 'var(--color-base-300)',
        background: 'transparent',
        palette: ['var(--color-primary)'],
        focusRing: {
          fill: 'var(--color-base-100)',
          stroke: 'var(--color-primary)',
          strokeWidth: 2,
          radius: 4,
        },
      },
      margin: {
        top: 14,
        right: 12,
        bottom: 28,
        left: 70,
      },
      focus: 'nearest-x',
      tooltip: {
        use: tooltip,
        placement: 'auto',
        offset: 10,
      },
    })
  }, [data, stats.maxSales])

  if (stats.maxSales <= 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="size-6" aria-hidden="true" />}
        title={`Belum ada penjualan pada ${monthLabel}`}
        description="Grafik penjualan per hari akan tampil otomatis setelah ada transaksi penjualan pada bulan ini."
        action={emptyAction}
      />
    )
  }

  return (
    <div className="rounded-box border border-base-300 bg-base-100 p-4 sm:p-5 space-y-4">
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-base-content">
            Grafik Penjualan Harian ({monthLabel})
          </h2>
          <p className="text-xs text-base-content/70">
            Total penjualan per tanggal (Lunas &amp; Utang, zona waktu WITA).
            Arahkan kursor atau ketuk batang untuk melihat rincian tanggal.
          </p>
        </div>
        {stats.peakDay && (
          <div className="text-xs text-base-content/75 sm:text-right">
            <span>Hari tertinggi: </span>
            <span className="font-semibold text-base-content">
              {formatWitaDateLabel(stats.peakDay.dateKey)}
            </span>{' '}
            <span className="font-semibold text-primary tabular-nums">
              ({formatRupiah(stats.peakDay.totalSales)})
            </span>
          </div>
        )}
      </div>

      <div className="w-full min-w-0">
        <Chart
          definition={definition}
          height={260}
          ariaLabel={`Grafik batang penjualan harian bulan ${monthLabel}`}
          ariaDescription={`Menampilkan total penjualan per hari selama ${monthLabel} dengan ${stats.activeDays} hari bertransaksi.`}
          className="w-full select-none"
          renderTooltipBody={({ primaryPoint }) => {
            const datum = primaryPoint?.datum
            if (!datum) {
              return null
            }

            return (
              <div className="rounded-box border border-base-300 bg-base-100 px-3 py-2 text-xs text-base-content shadow-md space-y-1">
                <p className="font-semibold text-base-content">
                  {formatWitaDateLabel(datum.dateKey)}
                </p>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-base-content/70">Penjualan</span>
                  <span className="font-bold text-primary tabular-nums">
                    {formatRupiah(datum.totalSales)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-base-content/70">Transaksi</span>
                  <span className="font-medium tabular-nums">
                    {formatNumber(datum.transactionCount)} transaksi
                  </span>
                </div>
              </div>
            )
          }}
        />
      </div>

      <p className="text-xs text-base-content/60">
        Sumbu bawah menunjukkan tanggal (1–{data.length}). Total hari ada
        penjualan: <span className="font-medium text-base-content">{stats.activeDays}</span> hari.
      </p>
    </div>
  )
}
