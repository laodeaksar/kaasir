import { and, asc, count, desc, eq, inArray, ne, or, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import {
  calculateBaseQuantity,
  formatProductLabel,
  fromTenths,
  getBaseUnitForType,
  isCustomContentType,
  isKarungType,
  isValidContentSizeForType,
  isValidQuantityForType,
  toNumericString,
  toTenths,
} from '@/lib/products'
import {
  calculateStockAlertStatus,
  isValidThresholdForBaseUnit,
} from '@/lib/stock-alerts'
import { getTodayWita } from '@/lib/wita'
import { getDb, isDatabaseConfigured } from '@/server/db'
import * as schema from '@/server/db/schema'
import {
  createProductSchema,
  productNameFormSchema,
  productsListSearchSchema,
  updateProductSchema,
  updateProductStatusSchema,
} from '@/validators/products'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'
import { getAuthSession, requireAuth } from './middleware'
import type { ApiEnv } from './middleware'
import {
  evaluateAllProductNamesStock,
  getGlobalLowStockThresholds,
} from './stock-alerts-service'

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

function isForeignKeyViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const err = error as { code?: string; cause?: { code?: string } }
  return err.code === '23503' || err.cause?.code === '23503'
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const err = error as { code?: string; cause?: { code?: string } }
  return err.code === '23505' || err.cause?.code === '23505'
}

export const productsApi = new Hono<ApiEnv>()

// Bisa diakses oleh kasir maupun admin (wajib login)
productsApi.use('*', requireAuth)

