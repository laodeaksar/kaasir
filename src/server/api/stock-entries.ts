import { and, count, desc, eq, inArray, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import {
  calculateBaseQuantity,
  formatProductLabel,
  fromTenths,
  isValidQuantityForType,
  toNumericString,
  toTenths,
} from '@/lib/products'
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
  const searchPattern =
    query.q.length > 0 ? `%${escapeIlikePattern(query.q)}%` : null
  const whereClause = searchPattern
    ? sql`${schema.productNames.name} ILIKE ${searchPattern} ESCAPE '\\'`
    : undefined
  const offset = (query.halaman - 1) * DEFAULT_PAGE_SIZE

  const [rows, totalRows] = await Promise.all([
    db
      .select({
        id: schema.stockEntries.id,
        productId: schema.stockEntries.productId,
        productName: schema.productNames.name,
        productType: schema.products.type,
        baseUnit: schema.productNames.baseUnit,
        quantity: schema.stockEntries.quantity,
        contentSize: schema.stockEntries.contentSize,
        baseQuantity: schema.stockEntries.baseQuantity,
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
      .innerJoin(
        schema.productNames,
        eq(schema.products.productNameId, schema.productNames.id),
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
      .innerJoin(
        schema.productNames,
        eq(schema.products.productNameId, schema.productNames.id),
      )
      .where(whereClause),
  ])

  const total = Number(totalRows[0]?.total ?? 0)

  return c.json({
    data: rows.map((row) => ({
      id: row.id,
      productId: row.productId,
      productName: row.productName,
      productLabel: formatProductLabel({
        productName: row.productName,
        type: row.productType,
        contentSize: row.contentSize,
      }),
      productType: row.productType,
      baseUnit: row.baseUnit,
      quantity: Number(row.quantity),
      contentSize: row.contentSize,
      baseQuantity: Number(row.baseQuantity),
      entryDate: row.entryDate,
      createdByName: row.createdByName || row.createdByUsername,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
  })
})

// Catat barang masuk (tunggal maupun multi-input karung) + tambah stok nama barang secara atomik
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

  // Kompatibilitas: jika mode belum dikirim, anggap 'single'
  const normalizedBody =
    body && typeof body === 'object' && !('mode' in body)
      ? { mode: 'single', ...(body as Record<string, unknown>) }
      : body

  const parsed = v.safeParse(createStockEntrySchema, normalizedBody)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali isian barang masuk.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const input = parsed.output
  const session = getAuthSession(c)
  const db = getDb()

  if (input.mode === 'single') {
    if (!isValidUuid(input.productId)) {
      return c.json(
        {
          message: 'Barang yang dipilih tidak valid.',
          fieldErrors: { productId: 'Barang yang dipilih tidak valid.' },
        },
        400,
      )
    }

    const result = await db.transaction(async (tx) => {
      const [product] = await tx
        .select({
          id: schema.products.id,
          productNameId: schema.products.productNameId,
          type: schema.products.type,
          contentSize: schema.products.contentSize,
          isActive: schema.products.isActive,
        })
        .from(schema.products)
        .where(eq(schema.products.id, input.productId))
        .limit(1)

      if (!product) {
        return {
          ok: false as const,
          status: 404 as const,
          message: 'Barang tidak ditemukan. Muat ulang halaman lalu coba lagi.',
          fieldErrors: { productId: 'Barang tidak ditemukan.' },
        }
      }

      if (!product.isActive) {
        return {
          ok: false as const,
          status: 409 as const,
          message:
            'Barang ini sedang nonaktif. Aktifkan kembali terlebih dahulu di halaman Data Barang.',
          fieldErrors: { productId: 'Barang sedang nonaktif.' },
        }
      }

      if (!isValidQuantityForType(product.type, input.quantity)) {
        return {
          ok: false as const,
          status: 400 as const,
          message:
            product.type === 'kg'
              ? 'Jumlah kg harus lebih dari 0 dengan maksimal 1 angka di belakang koma (mis. 0,5).'
              : `Jumlah untuk jenis ${product.type} harus berupa bilangan bulat lebih dari 0.`,
          fieldErrors: {
            quantity:
              product.type === 'kg'
                ? 'Maksimal 1 angka di belakang koma (mis. 0,5).'
                : `Jenis ${product.type} harus bilangan bulat.`,
          },
        }
      }

      const [productNameRow] = await tx
        .select({
          id: schema.productNames.id,
          name: schema.productNames.name,
          baseUnit: schema.productNames.baseUnit,
          stock: schema.productNames.stock,
        })
        .from(schema.productNames)
        .where(eq(schema.productNames.id, product.productNameId))
        .for('update')

      const baseQuantity = calculateBaseQuantity(
        input.quantity,
        product.contentSize,
      )
      const baseQtyStr = toNumericString(baseQuantity)
      const qtyStr = toNumericString(input.quantity)

      const [updatedName] = await tx
        .update(schema.productNames)
        .set({
          stock: sql`${schema.productNames.stock} + ${baseQtyStr}::numeric`,
          updatedAt: new Date(),
        })
        .where(eq(schema.productNames.id, productNameRow.id))
        .returning({ stock: schema.productNames.stock })

      const [createdEntry] = await tx
        .insert(schema.stockEntries)
        .values({
          productId: product.id,
          quantity: qtyStr,
          contentSize: product.contentSize,
          baseQuantity: baseQtyStr,
          entryDate: input.entryDate,
          createdBy: session.user.id,
        })
        .returning({
          id: schema.stockEntries.id,
          createdAt: schema.stockEntries.createdAt,
        })

      return {
        ok: true as const,
        data: {
          mode: 'single' as const,
          entriesCount: 1,
          id: createdEntry.id,
          productId: product.id,
          productName: productNameRow.name,
          productLabel: formatProductLabel({
            productName: productNameRow.name,
            type: product.type,
            contentSize: product.contentSize,
          }),
          productType: product.type,
          baseUnit: productNameRow.baseUnit,
          quantity: input.quantity,
          contentSize: product.contentSize,
          baseQuantity,
          totalBaseQuantity: baseQuantity,
          newStock: Number(updatedName.stock),
          entryDate: input.entryDate,
          createdByName: session.user.name || session.user.username,
          createdAt: createdEntry.createdAt.toISOString(),
        },
      }
    })

    if (!result.ok) {
      return c.json(
        { message: result.message, fieldErrors: result.fieldErrors },
        result.status,
      )
    }

    return c.json({ data: result.data }, 201)
  }

  // Mode multi-input karung: satu kali simpan membuat satu catatan per ukuran yang diisi (atomik)
  if (!isValidUuid(input.productNameId)) {
    return c.json(
      {
        message: 'Nama barang tidak valid.',
        fieldErrors: { productNameId: 'Nama barang tidak valid.' },
      },
      400,
    )
  }

  const filledRows = input.rows.filter(
    (r): r is { productId: string; quantity: number } =>
      r.quantity !== null && r.quantity > 0,
  )

  const seenProductIds = new Set<string>()
  for (const row of filledRows) {
    if (!isValidUuid(row.productId)) {
      return c.json({ message: 'Salah satu ukuran karung tidak valid.' }, 400)
    }
    if (seenProductIds.has(row.productId)) {
      return c.json(
        { message: 'Ukuran karung yang sama tidak boleh dikirim dua kali.' },
        400,
      )
    }
    seenProductIds.add(row.productId)
  }

  const productIds = Array.from(seenProductIds)

  const result = await db.transaction(async (tx) => {
    const [productNameRow] = await tx
      .select({
        id: schema.productNames.id,
        name: schema.productNames.name,
        baseUnit: schema.productNames.baseUnit,
        stock: schema.productNames.stock,
      })
      .from(schema.productNames)
      .where(eq(schema.productNames.id, input.productNameId))
      .for('update')

    if (!productNameRow) {
      return {
        ok: false as const,
        status: 404 as const,
        message: 'Nama barang tidak ditemukan.',
        fieldErrors: { productNameId: 'Nama barang tidak ditemukan.' },
      }
    }

    if (productNameRow.baseUnit !== 'kg') {
      return {
        ok: false as const,
        status: 409 as const,
        message: `Nama barang "${productNameRow.name}" tidak memakai satuan dasar kg.`,
      }
    }

    const karungProducts = await tx
      .select({
        id: schema.products.id,
        productNameId: schema.products.productNameId,
        type: schema.products.type,
        contentSize: schema.products.contentSize,
        isActive: schema.products.isActive,
      })
      .from(schema.products)
      .where(
        and(
          inArray(schema.products.id, productIds),
          eq(schema.products.productNameId, input.productNameId),
          eq(schema.products.type, 'karung'),
        ),
      )

    const karungMap = new Map(karungProducts.map((p) => [p.id, p]))

    let totalBaseTenths = 0
    const entryValues: Array<{
      productId: string
      quantity: string
      contentSize: number
      baseQuantity: string
      entryDate: string
      createdBy: string
    }> = []

    for (const row of filledRows) {
      const product = karungMap.get(row.productId)
      if (!product) {
        return {
          ok: false as const,
          status: 404 as const,
          message:
            'Salah satu ukuran karung tidak ditemukan pada nama barang ini.',
        }
      }
      if (!product.isActive) {
        return {
          ok: false as const,
          status: 409 as const,
          message: `Ukuran karung ${product.contentSize} kg sedang nonaktif.`,
        }
      }
      if (!isValidQuantityForType('karung', row.quantity)) {
        return {
          ok: false as const,
          status: 400 as const,
          message: `Jumlah karung ${product.contentSize} kg harus berupa bilangan bulat lebih dari 0.`,
        }
      }

      const baseQty = calculateBaseQuantity(row.quantity, product.contentSize)
      totalBaseTenths += toTenths(baseQty)

      entryValues.push({
        productId: product.id,
        quantity: toNumericString(row.quantity),
        contentSize: product.contentSize,
        baseQuantity: toNumericString(baseQty),
        entryDate: input.entryDate,
        createdBy: session.user.id,
      })
    }

    const totalBaseQuantity = fromTenths(totalBaseTenths)
    const totalBaseStr = toNumericString(totalBaseQuantity)

    const [updatedName] = await tx
      .update(schema.productNames)
      .set({
        stock: sql`${schema.productNames.stock} + ${totalBaseStr}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(schema.productNames.id, productNameRow.id))
      .returning({ stock: schema.productNames.stock })

    await tx.insert(schema.stockEntries).values(entryValues)

    return {
      ok: true as const,
      data: {
        mode: 'karung' as const,
        entriesCount: entryValues.length,
        productNameId: productNameRow.id,
        productName: productNameRow.name,
        baseUnit: productNameRow.baseUnit,
        totalBaseQuantity,
        newStock: Number(updatedName.stock),
        entryDate: input.entryDate,
        createdByName: session.user.name || session.user.username,
      },
    }
  })

  if (!result.ok) {
    return c.json(
      { message: result.message, fieldErrors: result.fieldErrors },
      result.status,
    )
  }

  return c.json({ data: result.data }, 201)
})
