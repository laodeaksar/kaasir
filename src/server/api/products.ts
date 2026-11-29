import { and, asc, count, desc, eq, ilike, ne, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { getDb, isDatabaseConfigured } from '@/server/db'
import * as schema from '@/server/db/schema'
import { productFormSchema, productsListSearchSchema } from '@/validators/products'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'
import { requireAuth } from './middleware'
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

function isForeignKeyViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }
  const err = error as { code?: string; cause?: { code?: string } }
  return err.code === '23503' || err.cause?.code === '23503'
}

export const productsApi = new Hono<ApiEnv>()

// Bisa diakses oleh kasir maupun admin (wajib login)
productsApi.use('*', requireAuth)

// Daftar barang (server-side pagination 20 baris + pencarian nama q)
productsApi.get('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const query = v.parse(productsListSearchSchema, {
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
        id: schema.products.id,
        name: schema.products.name,
        unit: schema.products.unit,
        sellPrice: schema.products.sellPrice,
        stock: schema.products.stock,
        createdAt: schema.products.createdAt,
        updatedAt: schema.products.updatedAt,
      })
      .from(schema.products)
      .where(whereClause)
      .orderBy(desc(schema.products.createdAt), asc(schema.products.name))
      .limit(DEFAULT_PAGE_SIZE)
      .offset(offset),
    db
      .select({ total: count() })
      .from(schema.products)
      .where(whereClause),
  ])

  const total = Number(totalRows[0]?.total ?? 0)

  return c.json({
    data: rows.map((row) => ({
      id: row.id,
      name: row.name,
      unit: row.unit,
      sellPrice: row.sellPrice,
      stock: row.stock,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
    total,
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
  })
})

// Daftar ringkas semua barang untuk pilihan dropdown (Barang Masuk & Kasir)
productsApi.get('/options', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const db = getDb()
  const rows = await db
    .select({
      id: schema.products.id,
      name: schema.products.name,
      unit: schema.products.unit,
      sellPrice: schema.products.sellPrice,
      stock: schema.products.stock,
    })
    .from(schema.products)
    .orderBy(asc(schema.products.name))

  return c.json({ data: rows })
})

// Tambah barang baru (keputusan A1: stok awal otomatis 0)
productsApi.post('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data barang tidak valid.' }, 400)
  }

  const parsed = v.safeParse(productFormSchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali data barang.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const { name, unit, sellPrice } = parsed.output
  const db = getDb()

  const result = await db.transaction(async (tx) => {
    const duplicate = await tx
      .select({ id: schema.products.id })
      .from(schema.products)
      .where(
        and(
          sql`lower(${schema.products.name}) = lower(${name})`,
          eq(schema.products.unit, unit),
        ),
      )
      .limit(1)

    if (duplicate.length > 0) {
      return {
        ok: false as const,
        status: 409 as const,
        message: `Barang "${name}" dengan satuan ${unit} sudah ada.`,
        fieldErrors: {
          name: `Barang dengan nama dan satuan ${unit} ini sudah terdaftar.`,
        },
      }
    }

    const [created] = await tx
      .insert(schema.products)
      .values({
        name,
        unit,
        sellPrice,
        stock: 0,
      })
      .returning({
        id: schema.products.id,
        name: schema.products.name,
        unit: schema.products.unit,
        sellPrice: schema.products.sellPrice,
        stock: schema.products.stock,
        createdAt: schema.products.createdAt,
        updatedAt: schema.products.updatedAt,
      })

    return {
      ok: true as const,
      data: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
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

// Ubah data barang (nama, satuan, harga jual; stok tidak diubah dari sini sesuai A1)
productsApi.patch('/:id', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const id = c.req.param('id')
  if (!isValidUuid(id)) {
    return c.json({ message: 'Barang tidak ditemukan.' }, 404)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data barang tidak valid.' }, 400)
  }

  const parsed = v.safeParse(productFormSchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali data barang.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const { name, unit, sellPrice } = parsed.output
  const db = getDb()

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: schema.products.id })
      .from(schema.products)
      .where(eq(schema.products.id, id))
      .limit(1)

    if (!existing) {
      return {
        ok: false as const,
        status: 404 as const,
        message: 'Barang tidak ditemukan.',
      }
    }

    const duplicate = await tx
      .select({ id: schema.products.id })
      .from(schema.products)
      .where(
        and(
          sql`lower(${schema.products.name}) = lower(${name})`,
          eq(schema.products.unit, unit),
          ne(schema.products.id, id),
        ),
      )
      .limit(1)

    if (duplicate.length > 0) {
      return {
        ok: false as const,
        status: 409 as const,
        message: `Barang "${name}" dengan satuan ${unit} sudah ada.`,
        fieldErrors: {
          name: `Barang dengan nama dan satuan ${unit} ini sudah terdaftar.`,
        },
      }
    }

    const [updated] = await tx
      .update(schema.products)
      .set({
        name,
        unit,
        sellPrice,
        updatedAt: new Date(),
      })
      .where(eq(schema.products.id, id))
      .returning({
        id: schema.products.id,
        name: schema.products.name,
        unit: schema.products.unit,
        sellPrice: schema.products.sellPrice,
        stock: schema.products.stock,
        createdAt: schema.products.createdAt,
        updatedAt: schema.products.updatedAt,
      })

    return {
      ok: true as const,
      data: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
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

  return c.json({ data: result.data })
})

// Hapus barang (keputusan B1: ditolak jika sudah punya riwayat transaksi atau barang masuk)
productsApi.delete('/:id', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const id = c.req.param('id')
  if (!isValidUuid(id)) {
    return c.json({ message: 'Barang tidak ditemukan.' }, 404)
  }

  const db = getDb()

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: schema.products.id,
          name: schema.products.name,
        })
        .from(schema.products)
        .where(eq(schema.products.id, id))
        .limit(1)

      if (!existing) {
        return {
          ok: false as const,
          status: 404 as const,
          message: 'Barang tidak ditemukan.',
        }
      }

      const [stockEntryCountRows, saleItemCountRows] = await Promise.all([
        tx
          .select({ total: count() })
          .from(schema.stockEntries)
          .where(eq(schema.stockEntries.productId, id)),
        tx
          .select({ total: count() })
          .from(schema.saleItems)
          .where(eq(schema.saleItems.productId, id)),
      ])

      const hasStockHistory = Number(stockEntryCountRows[0]?.total ?? 0) > 0
      const hasSaleHistory = Number(saleItemCountRows[0]?.total ?? 0) > 0

      if (hasStockHistory || hasSaleHistory) {
        return {
          ok: false as const,
          status: 409 as const,
          message: `Barang "${existing.name}" tidak dapat dihapus karena sudah memiliki riwayat transaksi atau barang masuk.`,
        }
      }

      await tx.delete(schema.products).where(eq(schema.products.id, id))

      return {
        ok: true as const,
        name: existing.name,
      }
    })

    if (!result.ok) {
      return c.json({ message: result.message }, result.status)
    }

    return c.json({ ok: true, id, name: result.name })
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return c.json(
        {
          message:
            'Barang tidak dapat dihapus karena sudah memiliki riwayat transaksi atau barang masuk.',
        },
        409,
      )
    }
    throw error
  }
})