// Daftar barang (server-side pagination 20 baris + pencarian q + filter stok)
productsApi.get('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const query = v.parse(productsListSearchSchema, {
    q: c.req.query('q'),
    halaman: c.req.query('halaman'),
    status: c.req.query('status'),
    stok: c.req.query('stok'),
  })

  const db = getDb()
  const { globalThresholds, items: evaluatedNames } =
    await evaluateAllProductNamesStock(db)

  const conditions = []

  const searchPattern =
    query.q.length > 0 ? `%${escapeIlikePattern(query.q)}%` : null
  if (searchPattern) {
    conditions.push(
      or(
        sql`${schema.productNames.name} ILIKE ${searchPattern} ESCAPE '\\'`,
        sql`${schema.products.type}::text ILIKE ${searchPattern} ESCAPE '\\'`,
      ),
    )
  }

  if (query.stok === 'menipis') {
    if (query.status === 'nonaktif') {
      return c.json({
        data: [],
        total: 0,
        page: query.halaman,
        pageSize: DEFAULT_PAGE_SIZE,
      })
    }

    const alertNameIds = evaluatedNames
      .filter((item) => item.hasActiveProduct && item.status !== 'aman')
      .map((item) => item.productNameId)

    if (alertNameIds.length === 0) {
      return c.json({
        data: [],
        total: 0,
        page: query.halaman,
        pageSize: DEFAULT_PAGE_SIZE,
      })
    }

    conditions.push(eq(schema.products.isActive, true))
    conditions.push(inArray(schema.products.productNameId, alertNameIds))
  } else if (query.status === 'aktif') {
    conditions.push(eq(schema.products.isActive, true))
  } else if (query.status === 'nonaktif') {
    conditions.push(eq(schema.products.isActive, false))
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined
  const offset = (query.halaman - 1) * DEFAULT_PAGE_SIZE

  const hasHistoryExpr = sql<boolean>`(
    EXISTS (SELECT 1 FROM stock_entries se WHERE se.product_id = ${schema.products.id})
    OR EXISTS (SELECT 1 FROM sale_items si WHERE si.product_id = ${schema.products.id})
  )`

  const orderColumns =
    query.stok === 'menipis'
      ? [
          asc(schema.productNames.stock),
          asc(schema.productNames.name),
          asc(schema.products.type),
          desc(schema.products.contentSize),
        ]
      : [
          desc(schema.products.isActive),
          asc(schema.productNames.name),
          asc(schema.products.type),
          desc(schema.products.contentSize),
        ]

  const [rows, totalRows] = await Promise.all([
    db
      .select({
        id: schema.products.id,
        productNameId: schema.products.productNameId,
        productName: schema.productNames.name,
        baseUnit: schema.productNames.baseUnit,
        stock: schema.productNames.stock,
        lowStockThreshold: schema.productNames.lowStockThreshold,
        type: schema.products.type,
        contentSize: schema.products.contentSize,
        sellPrice: schema.products.sellPrice,
        isActive: schema.products.isActive,
        hasHistory: hasHistoryExpr,
        createdAt: schema.products.createdAt,
        updatedAt: schema.products.updatedAt,
      })
      .from(schema.products)
      .innerJoin(
        schema.productNames,
        eq(schema.products.productNameId, schema.productNames.id),
      )
      .where(whereClause)
      .orderBy(...orderColumns)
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

  const total = Number(totalRows[0]?.total ?? 0)

  return c.json({
    data: rows.map((row) => {
      const stockNum = Number(row.stock)
      const customThreshold =
        row.lowStockThreshold !== null ? Number(row.lowStockThreshold) : null
      const { status: stockStatus, effectiveThreshold } =
        calculateStockAlertStatus({
          stock: stockNum,
          baseUnit: row.baseUnit,
          customThreshold,
          globalThresholds,
        })

      return {
        id: row.id,
        productNameId: row.productNameId,
        productName: row.productName,
        label: formatProductLabel({
          productName: row.productName,
          type: row.type,
          contentSize: row.contentSize,
        }),
        type: row.type,
        contentSize: row.contentSize,
        baseUnit: row.baseUnit,
        sellPrice: row.sellPrice,
        stock: stockNum,
        lowStockThreshold: customThreshold,
        effectiveLowStockThreshold: effectiveThreshold,
        stockStatus,
        isActive: row.isActive,
        hasHistory: Boolean(row.hasHistory),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }
    }),
    total,
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
  })
})

// Daftar ringkas barang AKTIF untuk pilihan dropdown (Barang Masuk & Kasir)
productsApi.get('/options', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const db = getDb()
  const rows = await db
    .select({
      id: schema.products.id,
      productNameId: schema.products.productNameId,
      productName: schema.productNames.name,
      baseUnit: schema.productNames.baseUnit,
      stock: schema.productNames.stock,
      type: schema.products.type,
      contentSize: schema.products.contentSize,
      sellPrice: schema.products.sellPrice,
      isActive: schema.products.isActive,
    })
    .from(schema.products)
    .innerJoin(
      schema.productNames,
      eq(schema.products.productNameId, schema.productNames.id),
    )
    .where(eq(schema.products.isActive, true))
    .orderBy(
      asc(schema.productNames.name),
      asc(schema.products.type),
      desc(schema.products.contentSize),
    )

  return c.json({
    data: rows.map((row) => ({
      id: row.id,
      productNameId: row.productNameId,
      productName: row.productName,
      label: formatProductLabel({
        productName: row.productName,
        type: row.type,
        contentSize: row.contentSize,
      }),
      type: row.type,
      contentSize: row.contentSize,
      baseUnit: row.baseUnit,
      sellPrice: row.sellPrice,
      stock: Number(row.stock),
      isActive: row.isActive,
    })),
  })
})

// Daftar Nama Barang beserta stok dasar, jumlah varian barang, dan daftar karung aktif
productsApi.get('/names', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const db = getDb()
  const [nameRows, productRows] = await Promise.all([
    db
      .select({
        id: schema.productNames.id,
        name: schema.productNames.name,
        baseUnit: schema.productNames.baseUnit,
        stock: schema.productNames.stock,
        lowStockThreshold: schema.productNames.lowStockThreshold,
        createdAt: schema.productNames.createdAt,
        updatedAt: schema.productNames.updatedAt,
      })
      .from(schema.productNames)
      .orderBy(asc(schema.productNames.name)),
    db
      .select({
        id: schema.products.id,
        productNameId: schema.products.productNameId,
        type: schema.products.type,
        contentSize: schema.products.contentSize,
        sellPrice: schema.products.sellPrice,
        isActive: schema.products.isActive,
      })
      .from(schema.products)
      .orderBy(desc(schema.products.contentSize)),
  ])

  const productsByNameId = new Map<
    string,
    Array<{
      id: string
      type: schema.ProductType
      contentSize: number
      sellPrice: number
      isActive: boolean
    }>
  >()

  for (const p of productRows) {
    const list = productsByNameId.get(p.productNameId) ?? []
    list.push(p)
    productsByNameId.set(p.productNameId, list)
  }

  return c.json({
    data: nameRows.map((row) => {
      const variants = productsByNameId.get(row.id) ?? []
      const karungProducts = variants
        .filter((vItem) => vItem.type === 'karung' && vItem.isActive)
        .sort((a, b) => b.contentSize - a.contentSize)
        .map((vItem) => ({
          id: vItem.id,
          size: vItem.contentSize,
          sellPrice: vItem.sellPrice,
          label: formatProductLabel({
            productName: row.name,
            type: 'karung',
            contentSize: vItem.contentSize,
          }),
        }))

      const activeProductCount = variants.filter((vItem) => vItem.isActive).length
      const inactiveProductCount = variants.length - activeProductCount

      return {
        id: row.id,
        name: row.name,
        baseUnit: row.baseUnit,
        stock: Number(row.stock),
        lowStockThreshold:
          row.lowStockThreshold !== null ? Number(row.lowStockThreshold) : null,
        productCount: variants.length,
        activeProductCount,
        inactiveProductCount,
        existingKarungSizes: variants
          .filter((vItem) => vItem.type === 'karung')
          .map((vItem) => vItem.contentSize),
        karungProducts,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }
    }),
  })
})

