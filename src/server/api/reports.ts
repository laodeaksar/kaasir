import { asc, count, eq, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { formatProductLabel } from '@/lib/products'
import {
  STORE_TIMEZONE,
  STORE_TIMEZONE_LABEL,
  formatWitaDateLabel,
  formatWitaMonthLabel,
  getWitaDayRange,
  getWitaMonthRange,
} from '@/lib/wita'
import { getDb, isDatabaseConfigured } from '@/server/db'
import { extractQueryRows } from '@/server/db/errors'
import * as schema from '@/server/db/schema'
import { reportPeriodSchema, reportsSearchSchema } from '@/validators/reports'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'
import { requireAdmin, requireAuth } from './middleware'
import type { ApiEnv } from './middleware'

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

function toIsoStringOrNull(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null
  }
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export const reportsApi = new Hono<ApiEnv>()

// Seluruh endpoint laporan khusus ADMIN dan bersifat hanya-baca (GET)
reportsApi.use('*', requireAuth, requireAdmin)

// Ringkasan angka laporan harian atau bulanan (+ grafik per hari khusus bulanan)
reportsApi.get('/summary', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const period = v.parse(reportPeriodSchema, {
    jenis: c.req.query('jenis'),
    tanggal: c.req.query('tanggal'),
    bulan: c.req.query('bulan'),
  })

  const range =
    period.jenis === 'bulanan'
      ? getWitaMonthRange(period.bulan)
      : getWitaDayRange(period.tanggal)

  const db = getDb()
  const startIso = range.start.toISOString()
  const endExclusiveIso = range.endExclusive.toISOString()

  const [salesAggResult, paymentsAggResult, currentDebtResult, stockInAggResult, dailySeriesResult] =
    await Promise.all([
      // 1. Ringkasan penjualan pada periode terpilih (WITA)
      db.execute(sql`
        SELECT
          COALESCE(SUM(s.total), 0)::bigint AS total_sales,
          COUNT(*)::int AS transaction_count,
          COALESCE(SUM(s.total) FILTER (WHERE s.payment_status = 'lunas'), 0)::bigint AS paid_total,
          COUNT(*) FILTER (WHERE s.payment_status = 'lunas')::int AS paid_count,
          COALESCE(SUM(s.total) FILTER (WHERE s.payment_status <> 'lunas'), 0)::bigint AS debt_total,
          COUNT(*) FILTER (WHERE s.payment_status <> 'lunas')::int AS debt_count
        FROM sales s
        WHERE s.sale_date >= ${startIso}::timestamptz
          AND s.sale_date < ${endExclusiveIso}::timestamptz
      `),

      // 2. Pembayaran utang yang diterima pada periode terpilih (WITA)
      db.execute(sql`
        SELECT
          COALESCE(SUM(dp.amount), 0)::bigint AS payments_received,
          COUNT(*)::int AS payments_count
        FROM debt_payments dp
        WHERE dp.payment_date >= ${startIso}::timestamptz
          AND dp.payment_date < ${endExclusiveIso}::timestamptz
      `),

      // 3. Total sisa utang saat ini (sepanjang waktu, dihitung dari catatan)
      db.execute(sql`
        WITH debt_sales AS (
          SELECT
            s.customer_id,
            COALESCE(SUM(s.total), 0)::bigint AS total_debt
          FROM sales s
          WHERE s.payment_status <> 'lunas' AND s.customer_id IS NOT NULL
          GROUP BY s.customer_id
        ),
        payments AS (
          SELECT
            dp.customer_id,
            COALESCE(SUM(dp.amount), 0)::bigint AS total_paid
          FROM debt_payments dp
          GROUP BY dp.customer_id
        ),
        remaining AS (
          SELECT
            GREATEST(ds.total_debt - COALESCE(p.total_paid, 0), 0)::bigint AS remaining_debt
          FROM debt_sales ds
          LEFT JOIN payments p ON p.customer_id = ds.customer_id
        )
        SELECT
          COUNT(*) FILTER (WHERE remaining_debt > 0)::int AS unpaid_customers_count,
          COALESCE(SUM(remaining_debt), 0)::bigint AS current_remaining_debt
        FROM remaining
      `),

      // 4. Ringkasan barang masuk pada periode terpilih (tanpa nilai rupiah)
      db.execute(sql`
        SELECT
          COUNT(*)::int AS entry_count,
          COUNT(DISTINCT se.product_id)::int AS unique_products_count
        FROM stock_entries se
        WHERE se.entry_date >= ${range.entryDateStart}
          AND se.entry_date <= ${range.entryDateEnd}
      `),

      // 5. Grafik penjualan per hari (HANYA untuk laporan bulanan, dikelompokkan dalam zona waktu WITA)
      period.jenis === 'bulanan'
        ? db.execute(sql`
            SELECT
              TO_CHAR(s.sale_date AT TIME ZONE 'Asia/Makassar', 'YYYY-MM-DD') AS day_key,
              COALESCE(SUM(s.total), 0)::bigint AS total_sales,
              COUNT(*)::int AS transaction_count
            FROM sales s
            WHERE s.sale_date >= ${startIso}::timestamptz
              AND s.sale_date < ${endExclusiveIso}::timestamptz
            GROUP BY 1
            ORDER BY 1 ASC
          `)
        : Promise.resolve([]),
    ])

  const salesRow = extractQueryRows<{
    total_sales: string | number
    transaction_count: string | number
    paid_total: string | number
    paid_count: string | number
    debt_total: string | number
    debt_count: string | number
  }>(salesAggResult)[0]

  const paymentRow = extractQueryRows<{
    payments_received: string | number
    payments_count: string | number
  }>(paymentsAggResult)[0]

  const currentDebtRow = extractQueryRows<{
    unpaid_customers_count: string | number
    current_remaining_debt: string | number
  }>(currentDebtResult)[0]

  const stockInRow = extractQueryRows<{
    entry_count: string | number
    unique_products_count: string | number
  }>(stockInAggResult)[0]

  let dailySalesSeries: Array<{
    dateKey: string
    dayNumber: number
    totalSales: number
    transactionCount: number
  }> = []

  if (period.jenis === 'bulanan') {
    const rawDaily = extractQueryRows<{
      day_key: string
      total_sales: string | number
      transaction_count: string | number
    }>(dailySeriesResult)
    const dailyMap = new Map(
      rawDaily.map((item) => [
        item.day_key,
        {
          totalSales: Number(item.total_sales),
          transactionCount: Number(item.transaction_count),
        },
      ]),
    )

    dailySalesSeries = range.allDateKeys.map((dateKey, index) => {
      const existing = dailyMap.get(dateKey)
      return {
        dateKey,
        dayNumber: index + 1,
        totalSales: existing?.totalSales ?? 0,
        transactionCount: existing?.transactionCount ?? 0,
      }
    })
  }

  return c.json({
    data: {
      period: {
        jenis: period.jenis,
        tanggal: period.tanggal,
        bulan: period.bulan,
        label:
          period.jenis === 'bulanan'
            ? formatWitaMonthLabel(period.bulan)
            : formatWitaDateLabel(period.tanggal),
        timezone: STORE_TIMEZONE,
        timezoneLabel: STORE_TIMEZONE_LABEL,
        startIso: range.start.toISOString(),
        endExclusiveIso: range.endExclusive.toISOString(),
      },
      sales: {
        totalSales: Number(salesRow?.total_sales ?? 0),
        transactionCount: Number(salesRow?.transaction_count ?? 0),
        paidTotal: Number(salesRow?.paid_total ?? 0),
        paidCount: Number(salesRow?.paid_count ?? 0),
        debtTotal: Number(salesRow?.debt_total ?? 0),
        debtCount: Number(salesRow?.debt_count ?? 0),
      },
      debts: {
        paymentsReceived: Number(paymentRow?.payments_received ?? 0),
        paymentsCount: Number(paymentRow?.payments_count ?? 0),
        currentRemainingDebt: Number(currentDebtRow?.current_remaining_debt ?? 0),
        unpaidCustomersCount: Number(
          currentDebtRow?.unpaid_customers_count ?? 0,
        ),
      },
      stockIn: {
        entryCount: Number(stockInRow?.entry_count ?? 0),
        uniqueProductsCount: Number(stockInRow?.unique_products_count ?? 0),
      },
      dailySalesSeries,
    },
  })
})

