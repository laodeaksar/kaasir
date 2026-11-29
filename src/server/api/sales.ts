import { and, asc, count, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { getDb, isDatabaseConfigured } from '@/server/db'
import * as schema from '@/server/db/schema'
import { createSaleSchema, salesListSearchSchema } from '@/validators/sales'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'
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

export interface InsufficientStockItem {
  productId: string
  productName: string
  unit: string
  requestedQuantity: number
  availableStock: number
}

export const salesApi = new Hono<ApiEnv>()

// Bisa diakses oleh kasir maupun admin (wajib login)
salesApi.use('*', requireAuth)

// Riwayat transaksi penjualan (terbaru dulu, pagination 20 baris)
salesApi.get('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const query = v.parse(salesListSearchSchema, {
    halaman: c.req.query('halaman'),
  })

  const db = getDb()
  const offset = (query.halaman - 1) * DEFAULT_PAGE_SIZE

  const [saleRows, totalRows] = await Promise.all([
    db
      .select({
        id: schema.sales.id,
        saleDate: schema.sales.saleDate,
        total: schema.sales.total,
        paymentStatus: schema.sales.paymentStatus,
        customerId: schema.sales.customerId,
        customerName: schema.customers.name,
        createdByName: schema.user.name,
        createdByUsername: schema.user.username,
        createdAt: schema.sales.createdAt,
      })
      .from(schema.sales)
      .leftJoin(
        schema.customers,
        eq(schema.sales.customerId, schema.customers.id),
      )
      .innerJoin(schema.user, eq(schema.sales.createdBy, schema.user.id))
      .orderBy(desc(schema.sales.saleDate), desc(schema.sales.createdAt))
      .limit(DEFAULT_PAGE_SIZE)
      .offset(offset),
    db.select({ total: count() }).from(schema.sales),
  ])

  const saleIds = saleRows.map((row) => row.id)
  const itemsBySaleId = new Map<
    string,
    Array<{
      productName: string
      unit: string
      quantity: number
      unitPrice: number
    }>
  >()

  if (saleIds.length > 0) {
    const itemRows = await db
      .select({
        saleId: schema.saleItems.saleId,
        productName: schema.products.name,
        unit: schema.products.unit,
        quantity: schema.saleItems.quantity,
        unitPrice: schema.saleItems.unitPrice,
      })
      .from(schema.saleItems)
      .innerJoin(
        schema.products,
        eq(schema.saleItems.productId, schema.products.id),
      )
      .where(inArray(schema.saleItems.saleId, saleIds))

    for (const item of itemRows) {
      const list = itemsBySaleId.get(item.saleId) ?? []
      list.push({
        productName: item.productName,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })
      itemsBySaleId.set(item.saleId, list)
    }
  }

  const total = Number(totalRows[0]?.total ?? 0)

  return c.json({
    data: saleRows.map((row) => ({
      id: row.id,
      saleDate: row.saleDate.toISOString(),
      total: row.total,
      paymentStatus: row.paymentStatus,
      customerId: row.customerId,
      customerName: row.customerName ?? null,
      createdByName: row.createdByName || row.createdByUsername,
      items: itemsBySaleId.get(row.id) ?? [],
    })),
    total,
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
  })
})