// Ubah nama barang (otomatis memperbarui label semua barang di bawah nama tersebut)
productsApi.patch('/names/:id', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const id = c.req.param('id')
  if (!isValidUuid(id)) {
    return c.json({ message: 'Nama barang tidak ditemukan.' }, 404)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data nama barang tidak valid.' }, 400)
  }

  const parsed = v.safeParse(productNameFormSchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali nama barang.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const { name } = parsed.output
  const db = getDb()

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: schema.productNames.id })
      .from(schema.productNames)
      .where(eq(schema.productNames.id, id))
      .limit(1)

    if (!existing) {
      return {
        ok: false as const,
        status: 404 as const,
        message: 'Nama barang tidak ditemukan.',
      }
    }

    const duplicate = await tx
      .select({ id: schema.productNames.id })
      .from(schema.productNames)
      .where(
        and(
          sql`lower(${schema.productNames.name}) = lower(${name})`,
          ne(schema.productNames.id, id),
        ),
      )
      .limit(1)

    if (duplicate.length > 0) {
      return {
        ok: false as const,
        status: 409 as const,
        message: `Nama barang "${name}" sudah terdaftar.`,
        fieldErrors: {
          name: `Nama barang "${name}" sudah digunakan.`,
        },
      }
    }

    const [updated] = await tx
      .update(schema.productNames)
      .set({
        name,
        updatedAt: new Date(),
      })
      .where(eq(schema.productNames.id, id))
      .returning({
        id: schema.productNames.id,
        name: schema.productNames.name,
        baseUnit: schema.productNames.baseUnit,
        stock: schema.productNames.stock,
      })

    return {
      ok: true as const,
      data: {
        id: updated.id,
        name: updated.name,
        baseUnit: updated.baseUnit,
        stock: Number(updated.stock),
      },
    }
  })

  if (!result.ok) {
    return c.json(
      { message: result.message, fieldErrors: result.fieldErrors },
      result.status,
    )
  }

  return c.json({ data: result.data })
})

// Aktifkan / nonaktifkan seluruh varian barang di bawah satu nama barang sekaligus
productsApi.patch('/names/:id/status', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const id = c.req.param('id')
  if (!isValidUuid(id)) {
    return c.json({ message: 'Nama barang tidak ditemukan.' }, 404)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data status tidak valid.' }, 400)
  }

  const parsed = v.safeParse(updateProductStatusSchema, body)
  if (!parsed.success) {
    return c.json({ message: 'Status aktif tidak valid.' }, 400)
  }

  const db = getDb()
  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: schema.productNames.id,
        name: schema.productNames.name,
      })
      .from(schema.productNames)
      .where(eq(schema.productNames.id, id))
      .limit(1)

    if (!existing) {
      return {
        ok: false as const,
        status: 404 as const,
        message: 'Nama barang tidak ditemukan.',
      }
    }

    const updatedRows = await tx
      .update(schema.products)
      .set({
        isActive: parsed.output.isActive,
        updatedAt: new Date(),
      })
      .where(eq(schema.products.productNameId, id))
      .returning({ id: schema.products.id })

    if (updatedRows.length === 0) {
      return {
        ok: false as const,
        status: 409 as const,
        message: `Nama barang "${existing.name}" belum memiliki varian barang untuk diubah statusnya.`,
      }
    }

    return {
      ok: true as const,
      data: {
        id: existing.id,
        name: existing.name,
        isActive: parsed.output.isActive,
        updatedCount: updatedRows.length,
      },
    }
  })

  if (!result.ok) {
    return c.json({ message: result.message }, result.status)
  }

  return c.json({ data: result.data })
})