// Rincian laporan untuk DataTable reusable (terlaris | barang_masuk | stok), server-side search & pagination
reportsApi.get('/details', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const query = v.parse(reportsSearchSchema, {
    jenis: c.req.query('jenis'),
    tanggal: c.req.query('tanggal'),
    bulan: c.req.query('bulan'),
    rincian: c.req.query('rincian'),
    q: c.req.query('q'),
    halaman: c.req.query('halaman'),
  })

  const range =
    query.jenis === 'bulanan'
      ? getWitaMonthRange(query.bulan)
      : getWitaDayRange(query.tanggal)

  const db = getDb()
  const startIso = range.start.toISOString()
  const endExclusiveIso = range.endExclusive.toISOString()
  const offset = (query.halaman - 1) * DEFAULT_PAGE_SIZE
  const searchPattern = query.q ? `%${escapeIlikePattern(query.q)}%` : null

  if (query.rincian === 'terlaris') {
    const searchSql = searchPattern
      ? sql`AND pn.name ILIKE ${searchPattern} ESCAPE '\\'`
      : sql``

    const [rowsResult, countResult] = await Promise.all([
      db.execute(sql`
        SELECT
          p.id AS product_id,
          pn.name AS product_name,
          p.type AS product_type,
          p.content_size AS content_size,
          pn.base_unit AS base_unit,
          COALESCE(SUM(si.quantity), 0)::numeric(12,1) AS total_quantity,
          COALESCE(SUM(si.base_quantity), 0)::numeric(12,1) AS total_base_quantity,
          COALESCE(SUM(ROUND(si.quantity * si.unit_price)), 0)::bigint AS total_revenue,
          COUNT(DISTINCT s.id)::int AS transaction_count
        FROM sale_items si
        INNER JOIN sales s ON s.id = si.sale_id
        INNER JOIN products p ON p.id = si.product_id
        INNER JOIN product_names pn ON pn.id = p.product_name_id
        WHERE s.sale_date >= ${startIso}::timestamptz
          AND s.sale_date < ${endExclusiveIso}::timestamptz
          ${searchSql}
        GROUP BY p.id, pn.name, p.type, p.content_size, pn.base_unit
        ORDER BY total_base_quantity DESC, total_revenue DESC, pn.name ASC
        LIMIT ${DEFAULT_PAGE_SIZE}
        OFFSET ${offset}
      `),
      db.execute(sql`
        SELECT COUNT(DISTINCT p.id)::int AS total
        FROM sale_items si
        INNER JOIN sales s ON s.id = si.sale_id
        INNER JOIN products p ON p.id = si.product_id
        INNER JOIN product_names pn ON pn.id = p.product_name_id
        WHERE s.sale_date >= ${startIso}::timestamptz
          AND s.sale_date < ${endExclusiveIso}::timestamptz
          ${searchSql}
      `),
    ])

    const rows = extractQueryRows<{
      product_id: string
      product_name: string
      product_type: schema.ProductType
      content_size: number
      base_unit: schema.BaseUnit
      total_quantity: string | number
      total_base_quantity: string | number
      total_revenue: string | number
      transaction_count: string | number
    }>(rowsResult)
    const countRow = extractQueryRows<{ total: string | number }>(countResult)[0]

    return c.json({
      rincian: 'terlaris' as const,
      data: rows.map((row) => ({
        productId: row.product_id,
        productName: formatProductLabel({
          productName: row.product_name,
          type: row.product_type,
          contentSize: Number(row.content_size),
        }),
        unit: row.product_type,
        baseUnit: row.base_unit,
        totalQuantity: Number(row.total_quantity),
        totalBaseQuantity: Number(row.total_base_quantity),
        totalRevenue: Number(row.total_revenue),
        transactionCount: Number(row.transaction_count),
      })),
      total: Number(countRow?.total ?? 0),
      page: query.halaman,
      pageSize: DEFAULT_PAGE_SIZE,
    })
  }

  if (query.rincian === 'barang_masuk') {
    const searchSql = searchPattern
      ? sql`AND pn.name ILIKE ${searchPattern} ESCAPE '\\'`
      : sql``

    const [rowsResult, countResult] = await Promise.all([
      db.execute(sql`
        SELECT
          p.id AS product_id,
          pn.name AS product_name,
          p.type AS product_type,
          p.content_size AS content_size,
          pn.base_unit AS base_unit,
          COALESCE(SUM(se.quantity), 0)::numeric(12,1) AS total_quantity,
          COALESCE(SUM(se.base_quantity), 0)::numeric(12,1) AS total_base_quantity,
          COUNT(*)::int AS entry_count,
          MAX(se.entry_date) AS last_entry_date
        FROM stock_entries se
        INNER JOIN products p ON p.id = se.product_id
        INNER JOIN product_names pn ON pn.id = p.product_name_id
        WHERE se.entry_date >= ${range.entryDateStart}
          AND se.entry_date <= ${range.entryDateEnd}
          ${searchSql}
        GROUP BY p.id, pn.name, p.type, p.content_size, pn.base_unit
        ORDER BY total_base_quantity DESC, pn.name ASC
        LIMIT ${DEFAULT_PAGE_SIZE}
        OFFSET ${offset}
      `),
      db.execute(sql`
        SELECT COUNT(DISTINCT p.id)::int AS total
        FROM stock_entries se
        INNER JOIN products p ON p.id = se.product_id
        INNER JOIN product_names pn ON pn.id = p.product_name_id
        WHERE se.entry_date >= ${range.entryDateStart}
          AND se.entry_date <= ${range.entryDateEnd}
          ${searchSql}
      `),
    ])

    const rows = extractQueryRows<{
      product_id: string
      product_name: string
      product_type: schema.ProductType
      content_size: number
      base_unit: schema.BaseUnit
      total_quantity: string | number
      total_base_quantity: string | number
      entry_count: string | number
      last_entry_date: string | Date | null
    }>(rowsResult)
    const countRow = extractQueryRows<{ total: string | number }>(countResult)[0]

    return c.json({
      rincian: 'barang_masuk' as const,
      data: rows.map((row) => ({
        productId: row.product_id,
        productName: formatProductLabel({
          productName: row.product_name,
          type: row.product_type,
          contentSize: Number(row.content_size),
        }),
        unit: row.product_type,
        baseUnit: row.base_unit,
        totalQuantity: Number(row.total_quantity),
        totalBaseQuantity: Number(row.total_base_quantity),
        entryCount: Number(row.entry_count),
        lastEntryDate:
          typeof row.last_entry_date === 'string'
            ? row.last_entry_date
            : toIsoStringOrNull(row.last_entry_date),
      })),
      total: Number(countRow?.total ?? 0),
      page: query.halaman,
      pageSize: DEFAULT_PAGE_SIZE,
    })
  }

  // rincian === 'stok' (stok saat ini per barang, kondisi terkini dari nama barang dalam satuan dasar)
  const whereClause = searchPattern
    ? sql`${schema.productNames.name} ILIKE ${searchPattern} ESCAPE '\\'`
    : undefined

  const [productRows, totalRows] = await Promise.all([
    db
      .select({
        id: schema.products.id,
        productName: schema.productNames.name,
        type: schema.products.type,
        contentSize: schema.products.contentSize,
        baseUnit: schema.productNames.baseUnit,
        sellPrice: schema.products.sellPrice,
        stock: schema.productNames.stock,
        updatedAt: schema.productNames.updatedAt,
      })
      .from(schema.products)
      .innerJoin(
        schema.productNames,
        eq(schema.products.productNameId, schema.productNames.id),
      )
      .where(whereClause)
      .orderBy(asc(schema.productNames.name), asc(schema.products.type))
      .limit(DEFAULT_PAGE_SIZE)
      .offset(offset),
    db
      .select({ total: count() })
      .from(schema.products)
      .innerJoin(
        schema.productNames,
        eq(schema.products.productNameId, schema.productNames.id),
      )
      .where(whereClause),
  ])

  return c.json({
    rincian: 'stok' as const,
    data: productRows.map((row) => ({
      productId: row.id,
      productName: formatProductLabel({
        productName: row.productName,
        type: row.type,
        contentSize: row.contentSize,
      }),
      unit: row.baseUnit,
      sellPrice: row.sellPrice,
      stock: Number(row.stock),
      updatedAt: row.updatedAt.toISOString(),
    })),
    total: Number(totalRows[0]?.total ?? 0),
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
  })
})
