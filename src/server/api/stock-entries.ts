import { count, desc, eq, ilike, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { getDb, isDatabaseConfigured } from '@/server/db'
import * as schema from '@/server/db/schema'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'
import {
  createStockEntrySchema,
  stockEntriesListSearchSchema,
} from '@/validators/stock-entries'
import { getAuthSession, requireAuth } from './middleware'
import type { ApiEnv } from './middleware'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value)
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

export const stockEntriesApi = new Hono<ApiEnv>()

// Bisa diakses oleh kasir maupun admin (wajib login)
stockEntriesApi.use('*', requireAuth)

// Riwayat barang masuk (terbaru dulu, pagination 20 baris, cari berdasarkan nama barang)
stockEntriesApi.get('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const query = v.parse(stockEntriesListSearchSchema, {
    q: c.req.query('q'),
    halaman: c.req.query('halaman'),
  })

  const db = getDb()
  const whereClause =
    query.q.length > 0
      ? ilike(schema.products.name, `%${query.q}%`)
      : undefined
  const offset = (query.halaman - 1) * DEFAULT_PAGE_SIZE

  const [rows, totalRows] = await Promise.all([
    db
      .select({
        id: schema.stockEntries.id,
        productId: schema.stockEntries.productId,
        productName: schema.products.name,
        productUnit: schema.products.unit,
        quantity: schema.stockEntries.quantity,
        entryDate: schema.stockEntries.entryDate,
        createdBy: schema.stockEntries.createdBy,
        createdByName: schema.user.name,
        createdByUsername: schema.user.username,
        createdAt: schema.stockEntries.createdAt,
      })
      .from(schema.stockEntries)
      .innerJoin(
        schema.products,
        eq(schema.stockEntries.productId, schema.products.id),
      )
      .innerJoin(schema.user, eq(schema.stockEntries.createdBy, schema.user.id))
      .where(whereClause)
      .orderBy(
        desc(schema.stockEntries.entryDate),
        desc(schema.stockEntries.createdAt),
      )
      .limit(DEFAULT_PAGE_SIZE)
      .offset(offset),
    db
      .select({ total: count() })
      .from(schema.stockEntries)
      .innerJoin(
        schema.products,
        eq(schema.stockEntries.productId, schema.products.id),
      )
      .where(whereClause),
  ])

  const total = Number(totalRows[0]?.total ?? 0)

  return c.json({
    data: rows.map((row) => ({
      id: row.id,
      productId: row.productId,
      productName: row.productName,
      productUnit: row.productUnit,
      quantity: row.quantity,
      entryDate: row.entryDate,
      createdByName: row.createdByName || row.createdByUsername,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
  })
})

// Catat barang masuk + tambah stok dalam satu transaksi database atomik
stockEntriesApi.post('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data barang masuk tidak valid.' }, 400)
  }

  const parsed = v.safeParse(createStockEntrySchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali isian barang masuk.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const { productId, quantity, entryDate } = parsed.output

  if (!isValidUuid(productId)) {
    return c.json(
      {
        message: 'Barang yang dipilih tidak valid.',
        fieldErrors: {
          productId: 'Barang yang dipilih tidak valid.',
        },
      },
      400,
    )
  }

  const session = getAuthSession(c)
  const db = getDb()

  const result = await db.transaction(async (tx) => {
    // Tambah stok secara atomik di database; jika barang tidak ada, tidak ada perubahan
    const [updatedProduct] = await tx
      .update(schema.products)
      .set({
        stock: sql`${schema.products.stock} + ${quantity}`,
        updatedAt: new Date(),
      })
      .where(eq(schema.products.id, productId))
      .returning({
        id: schema.products.id,
        name: schema.products.name,
        unit: schema.products.unit,
        stock: schema.products.stock,
      })

    if (!updatedProduct) {
      return {
        ok: false as const,
        status: 404 as const,
        message: 'Barang tidak ditemukan. Muat ulang halaman lalu coba lagi.',
        fieldErrors: {
          productId: 'Barang tidak ditemukan.',
        },
      }
    }

    const [createdEntry] = await tx
      .insert(schema.stockEntries)
      .values({
        productId,
        quantity,
        entryDate,
        createdBy: session.user.id,
      })
      .returning({
        id: schema.stockEntries.id,
        productId: schema.stockEntries.productId,
        quantity: schema.stockEntries.quantity,
        entryDate: schema.stockEntries.entryDate,
        createdAt: schema.stockEntries.createdAt,
      })

    return {
      ok: true as const,
      data: {
        id: createdEntry.id,
        productId: createdEntry.productId,
        productName: updatedProduct.name,
        productUnit: updatedProduct.unit,
        quantity: createdEntry.quantity,
        entryDate: createdEntry.entryDate,
        newStock: updatedProduct.stock,
        createdByName: session.user.name || session.user.username,
        createdAt: createdEntry.createdAt.toISOString(),
      },
    }
  })

  if (!result.ok) {
    return c.json(
      {
        message: result.message,
        fieldErrors: result.fieldErrors,
      },
      result.status,
    )
  }

  return c.json({ data: result.data }, 201)
})