// Hapus nama barang (hanya boleh jika tidak lagi dipakai barang mana pun)
productsApi.delete('/names/:id', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const id = c.req.param('id')
  if (!isValidUuid(id)) {
    return c.json({ message: 'Nama barang tidak ditemukan.' }, 404)
  }

  const db = getDb()

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: schema.productNames.id,
          name: schema.productNames.name,
        })
        .from(schema.productNames)
        .where(eq(schema.productNames.id, id))
        .limit(1)

      if (!existing) {
        return {
          ok: false as const,
          status: 404 as const,
          message: 'Nama barang tidak ditemukan.',
        }
      }

      const [linkedCountRow] = await tx
        .select({ total: count() })
        .from(schema.products)
        .where(eq(schema.products.productNameId, id))

      const linkedCount = Number(linkedCountRow?.total ?? 0)
      if (linkedCount > 0) {
        return {
          ok: false as const,
          status: 409 as const,
          message: `Nama barang "${existing.name}" tidak dapat dihapus karena masih dipakai oleh ${linkedCount} barang.`,
        }
      }

      await tx
        .delete(schema.productNames)
        .where(eq(schema.productNames.id, id))

      return { ok: true as const, name: existing.name }
    })

    if (!result.ok) {
      return c.json({ message: result.message }, result.status)
    }

    return c.json({ ok: true, id, name: result.name })
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return c.json(
        { message: 'Nama barang masih dipakai oleh daftar barang.' },
        409,
      )
    }
    throw error
  }
})

