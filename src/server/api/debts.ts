import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { formatRupiah } from '@/lib/format'
import { calculateLineSubtotal, formatProductLabel } from '@/lib/products'
import { getDb, isDatabaseConfigured } from '@/server/db'
import { extractQueryRows, isUndefinedColumnError } from '@/server/db/errors'
import * as schema from '@/server/db/schema'
import {
  createDebtPaymentSchema,
  debtsListSearchSchema,
} from '@/validators/debts'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'
import { getAuthSession, requireAuth } from './middleware'
import type { ApiEnv } from './middleware'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value)
}

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

function collectFieldErrors(
  issues: ReadonlyArray<v.BaseIssue<unknown>>,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {}
  for (const issue of issues) {
    const key = issue.path?.[0]?.key
    if (typeof key === 'string' && !fieldErrors[key]) {
      fieldErrors[key] = issue.message
    }
  }
  return fieldErrors
}

interface AggregatedDebtRow {
  customer_id: string
  customer_name: string
  customer_phone: string | null
  total_debt: string | number
  total_paid: string | number
  remaining_debt: string | number
  debt_sales_count: string | number
  last_sale_date: Date | string | null
  last_payment_date: Date | string | null
}

function toIsoStringOrNull(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null
  }
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export const debtsApi = new Hono<ApiEnv>()

// Bisa diakses oleh kasir maupun admin (wajib login)
debtsApi.use('*', requireAuth)

// Daftar pembeli yang memiliki catatan utang, dengan sisa utang dihitung dinamis dari database
debtsApi.get('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const query = v.parse(debtsListSearchSchema, {
    q: c.req.query('q'),
    halaman: c.req.query('halaman'),
    status: c.req.query('status'),
    pembeli: c.req.query('pembeli'),
  })

  const db = getDb()
  const offset = (query.halaman - 1) * DEFAULT_PAGE_SIZE
  const searchPattern = query.q ? `%${escapeIlikePattern(query.q)}%` : null

  const statusFilterSql =
    query.status === 'belum_lunas'
      ? sql`AND d.remaining_debt > 0`
      : sql``

  const searchFilterSql = searchPattern
    ? sql`AND d.customer_name ILIKE ${searchPattern} ESCAPE '\\'`
    : sql``

  const cteSql = sql`
    WITH debt_sales AS (
      SELECT
        s.customer_id,
        COALESCE(SUM(s.total), 0)::bigint AS total_debt,
        COUNT(*)::int AS debt_sales_count,
        MAX(s.sale_date) AS last_sale_date
      FROM sales s
      WHERE s.payment_status <> 'lunas' AND s.customer_id IS NOT NULL
      GROUP BY s.customer_id
    ),
    payments AS (
      SELECT
        dp.customer_id,
        COALESCE(SUM(dp.amount), 0)::bigint AS total_paid,
        MAX(dp.payment_date) AS last_payment_date
      FROM debt_payments dp
      GROUP BY dp.customer_id
    ),
    debt_summary AS (
      SELECT
        c.id AS customer_id,
        c.name AS customer_name,
        c.phone AS customer_phone,
        ds.total_debt,
        COALESCE(p.total_paid, 0)::bigint AS total_paid,
        GREATEST(ds.total_debt - COALESCE(p.total_paid, 0), 0)::bigint AS remaining_debt,
        ds.debt_sales_count,
        ds.last_sale_date,
        p.last_payment_date
      FROM debt_sales ds
      INNER JOIN customers c ON c.id = ds.customer_id
      LEFT JOIN payments p ON p.customer_id = ds.customer_id
    )
  `

  const [listResult, countResult, summaryResult] = await Promise.all([
    db.execute(sql`
      ${cteSql}
      SELECT
        d.customer_id,
        d.customer_name,
        d.customer_phone,
        d.total_debt,
        d.total_paid,
        d.remaining_debt,
        d.debt_sales_count,
        d.last_sale_date,
        d.last_payment_date
      FROM debt_summary d
      WHERE 1 = 1
        ${statusFilterSql}
        ${searchFilterSql}
      ORDER BY
        CASE WHEN d.remaining_debt > 0 THEN 0 ELSE 1 END ASC,
        d.remaining_debt DESC,
        d.last_sale_date DESC,
        d.customer_name ASC
      LIMIT ${DEFAULT_PAGE_SIZE}
      OFFSET ${offset}
    `),
    db.execute(sql`
      ${cteSql}
      SELECT COUNT(*)::int AS total
      FROM debt_summary d
      WHERE 1 = 1
        ${statusFilterSql}
        ${searchFilterSql}
    `),
    db.execute(sql`
      ${cteSql}
      SELECT
        COUNT(*) FILTER (WHERE d.remaining_debt > 0)::int AS unpaid_customers_count,
        COALESCE(SUM(d.remaining_debt) FILTER (WHERE d.remaining_debt > 0), 0)::bigint AS total_remaining_debt
      FROM debt_summary d
    `),
  ])

  const rows = extractQueryRows<AggregatedDebtRow>(listResult)
  const countRow = extractQueryRows<{ total: string | number }>(countResult)[0]
  const summaryRow = extractQueryRows<{
    unpaid_customers_count: string | number
    total_remaining_debt: string | number
  }>(summaryResult)[0]

  const total = Number(countRow?.total ?? 0)

  return c.json({
    data: rows.map((row) => {
      const totalDebt = Number(row.total_debt)
      const totalPaid = Number(row.total_paid)
      const remainingDebt = Number(row.remaining_debt)
      return {
        customerId: row.customer_id,
        customerName: row.customer_name,
        customerPhone: row.customer_phone ?? null,
        totalDebt,
        totalPaid,
        remainingDebt,
        status: remainingDebt === 0 ? ('lunas' as const) : ('belum_lunas' as const),
        debtSalesCount: Number(row.debt_sales_count),
        lastSaleDate: toIsoStringOrNull(row.last_sale_date),
        lastPaymentDate: toIsoStringOrNull(row.last_payment_date),
      }
    }),
    total,
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
    summary: {
      unpaidCustomersCount: Number(summaryRow?.unpaid_customers_count ?? 0),
      totalRemainingDebt: Number(summaryRow?.total_remaining_debt ?? 0),
    },
  })
})