// Simpan transaksi penjualan secara atomik:
// - Harga SELALU dibaca dari database (kiriman harga dari luar diabaikan)
// - Cek stok semua barang mencukupi (termasuk stok 0) dengan row lock FOR UPDATE
// - Simpan transaksi + isi transaksi (dengan salinan harga) + kurangi stok dalam 1 transaksi DB
salesApi.post('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data transaksi tidak valid.' }, 400)
  }

  const normalizedBody =
    body && typeof body === 'object'
      ? { customerId: '', ...(body as Record<string, unknown>) }
      : body

  const parsed = v.safeParse(createSaleSchema, normalizedBody)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali data transaksi penjualan.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const { items, paymentStatus, customerId } = parsed.output

  // Gabungkan barang yang sama jika dikirim lebih dari sekali agar cek stok akurat
  const quantityByProductId = new Map<string, number>()
  for (const item of items) {
    if (!isValidUuid(item.productId)) {
      return c.json(
        { message: 'Salah satu barang di keranjang tidak valid.' },
        400,
      )
    }
    const prevQty = quantityByProductId.get(item.productId) ?? 0
    quantityByProductId.set(item.productId, prevQty + item.quantity)
  }

  if (paymentStatus === 'utang' && !isValidUuid(customerId)) {
    return c.json(
      {
        message: 'Pembeli yang dipilih tidak valid.',
        fieldErrors: {
          customerId: 'Pilih pembeli yang valid untuk transaksi utang.',
        },
      },
      400,
    )
  }

  const sortedProductIds = Array.from(quantityByProductId.keys()).sort()
  const session = getAuthSession(c)
  const db = getDb()

  const result = await db.transaction(async (tx) => {
    let customerName: string | null = null
    if (paymentStatus === 'utang') {
      const [customerRow] = await tx
        .select({
          id: schema.customers.id,
          name: schema.customers.name,
        })
        .from(schema.customers)
        .where(eq(schema.customers.id, customerId))
        .limit(1)

      if (!customerRow) {
        return {
          ok: false as const,
          status: 404 as const,
          code: 'CUSTOMER_NOT_FOUND',
          message: 'Pembeli tidak ditemukan. Pilih atau tambahkan pembeli terlebih dahulu.',
          fieldErrors: {
            customerId: 'Pembeli tidak ditemukan.',
          },
        }
      }
      customerName = customerRow.name
    }

    // Kunci baris produk secara berurutan (anti deadlock & anti race condition)
    const productRows = await tx
      .select({
        id: schema.products.id,
        name: schema.products.name,
        unit: schema.products.unit,
        sellPrice: schema.products.sellPrice,
        stock: schema.products.stock,
      })
      .from(schema.products)
      .where(inArray(schema.products.id, sortedProductIds))
      .orderBy(asc(schema.products.id))
      .for('update')

    const productMap = new Map(productRows.map((p) => [p.id, p]))

    for (const productId of sortedProductIds) {
      if (!productMap.has(productId)) {
        return {
          ok: false as const,
          status: 404 as const,
          code: 'PRODUCT_NOT_FOUND',
          message:
            'Salah satu barang di keranjang tidak ditemukan. Muat ulang halaman lalu coba lagi.',
        }
      }
    }

    // Periksa kecukupan stok SEMUA barang sebelum menyimpan apa pun
    const insufficientItems: Array<InsufficientStockItem> = []
    for (const productId of sortedProductIds) {
      const product = productMap.get(productId)!
      const requestedQuantity = quantityByProductId.get(productId)!
      if (product.stock < requestedQuantity) {
        insufficientItems.push({
          productId: product.id,
          productName: product.name,
          unit: product.unit,
          requestedQuantity,
          availableStock: product.stock,
        })
      }
    }

    if (insufficientItems.length > 0) {
      const first = insufficientItems[0]
      const message =
        insufficientItems.length === 1
          ? `Stok ${first.productName} tidak mencukupi. Stok tersedia: ${first.availableStock} ${first.unit}.`
          : `Stok ${insufficientItems.length} barang tidak mencukupi (termasuk ${first.productName}: tersedia ${first.availableStock} ${first.unit}).`

      return {
        ok: false as const,
        status: 409 as const,
        code: 'INSUFFICIENT_STOCK',
        message,
        details: {
          insufficientItems,
        },
      }
    }

    // Hitung total murni dari harga jual di database
    let total = 0
    const preparedItems = sortedProductIds.map((productId) => {
      const product = productMap.get(productId)!
      const quantity = quantityByProductId.get(productId)!
      const unitPrice = product.sellPrice
      total += unitPrice * quantity
      return {
        productId,
        quantity,
        unitPrice,
      }
    })

    const [createdSale] = await tx
      .insert(schema.sales)
      .values({
        total,
        paymentStatus,
        customerId: paymentStatus === 'utang' ? customerId : null,
        createdBy: session.user.id,
      })
      .returning({
        id: schema.sales.id,
        saleDate: schema.sales.saleDate,
        total: schema.sales.total,
        paymentStatus: schema.sales.paymentStatus,
      })

    await tx.insert(schema.saleItems).values(
      preparedItems.map((item) => ({
        saleId: createdSale.id,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    )

    // Kurangi stok tiap barang dengan pengaman stock >= quantity
    const now = new Date()
    for (const item of preparedItems) {
      const updated = await tx
        .update(schema.products)
        .set({
          stock: sql`${schema.products.stock} - ${item.quantity}`,
          updatedAt: now,
        })
        .where(
          and(
            eq(schema.products.id, item.productId),
            gte(schema.products.stock, item.quantity),
          ),
        )
        .returning({ id: schema.products.id })

      if (updated.length === 0) {
        throw new Error('Gagal mengurangi stok karena perubahan stok bersamaan.')
      }
    }

    return {
      ok: true as const,
      data: {
        id: createdSale.id,
        saleDate: createdSale.saleDate.toISOString(),
        total: createdSale.total,
        paymentStatus: createdSale.paymentStatus,
        customerName,
        itemsCount: preparedItems.length,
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