// Tambah barang baru (mendukung nama baru atomik, 6 jenis barang, multi-input karung, dan stok awal -> stock_entries hari ini)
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

  const parsed = v.safeParse(createProductSchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali data barang.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const input = parsed.output
  if (input.productNameId && !isValidUuid(input.productNameId)) {
    return c.json(
      {
        message: 'Nama barang yang dipilih tidak valid.',
        fieldErrors: { productNameId: 'Nama barang tidak valid.' },
      },
      400,
    )
  }

  const derivedBaseUnit = getBaseUnitForType(input.type)
  const lowStockThresholdValue =
    input.lowStockThreshold !== undefined ? input.lowStockThreshold : null
  if (
    lowStockThresholdValue !== null &&
    !isValidThresholdForBaseUnit(derivedBaseUnit, lowStockThresholdValue)
  ) {
    return c.json(
      {
        message:
          derivedBaseUnit === 'kg'
            ? 'Batas stok hampir habis untuk kg harus 0 atau lebih (maksimal 1 angka di belakang koma).'
            : `Batas stok hampir habis untuk ${derivedBaseUnit} harus bilangan bulat 0 atau lebih.`,
        fieldErrors: {
          lowStockThreshold: 'Format batas stok hampir habis tidak valid.',
        },
      },
      400,
    )
  }
  const hasExplicitThreshold =
    typeof body === 'object' &&
    body !== null &&
    Object.prototype.hasOwnProperty.call(body, 'lowStockThreshold')
  const normalizedThresholdSql =
    lowStockThresholdValue !== null
      ? toNumericString(lowStockThresholdValue)
      : null

  const session = getAuthSession(c)
  const todayWita = getTodayWita()
  const db = getDb()

  // Susun daftar item barang yang akan dibuat
  const itemsToCreate: Array<{
    type: schema.ProductType
    contentSize: number
    sellPrice: number
    initialStock: number
  }> = []

  if (isKarungType(input.type)) {
    for (const row of input.karungRows) {
      if (row.sellPrice !== null && row.sellPrice > 0) {
        const initStock = row.initialStock ?? 0
        if (!isValidContentSizeForType('karung', row.size)) {
          return c.json(
            { message: 'Ukuran karung hanya boleh 50, 25, 10, atau 5 kg.' },
            400,
          )
        }
        if (!isValidQuantityForType('karung', initStock, { allowZero: true })) {
          return c.json(
            {
              message: `Jumlah karung ${row.size} kg harus bilangan bulat 0 atau lebih.`,
            },
            400,
          )
        }
        itemsToCreate.push({
          type: 'karung',
          contentSize: row.size,
          sellPrice: row.sellPrice,
          initialStock: initStock,
        })
      }
    }
  } else {
    const contentSize = isCustomContentType(input.type)
      ? (input.contentSize ?? 0)
      : 1
    const sellPrice = input.sellPrice ?? 0
    const initialStock = input.initialStock ?? 0

    if (!isValidContentSizeForType(input.type, contentSize)) {
      return c.json(
        {
          message: `Isi untuk jenis ${input.type} tidak valid.`,
          fieldErrors: { contentSize: `Isi untuk jenis ${input.type} tidak valid.` },
        },
        400,
      )
    }
    if (
      !isValidQuantityForType(input.type, initialStock, { allowZero: true })
    ) {
      return c.json(
        {
          message:
            input.type === 'kg'
              ? 'Stok awal kg maksimal 1 angka di belakang koma (mis. 0,5).'
              : `Stok awal ${input.type} harus berupa bilangan bulat 0 atau lebih.`,
          fieldErrors: {
            initialStock: 'Format stok awal tidak sesuai jenis barang.',
          },
        },
        400,
      )
    }

    itemsToCreate.push({
      type: input.type,
      contentSize,
      sellPrice,
      initialStock,
    })
  }

  if (itemsToCreate.length === 0) {
    return c.json(
      { message: 'Minimal satu barang harus diisi sebelum disimpan.' },
      400,
    )
  }

  try {
    const result = await db.transaction(async (tx) => {
      // 1. Selesaikan atau buat nama barang secara atomik
      let productNameRow: {
        id: string
        name: string
        baseUnit: schema.BaseUnit
        stock: string
      }

      if (input.productNameId) {
        const [found] = await tx
          .select({
            id: schema.productNames.id,
            name: schema.productNames.name,
            baseUnit: schema.productNames.baseUnit,
            stock: schema.productNames.stock,
          })
          .from(schema.productNames)
          .where(eq(schema.productNames.id, input.productNameId))
          .for('update')

        if (!found) {
          return {
            ok: false as const,
            status: 404 as const,
            message: 'Nama barang yang dipilih tidak ditemukan.',
            fieldErrors: { productNameId: 'Nama barang tidak ditemukan.' },
          }
        }

        if (found.baseUnit !== derivedBaseUnit) {
          return {
            ok: false as const,
            status: 409 as const,
            message: `Nama barang "${found.name}" memakai satuan dasar ${found.baseUnit}, tidak bisa digabung dengan jenis ${input.type} (satuan dasar ${derivedBaseUnit}).`,
            fieldErrors: {
              type: `Pilih jenis dengan satuan dasar ${found.baseUnit}.`,
            },
          }
        }

        if (hasExplicitThreshold) {
          await tx
            .update(schema.productNames)
            .set({
              lowStockThreshold: normalizedThresholdSql,
              updatedAt: new Date(),
            })
            .where(eq(schema.productNames.id, found.id))
        }

        productNameRow = found
      } else {
        const [existingByName] = await tx
          .select({
            id: schema.productNames.id,
            name: schema.productNames.name,
            baseUnit: schema.productNames.baseUnit,
            stock: schema.productNames.stock,
          })
          .from(schema.productNames)
          .where(
            sql`lower(${schema.productNames.name}) = lower(${input.newProductName})`,
          )
          .for('update')

        if (existingByName) {
          if (existingByName.baseUnit !== derivedBaseUnit) {
            return {
              ok: false as const,
              status: 409 as const,
              message: `Nama barang "${existingByName.name}" sudah ada dengan satuan dasar ${existingByName.baseUnit}, tidak cocok dengan jenis ${input.type} (satuan dasar ${derivedBaseUnit}).`,
              fieldErrors: {
                type: `Nama ini sudah memakai satuan dasar ${existingByName.baseUnit}.`,
              },
            }
          }
          if (hasExplicitThreshold) {
            await tx
              .update(schema.productNames)
              .set({
                lowStockThreshold: normalizedThresholdSql,
                updatedAt: new Date(),
              })
              .where(eq(schema.productNames.id, existingByName.id))
          }
          productNameRow = existingByName
        } else {
          const [createdName] = await tx
            .insert(schema.productNames)
            .values({
              name: input.newProductName,
              baseUnit: derivedBaseUnit,
              stock: '0.0',
              lowStockThreshold: normalizedThresholdSql,
            })
            .returning({
              id: schema.productNames.id,
              name: schema.productNames.name,
              baseUnit: schema.productNames.baseUnit,
              stock: schema.productNames.stock,
            })

          productNameRow = createdName
        }
      }

      // 2. Pastikan kombinasi (nama, jenis, isi) belum terdaftar
      const existingProducts = await tx
        .select({
          type: schema.products.type,
          contentSize: schema.products.contentSize,
        })
        .from(schema.products)
        .where(eq(schema.products.productNameId, productNameRow.id))

      for (const item of itemsToCreate) {
        const isDuplicate = existingProducts.some(
          (ep) => ep.type === item.type && ep.contentSize === item.contentSize,
        )
        if (isDuplicate) {
          const duplicateLabel = formatProductLabel({
            productName: productNameRow.name,
            type: item.type,
            contentSize: item.contentSize,
          })
          return {
            ok: false as const,
            status: 409 as const,
            message: `Barang "${duplicateLabel}" sudah terdaftar.`,
            fieldErrors: {
              [isKarungType(item.type) ? 'karungRows' : 'type']:
                `Barang "${duplicateLabel}" sudah terdaftar.`,
            },
          }
        }
      }

      // 3. Simpan barang + catat stok awal sebagai barang masuk bertanggal hari ini (WITA)
      const createdProducts: Array<{
        id: string
        label: string
        type: schema.ProductType
        contentSize: number
        sellPrice: number
        initialStock: number
        baseQuantityAdded: number
      }> = []

      let totalAddedBaseTenths = 0

      for (const item of itemsToCreate) {
        const [created] = await tx
          .insert(schema.products)
          .values({
            productNameId: productNameRow.id,
            type: item.type,
            contentSize: item.contentSize,
            sellPrice: item.sellPrice,
            isActive: true,
          })
          .returning({
            id: schema.products.id,
            type: schema.products.type,
            contentSize: schema.products.contentSize,
            sellPrice: schema.products.sellPrice,
          })

        let baseQtyAdded = 0
        if (item.initialStock > 0) {
          baseQtyAdded = calculateBaseQuantity(
            item.initialStock,
            item.contentSize,
          )
          totalAddedBaseTenths += toTenths(baseQtyAdded)

          await tx.insert(schema.stockEntries).values({
            productId: created.id,
            quantity: toNumericString(item.initialStock),
            contentSize: item.contentSize,
            baseQuantity: toNumericString(baseQtyAdded),
            entryDate: todayWita,
            createdBy: session.user.id,
          })
        }

        createdProducts.push({
          id: created.id,
          label: formatProductLabel({
            productName: productNameRow.name,
            type: created.type,
            contentSize: created.contentSize,
          }),
          type: created.type,
          contentSize: created.contentSize,
          sellPrice: created.sellPrice,
          initialStock: item.initialStock,
          baseQuantityAdded: baseQtyAdded,
        })
      }

      let finalStock = Number(productNameRow.stock)
      if (totalAddedBaseTenths > 0) {
        const addedBaseStr = toNumericString(fromTenths(totalAddedBaseTenths))
        const [updatedName] = await tx
          .update(schema.productNames)
          .set({
            stock: sql`${schema.productNames.stock} + ${addedBaseStr}::numeric`,
            updatedAt: new Date(),
          })
          .where(eq(schema.productNames.id, productNameRow.id))
          .returning({ stock: schema.productNames.stock })

        finalStock = Number(updatedName.stock)
      }

      return {
        ok: true as const,
        data: {
          productNameId: productNameRow.id,
          productName: productNameRow.name,
          baseUnit: productNameRow.baseUnit,
          stock: finalStock,
          createdCount: createdProducts.length,
          totalBaseQuantityAdded: fromTenths(totalAddedBaseTenths),
          products: createdProducts,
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
  } catch (error) {
    if (isUniqueViolation(error)) {
      return c.json(
        { message: 'Kombinasi nama barang, jenis, dan isi sudah terdaftar.' },
        409,
      )
    }
    throw error
  }
})

// Ubah satu barang (harga jual selalu bisa; jenis & isi hanya bisa diubah jika belum punya riwayat)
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

  const parsed = v.safeParse(updateProductSchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali data barang.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const { type, contentSize, sellPrice, lowStockThreshold } = parsed.output
  const derivedBaseUnit = getBaseUnitForType(type)
  const lowStockThresholdValue =
    lowStockThreshold !== undefined ? lowStockThreshold : null
  if (
    lowStockThresholdValue !== null &&
    !isValidThresholdForBaseUnit(derivedBaseUnit, lowStockThresholdValue)
  ) {
    return c.json(
      {
        message:
          derivedBaseUnit === 'kg'
            ? 'Batas stok hampir habis untuk kg harus 0 atau lebih (maksimal 1 angka di belakang koma).'
            : `Batas stok hampir habis untuk ${derivedBaseUnit} harus bilangan bulat 0 atau lebih.`,
        fieldErrors: {
          lowStockThreshold: 'Format batas stok hampir habis tidak valid.',
        },
      },
      400,
    )
  }
  const hasExplicitThreshold =
    typeof body === 'object' &&
    body !== null &&
    Object.prototype.hasOwnProperty.call(body, 'lowStockThreshold')

  const db = getDb()
  const globalThresholds = await getGlobalLowStockThresholds(db)

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: schema.products.id,
        productNameId: schema.products.productNameId,
        type: schema.products.type,
        contentSize: schema.products.contentSize,
        sellPrice: schema.products.sellPrice,
        isActive: schema.products.isActive,
        productName: schema.productNames.name,
        baseUnit: schema.productNames.baseUnit,
        stock: schema.productNames.stock,
        lowStockThreshold: schema.productNames.lowStockThreshold,
      })
      .from(schema.products)
      .innerJoin(
        schema.productNames,
        eq(schema.products.productNameId, schema.productNames.id),
      )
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

    const hasHistory =
      Number(stockEntryCountRows[0]?.total ?? 0) > 0 ||
      Number(saleItemCountRows[0]?.total ?? 0) > 0

    const isChangingStructure =
      type !== existing.type || contentSize !== existing.contentSize

    if (hasHistory && isChangingStructure) {
      return {
        ok: false as const,
        status: 409 as const,
        message:
          'Jenis dan isi barang tidak boleh diubah karena barang sudah memiliki riwayat. Anda hanya dapat mengubah harga jual atau batas stok hampir habis.',
        fieldErrors: {
          type: 'Tidak dapat mengubah jenis/isi barang yang sudah berriwayat.',
        },
      }
    }

    const nameUpdateFields: {
      baseUnit?: schema.BaseUnit
      lowStockThreshold?: string | null
      updatedAt?: Date
    } = {}

    if (derivedBaseUnit !== existing.baseUnit) {
      const [siblingRows] = await tx
        .select({ total: count() })
        .from(schema.products)
        .where(
          and(
            eq(schema.products.productNameId, existing.productNameId),
            ne(schema.products.id, id),
          ),
        )

      const siblingCount = Number(siblingRows?.total ?? 0)
      if (siblingCount > 0 || Number(existing.stock) > 0) {
        return {
          ok: false as const,
          status: 409 as const,
          message: `Nama barang "${existing.productName}" memakai satuan dasar ${existing.baseUnit}, tidak cocok dengan jenis ${type} (satuan dasar ${derivedBaseUnit}).`,
          fieldErrors: {
            type: `Pilih jenis dengan satuan dasar ${existing.baseUnit}.`,
          },
        }
      }

      nameUpdateFields.baseUnit = derivedBaseUnit
    }

    const finalCustomThreshold = hasExplicitThreshold
      ? lowStockThresholdValue
      : existing.lowStockThreshold !== null
        ? Number(existing.lowStockThreshold)
        : null

    if (hasExplicitThreshold) {
      nameUpdateFields.lowStockThreshold =
        lowStockThresholdValue !== null
          ? toNumericString(lowStockThresholdValue)
          : null
    }

    const duplicate = await tx
      .select({ id: schema.products.id })
      .from(schema.products)
      .where(
        and(
          eq(schema.products.productNameId, existing.productNameId),
          eq(schema.products.type, type),
          eq(schema.products.contentSize, contentSize),
          ne(schema.products.id, id),
        ),
      )
      .limit(1)

    if (duplicate.length > 0) {
      const duplicateLabel = formatProductLabel({
        productName: existing.productName,
        type,
        contentSize,
      })
      return {
        ok: false as const,
        status: 409 as const,
        message: `Barang "${duplicateLabel}" sudah terdaftar.`,
        fieldErrors: {
          type: `Kombinasi "${duplicateLabel}" sudah ada.`,
        },
      }
    }

    if (
      nameUpdateFields.baseUnit !== undefined ||
      nameUpdateFields.lowStockThreshold !== undefined
    ) {
      await tx
        .update(schema.productNames)
        .set({
          ...nameUpdateFields,
          updatedAt: new Date(),
        })
        .where(eq(schema.productNames.id, existing.productNameId))
    }

    const [updated] = await tx
      .update(schema.products)
      .set({
        type,
        contentSize,
        sellPrice,
        updatedAt: new Date(),
      })
      .where(eq(schema.products.id, id))
      .returning({
        id: schema.products.id,
        productNameId: schema.products.productNameId,
        type: schema.products.type,
        contentSize: schema.products.contentSize,
        sellPrice: schema.products.sellPrice,
        isActive: schema.products.isActive,
        createdAt: schema.products.createdAt,
        updatedAt: schema.products.updatedAt,
      })

    const stockNum = Number(existing.stock)
    const { status: stockStatus, effectiveThreshold } =
      calculateStockAlertStatus({
        stock: stockNum,
        baseUnit: derivedBaseUnit,
        customThreshold: finalCustomThreshold,
        globalThresholds,
      })

    return {
      ok: true as const,
      data: {
        id: updated.id,
        productNameId: updated.productNameId,
        productName: existing.productName,
        label: formatProductLabel({
          productName: existing.productName,
          type: updated.type,
          contentSize: updated.contentSize,
        }),
        type: updated.type,
        contentSize: updated.contentSize,
        baseUnit: derivedBaseUnit,
        sellPrice: updated.sellPrice,
        stock: stockNum,
        lowStockThreshold: finalCustomThreshold,
        effectiveLowStockThreshold: effectiveThreshold,
        stockStatus,
        isActive: updated.isActive,
        hasHistory,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    }
  })

  if (!result.ok) {
    return c.json(
      { message: result.message, fieldErrors: result.fieldErrors },
      result.status,
    )
  }

  return c.json({ data: result.data })
})