// Daftar pembeli yang masih punya sisa utang > 0 (untuk pilihan cepat di form Catat Pembayaran)
debtsApi.get('/unpaid-options', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const db = getDb()
  const result = await db.execute(sql`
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
    )
    SELECT
      c.id AS customer_id,
      c.name AS customer_name,
      c.phone AS customer_phone,
      (ds.total_debt - COALESCE(p.total_paid, 0))::bigint AS remaining_debt
    FROM debt_sales ds
    INNER JOIN customers c ON c.id = ds.customer_id
    LEFT JOIN payments p ON p.customer_id = ds.customer_id
    WHERE (ds.total_debt - COALESCE(p.total_paid, 0)) > 0
    ORDER BY c.name ASC
  `)

  const rows = extractQueryRows<{
    customer_id: string
    customer_name: string
    customer_phone: string | null
    remaining_debt: string | number
  }>(result)

  return c.json({
    data: rows.map((row) => ({
      customerId: row.customer_id,
      customerName: row.customer_name,
      customerPhone: row.customer_phone ?? null,
      remainingDebt: Number(row.remaining_debt),
    })),
  })
})

// Rincian utang & riwayat pembayaran untuk satu pembeli
debtsApi.get('/:customerId', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const customerId = c.req.param('customerId')
  if (!isValidUuid(customerId)) {
    return c.json({ message: 'ID pembeli tidak valid.' }, 400)
  }

  const db = getDb()
  const [customer] = await db
    .select({
      id: schema.customers.id,
      name: schema.customers.name,
      phone: schema.customers.phone,
    })
    .from(schema.customers)
    .where(eq(schema.customers.id, customerId))
    .limit(1)

  if (!customer) {
    return c.json({ message: 'Data pembeli tidak ditemukan.' }, 404)
  }

  let saleRows: Array<{
    id: string
    saleDate: Date
    total: number
    paidAmount: number
    paymentStatus: schema.SalePaymentStatus
    createdByName: string
    createdByUsername: string
  }>
  let paymentRows: Array<{
    id: string
    saleId: string | null
    amount: number
    paymentDate: Date
    createdByName: string
    createdByUsername: string
  }>

  try {
    ;[saleRows, paymentRows] = await Promise.all([
      db
        .select({
          id: schema.sales.id,
          saleDate: schema.sales.saleDate,
          total: schema.sales.total,
          paidAmount: schema.sales.paidAmount,
          paymentStatus: schema.sales.paymentStatus,
          createdByName: schema.user.name,
          createdByUsername: schema.user.username,
        })
        .from(schema.sales)
        .innerJoin(schema.user, eq(schema.sales.createdBy, schema.user.id))
        .where(
          and(
            eq(schema.sales.customerId, customerId),
            ne(schema.sales.paymentStatus, 'lunas'),
          ),
        )
        .orderBy(desc(schema.sales.saleDate), desc(schema.sales.createdAt)),
      db
        .select({
          id: schema.debtPayments.id,
          saleId: schema.debtPayments.saleId,
          amount: schema.debtPayments.amount,
          paymentDate: schema.debtPayments.paymentDate,
          createdByName: schema.user.name,
          createdByUsername: schema.user.username,
        })
        .from(schema.debtPayments)
        .innerJoin(schema.user, eq(schema.debtPayments.createdBy, schema.user.id))
        .where(eq(schema.debtPayments.customerId, customerId))
        .orderBy(
          desc(schema.debtPayments.paymentDate),
          desc(schema.debtPayments.createdAt),
        ),
    ])
  } catch (error) {
    if (!isUndefinedColumnError(error)) {
      throw error
    }
    const [legacySaleRows, legacyPaymentRows] = await Promise.all([
      db
        .select({
          id: schema.sales.id,
          saleDate: schema.sales.saleDate,
          total: schema.sales.total,
          paymentStatus: schema.sales.paymentStatus,
          createdByName: schema.user.name,
          createdByUsername: schema.user.username,
        })
        .from(schema.sales)
        .innerJoin(schema.user, eq(schema.sales.createdBy, schema.user.id))
        .where(
          and(
            eq(schema.sales.customerId, customerId),
            ne(schema.sales.paymentStatus, 'lunas'),
          ),
        )
        .orderBy(desc(schema.sales.saleDate), desc(schema.sales.createdAt)),
      db
        .select({
          id: schema.debtPayments.id,
          amount: schema.debtPayments.amount,
          paymentDate: schema.debtPayments.paymentDate,
          createdByName: schema.user.name,
          createdByUsername: schema.user.username,
        })
        .from(schema.debtPayments)
        .innerJoin(schema.user, eq(schema.debtPayments.createdBy, schema.user.id))
        .where(eq(schema.debtPayments.customerId, customerId))
        .orderBy(
          desc(schema.debtPayments.paymentDate),
          desc(schema.debtPayments.createdAt),
        ),
    ])
    saleRows = legacySaleRows.map((row) => ({ ...row, paidAmount: 0 }))
    paymentRows = legacyPaymentRows.map((row) => ({ ...row, saleId: null }))
  }

  const saleIds = saleRows.map((row) => row.id)
  const itemsBySaleId = new Map<
    string,
    Array<{
      productLabel: string
      productName: string
      productType: schema.ProductType
      contentSize: number
      baseUnit: schema.BaseUnit
      quantity: number
      baseQuantity: number
      unitPrice: number
      subtotal: number
    }>
  >()

  if (saleIds.length > 0) {
    const itemRows = await db
      .select({
        saleId: schema.saleItems.saleId,
        productName: schema.productNames.name,
        baseUnit: schema.productNames.baseUnit,
        productType: schema.products.type,
        quantity: schema.saleItems.quantity,
        contentSize: schema.saleItems.contentSize,
        baseQuantity: schema.saleItems.baseQuantity,
        unitPrice: schema.saleItems.unitPrice,
      })
      .from(schema.saleItems)
      .innerJoin(
        schema.products,
        eq(schema.saleItems.productId, schema.products.id),
      )
      .innerJoin(
        schema.productNames,
        eq(schema.products.productNameId, schema.productNames.id),
      )
      .where(inArray(schema.saleItems.saleId, saleIds))

    for (const item of itemRows) {
      const list = itemsBySaleId.get(item.saleId) ?? []
      const qty = Number(item.quantity)
      list.push({
        productLabel: formatProductLabel({
          productName: item.productName,
          type: item.productType,
          contentSize: item.contentSize,
        }),
        productName: item.productName,
        productType: item.productType,
        contentSize: item.contentSize,
        baseUnit: item.baseUnit,
        quantity: qty,
        baseQuantity: Number(item.baseQuantity),
        unitPrice: item.unitPrice,
        subtotal: calculateLineSubtotal(qty, item.unitPrice),
      })
      itemsBySaleId.set(item.saleId, list)
    }
  }

  const totalDebt = saleRows.reduce((sum, s) => sum + s.total, 0)
  const totalPaid = paymentRows.reduce((sum, p) => sum + p.amount, 0)
  const remainingDebt = Math.max(0, totalDebt - totalPaid)

  return c.json({
    data: {
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone ?? null,
      },
      totalDebt,
      totalPaid,
      remainingDebt,
      status: remainingDebt === 0 ? ('lunas' as const) : ('belum_lunas' as const),
      sales: saleRows.map((sale) => ({
        id: sale.id,
        saleDate: sale.saleDate.toISOString(),
        total: sale.total,
        paidAmount: sale.paidAmount,
        paymentStatus: sale.paymentStatus,
        createdByName: sale.createdByName || sale.createdByUsername,
        items: itemsBySaleId.get(sale.id) ?? [],
      })),
      payments: paymentRows.map((payment) => ({
        id: payment.id,
        amount: payment.amount,
        paymentDate: payment.paymentDate.toISOString(),
        isInitialPayment: Boolean(payment.saleId),
        createdByName: payment.createdByName || payment.createdByUsername,
      })),
    },
  })
})