// Aktifkan / nonaktifkan barang (solusi aman untuk barang yang sudah memiliki riwayat)
productsApi.patch('/:id/status', async (c) => {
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
    return c.json({ message: 'Format data status tidak valid.' }, 400)
  }

  const parsed = v.safeParse(updateProductStatusSchema, body)
  if (!parsed.success) {
    return c.json({ message: 'Status aktif tidak valid.' }, 400)
  }

  const db = getDb()
  const [updated] = await db
    .update(schema.products)
    .set({
      isActive: parsed.output.isActive,
      updatedAt: new Date(),
    })
    .where(eq(schema.products.id, id))
    .returning({
      id: schema.products.id,
      isActive: schema.products.isActive,
    })

  if (!updated) {
    return c.json({ message: 'Barang tidak ditemukan.' }, 404)
  }

  return c.json({ data: updated })
})

// Hapus barang (ditolak jika sudah punya riwayat transaksi atau barang masuk, sarankan nonaktifkan)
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
          type: schema.products.type,
          contentSize: schema.products.contentSize,
          productName: schema.productNames.name,
        })
        .from(schema.products)
        .innerJoin(
          schema.productNames,
          eq(schema.products.productNameId, schema.productNames.id),
        )
        .where(eq(schema.products.id, id))
        .limit(1)

      if (!existing) {
        return {
          ok: false as const,
          status: 404 as const,
          message: 'Barang tidak ditemukan.',
        }
      }

      const label = formatProductLabel({
        productName: existing.productName,
        type: existing.type,
        contentSize: existing.contentSize,
      })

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
          message: `Barang "${label}" tidak dapat dihapus karena sudah memiliki riwayat barang masuk atau transaksi. Gunakan tombol Nonaktifkan agar riwayat tetap utuh.`,
        }
      }

      await tx.delete(schema.products).where(eq(schema.products.id, id))

      return {
        ok: true as const,
        label,
      }
    })

    if (!result.ok) {
      return c.json({ message: result.message }, result.status)
    }

    return c.json({ ok: true, id, label: result.label })
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return c.json(
        {
          message:
            'Barang tidak dapat dihapus karena sudah memiliki riwayat. Gunakan tombol Nonaktifkan agar riwayat tetap utuh.',
        },
        409,
      )
    }
    throw error
  }
})