// Catat pembayaran utang secara atomik (boleh dicicil, ditolak jika melebihi sisa utang)
debtsApi.post('/:customerId/payments', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const customerId = c.req.param('customerId')
  if (!isValidUuid(customerId)) {
    return c.json({ message: 'ID pembeli tidak valid.' }, 400)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data pembayaran tidak valid.' }, 400)
  }

  const parsed = v.safeParse(createDebtPaymentSchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali jumlah pembayaran utang.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const { amount } = parsed.output
  const session = getAuthSession(c)
  const db = getDb()

  const result = await db.transaction(async (tx) => {
    // Kunci baris pembeli agar dua pembayaran bersamaan tidak bisa melebihi sisa utang
    const [customer] = await tx
      .select({
        id: schema.customers.id,
        name: schema.customers.name,
      })
      .from(schema.customers)
      .where(eq(schema.customers.id, customerId))
      .for('update')

    if (!customer) {
      return {
        ok: false as const,
        status: 404 as const,
        code: 'CUSTOMER_NOT_FOUND',
        message: 'Data pembeli tidak ditemukan.',
      }
    }

    const [debtAgg, paymentAgg] = await Promise.all([
      tx
        .select({
          totalDebt: sql<string>`COALESCE(SUM(${schema.sales.total}), 0)`,
        })
        .from(schema.sales)
        .where(
          and(
            eq(schema.sales.customerId, customerId),
            ne(schema.sales.paymentStatus, 'lunas'),
          ),
        ),
      tx
        .select({
          totalPaid: sql<string>`COALESCE(SUM(${schema.debtPayments.amount}), 0)`,
        })
        .from(schema.debtPayments)
        .where(eq(schema.debtPayments.customerId, customerId)),
    ])

    const totalDebt = Number(debtAgg[0]?.totalDebt ?? 0)
    const totalPaid = Number(paymentAgg[0]?.totalPaid ?? 0)
    const remainingDebt = Math.max(0, totalDebt - totalPaid)

    if (remainingDebt <= 0) {
      return {
        ok: false as const,
        status: 409 as const,
        code: 'DEBT_ALREADY_SETTLED',
        message: `Utang atas nama ${customer.name} sudah lunas.`,
        details: {
          remainingDebt: 0,
        },
      }
    }

    if (amount > remainingDebt) {
      const msg = `Jumlah pembayaran tidak boleh melebihi sisa utang (${formatRupiah(remainingDebt)}).`
      return {
        ok: false as const,
        status: 409 as const,
        code: 'PAYMENT_EXCEEDS_DEBT',
        message: msg,
        fieldErrors: {
          amount: msg,
        },
        details: {
          remainingDebt,
        },
      }
    }

    const [createdPayment] = await tx
      .insert(schema.debtPayments)
      .values({
        customerId,
        amount,
        createdBy: session.user.id,
      })
      .returning({
        id: schema.debtPayments.id,
        amount: schema.debtPayments.amount,
        paymentDate: schema.debtPayments.paymentDate,
      })

    const nextTotalPaid = totalPaid + amount
    const nextRemainingDebt = Math.max(0, totalDebt - nextTotalPaid)

    return {
      ok: true as const,
      data: {
        payment: {
          id: createdPayment.id,
          amount: createdPayment.amount,
          paymentDate: createdPayment.paymentDate.toISOString(),
        },
        customerId: customer.id,
        customerName: customer.name,
        totalDebt,
        totalPaid: nextTotalPaid,
        remainingDebt: nextRemainingDebt,
        status:
          nextRemainingDebt === 0 ? ('lunas' as const) : ('belum_lunas' as const),
      },
    }
  })

  if (!result.ok) {
    return c.json(
      {
        code: result.code,
        message: result.message,
        fieldErrors: result.fieldErrors,
        details: result.details,
      },
      result.status,
    )
  }

  return c.json({ data: result.data }, 201)
})
