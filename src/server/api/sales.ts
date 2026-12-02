import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { formatRupiah } from '@/lib/format'
import {
  calculateBaseQuantity,
  calculateLineSubtotal,
  formatProductLabel,
  formatQuantity,
  fromTenths,
  isValidQuantityForType,
  toNumericString,
  toTenths,
} from '@/lib/products'
import { getDb, isDatabaseConfigured } from '@/server/db'
import { isSchemaOutdatedError, isUndefinedColumnError } from '@/server/db/errors'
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
  productNameId: string
  productName: string
  baseUnit: schema.BaseUnit
  requestedBaseQuantity: number
  availableStock: number
  involvedLabels: Array<string>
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

  let saleRows: Array<{
    id: string
    saleDate: Date
    total: number
    paidAmount: number
    paymentStatus: schema.SalePaymentStatus
    customerId: string | null
    customerName: string | null
    createdByName: string
    createdByUsername: string
    createdAt: Date
  }>
  let totalRows: Array<{ total: number }>

  try {
    ;[saleRows, totalRows] = await Promise.all([
      db
        .select({
          id: schema.sales.id,
          saleDate: schema.sales.saleDate,
          total: schema.sales.total,
          paidAmount: schema.sales.paidAmount,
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
  } catch (error) {
    if (!isUndefinedColumnError(error)) {
      throw error
    }
    const [legacySaleRows, legacyTotalRows] = await Promise.all([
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
    saleRows = legacySaleRows.map((row) => ({
      ...row,
      paidAmount: row.paymentStatus === 'lunas' ? row.total : 0,
    }))
    totalRows = legacyTotalRows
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

  const total = Number(totalRows[0]?.total ?? 0)

  return c.json({
    data: saleRows.map((row) => {
      const paidAmount =
        row.paymentStatus === 'lunas' ? row.total : row.paidAmount
      const remainingDebt =
        row.paymentStatus === 'lunas' ? 0 : Math.max(0, row.total - paidAmount)
      return {
        id: row.id,
        saleDate: row.saleDate.toISOString(),
        total: row.total,
        paidAmount,
        remainingDebt,
        paymentStatus: row.paymentStatus,
        customerId: row.customerId,
        customerName: row.customerName ?? null,
        createdByName: row.createdByName || row.createdByUsername,
        items: itemsBySaleId.get(row.id) ?? [],
      }
    }),
    total,
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
  })
})

// Simpan transaksi penjualan secara atomik:
// - Harga SELALU dibaca dari database (kiriman harga dari luar diabaikan)
// - Jumlah dasar per NAMA BARANG dijumlahkan dulu sebelum dicek terhadap stok (dengan lock FOR UPDATE)
// - Stok tidak pernah negatif; penjualan melebihi stok ditolak (409 INSUFFICIENT_STOCK)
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

  const { items, paymentStatus, customerId, paidAmount } = parsed.output
  const requiresCustomer = paymentStatus === 'utang' || paymentStatus === 'cicil'

  // Gabungkan barang yang sama jika dikirim lebih dari sekali (pakai persepuluhan agar presisi)
  const quantityTenthsByProductId = new Map<string, number>()
  for (const item of items) {
    if (!isValidUuid(item.productId)) {
      return c.json(
        { message: 'Salah satu barang di keranjang tidak valid.' },
        400,
      )
    }
    const prevTenths = quantityTenthsByProductId.get(item.productId) ?? 0
    quantityTenthsByProductId.set(
      item.productId,
      prevTenths + toTenths(item.quantity),
    )
  }

  if (requiresCustomer && !isValidUuid(customerId)) {
    return c.json(
      {
        message: 'Pembeli yang dipilih tidak valid.',
        fieldErrors: {
          customerId:
            'Pilih pembeli yang valid untuk transaksi utang atau bayar sebagian.',
        },
      },
      400,
    )
  }

  const sortedProductIds = Array.from(quantityTenthsByProductId.keys()).sort()
  const session = getAuthSession(c)
  const db = getDb()

  const executeSaleTransaction = (includePaidAmount: boolean) =>
    db.transaction(async (tx) => {
    let customerName: string | null = null
    if (requiresCustomer) {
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
          message:
            'Pembeli tidak ditemukan. Pilih atau tambahkan pembeli terlebih dahulu.',
          fieldErrors: {
            customerId: 'Pembeli tidak ditemukan.',
          },
        }
      }
      customerName = customerRow.name
    }

    // Ambil seluruh barang yang dibeli
    const productRows = await tx
      .select({
        id: schema.products.id,
        productNameId: schema.products.productNameId,
        type: schema.products.type,
        contentSize: schema.products.contentSize,
        sellPrice: schema.products.sellPrice,
        isActive: schema.products.isActive,
      })
      .from(schema.products)
      .where(inArray(schema.products.id, sortedProductIds))

    const productMap = new Map(productRows.map((p) => [p.id, p]))

    for (const productId of sortedProductIds) {
      const product = productMap.get(productId)
      if (!product) {
        return {
          ok: false as const,
          status: 404 as const,
          code: 'PRODUCT_NOT_FOUND',
          message:
            'Salah satu barang di keranjang tidak ditemukan. Muat ulang halaman lalu coba lagi.',
        }
      }
      if (!product.isActive) {
        return {
          ok: false as const,
          status: 409 as const,
          code: 'PRODUCT_INACTIVE',
          message:
            'Salah satu barang di keranjang sedang nonaktif dan tidak dapat dijual.',
        }
      }

      const qty = fromTenths(quantityTenthsByProductId.get(productId)!)
      if (!isValidQuantityForType(product.type, qty)) {
        return {
          ok: false as const,
          status: 400 as const,
          code: 'INVALID_QUANTITY',
          message:
            product.type === 'kg'
              ? 'Jumlah barang jenis kg maksimal 1 angka di belakang koma (mis. 0,5).'
              : `Jumlah untuk jenis ${product.type} harus berupa bilangan bulat lebih dari 0.`,
        }
      }
    }

    // Kunci baris NAMA BARANG secara berurutan (anti deadlock & anti race condition)
    const sortedProductNameIds = Array.from(
      new Set(productRows.map((p) => p.productNameId)),
    ).sort()

    const productNameRows = await tx
      .select({
        id: schema.productNames.id,
        name: schema.productNames.name,
        baseUnit: schema.productNames.baseUnit,
        stock: schema.productNames.stock,
      })
      .from(schema.productNames)
      .where(inArray(schema.productNames.id, sortedProductNameIds))
      .orderBy(asc(schema.productNames.id))
      .for('update')

    const productNameMap = new Map(productNameRows.map((pn) => [pn.id, pn]))

    // Jumlahkan kebutuhan satuan dasar per NAMA BARANG sebelum dicek terhadap stok
    const neededTenthsByNameId = new Map<string, number>()
    const labelsByNameId = new Map<string, Array<string>>()

    for (const productId of sortedProductIds) {
      const product = productMap.get(productId)!
      const pn = productNameMap.get(product.productNameId)!
      const qty = fromTenths(quantityTenthsByProductId.get(productId)!)
      const baseQty = calculateBaseQuantity(qty, product.contentSize)
      const prevTenths = neededTenthsByNameId.get(pn.id) ?? 0
      neededTenthsByNameId.set(pn.id, prevTenths + toTenths(baseQty))

      const labels = labelsByNameId.get(pn.id) ?? []
      labels.push(
        formatProductLabel({
          productName: pn.name,
          type: product.type,
          contentSize: product.contentSize,
        }),
      )
      labelsByNameId.set(pn.id, labels)
    }

    const insufficientItems: Array<InsufficientStockItem> = []
    for (const productNameId of sortedProductNameIds) {
      const pn = productNameMap.get(productNameId)!
      const availableStock = Number(pn.stock)
      const availableTenths = toTenths(availableStock)
      const neededTenths = neededTenthsByNameId.get(productNameId) ?? 0

      if (availableTenths < neededTenths) {
        insufficientItems.push({
          productNameId: pn.id,
          productName: pn.name,
          baseUnit: pn.baseUnit,
          requestedBaseQuantity: fromTenths(neededTenths),
          availableStock,
          involvedLabels: labelsByNameId.get(pn.id) ?? [pn.name],
        })
      }
    }

    if (insufficientItems.length > 0) {
      const first = insufficientItems[0]
      const message =
        insufficientItems.length === 1
          ? `Stok ${first.productName} tidak mencukupi. Stok tersedia: ${formatQuantity(first.availableStock)} ${first.baseUnit}, dibutuhkan: ${formatQuantity(first.requestedBaseQuantity)} ${first.baseUnit}.`
          : `Stok ${insufficientItems.length} nama barang tidak mencukupi (termasuk ${first.productName}: tersedia ${formatQuantity(first.availableStock)} ${first.baseUnit}).`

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
      const quantity = fromTenths(quantityTenthsByProductId.get(productId)!)
      const baseQuantity = calculateBaseQuantity(quantity, product.contentSize)
      const unitPrice = product.sellPrice
      total += calculateLineSubtotal(quantity, unitPrice)

      return {
        productId,
        quantityStr: toNumericString(quantity),
        contentSize: product.contentSize,
        baseQuantityStr: toNumericString(baseQuantity),
        unitPrice,
      }
    })

    // Validasi nominal dibayar awal terhadap total harga asli dari database
    let resolvedPaidAmount = 0
    if (paymentStatus === 'lunas') {
      resolvedPaidAmount = total
    } else if (paymentStatus === 'cicil') {
      if (
        typeof paidAmount !== 'number' ||
        !Number.isInteger(paidAmount) ||
        paidAmount <= 0
      ) {
        const msg = 'Jumlah dibayar sekarang wajib lebih dari Rp 0.'
        return {
          ok: false as const,
          status: 400 as const,
          code: 'INVALID_PAID_AMOUNT',
          message: msg,
          fieldErrors: { paidAmount: msg },
        }
      }
      if (paidAmount >= total) {
        const msg = `Jumlah dibayar sebagian harus kurang dari total belanja (${formatRupiah(total)}). Pilih "Lunas" jika dibayar penuh.`
        return {
          ok: false as const,
          status: 400 as const,
          code: 'INVALID_PAID_AMOUNT',
          message: msg,
          fieldErrors: { paidAmount: msg },
        }
      }
      resolvedPaidAmount = paidAmount
    }

    let createdSale: {
      id: string
      saleDate: Date
      total: number
      paidAmount: number
      paymentStatus: schema.SalePaymentStatus
    }

    if (includePaidAmount) {
      const [inserted] = await tx
        .insert(schema.sales)
        .values({
          total,
          paidAmount: resolvedPaidAmount,
          paymentStatus,
          customerId: requiresCustomer ? customerId : null,
          createdBy: session.user.id,
        })
        .returning({
          id: schema.sales.id,
          saleDate: schema.sales.saleDate,
          total: schema.sales.total,
          paidAmount: schema.sales.paidAmount,
          paymentStatus: schema.sales.paymentStatus,
        })
      createdSale = inserted
    } else {
      const [inserted] = await tx
        .insert(schema.sales)
        .values({
          total,
          paymentStatus,
          customerId: requiresCustomer ? customerId : null,
          createdBy: session.user.id,
        })
        .returning({
          id: schema.sales.id,
          saleDate: schema.sales.saleDate,
          total: schema.sales.total,
          paymentStatus: schema.sales.paymentStatus,
        })
      createdSale = {
        ...inserted,
        paidAmount: inserted.paymentStatus === 'lunas' ? inserted.total : 0,
      }
    }

    await tx.insert(schema.saleItems).values(
      preparedItems.map((item) => ({
        saleId: createdSale.id,
        productId: item.productId,
        quantity: item.quantityStr,
        contentSize: item.contentSize,
        baseQuantity: item.baseQuantityStr,
        unitPrice: item.unitPrice,
      })),
    )

    // Catat pembayaran awal ke tabel debt_payments secara atomik agar sisa utang dihitung konsisten
    if (paymentStatus === 'cicil' && resolvedPaidAmount > 0) {
      await tx.insert(schema.debtPayments).values({
        customerId,
        saleId: createdSale.id,
        amount: resolvedPaidAmount,
        paymentDate: createdSale.saleDate,
        createdBy: session.user.id,
      })
    }

    // Kurangi stok tiap NAMA BARANG dengan pengaman stock >= totalNeeded
    const now = new Date()
    for (const productNameId of sortedProductNameIds) {
      const neededTenths = neededTenthsByNameId.get(productNameId) ?? 0
      const neededStr = toNumericString(fromTenths(neededTenths))

      const updated = await tx
        .update(schema.productNames)
        .set({
          stock: sql`${schema.productNames.stock} - ${neededStr}::numeric`,
          updatedAt: now,
        })
        .where(
          and(
            eq(schema.productNames.id, productNameId),
            sql`${schema.productNames.stock} >= ${neededStr}::numeric`,
          ),
        )
        .returning({ id: schema.productNames.id })

      if (updated.length === 0) {
        throw new Error(
          'Gagal mengurangi stok karena perubahan stok bersamaan.',
        )
      }
    }

    const remainingDebt =
      createdSale.paymentStatus === 'lunas'
        ? 0
        : Math.max(0, createdSale.total - createdSale.paidAmount)

    return {
      ok: true as const,
      data: {
        id: createdSale.id,
        saleDate: createdSale.saleDate.toISOString(),
        total: createdSale.total,
        paidAmount: createdSale.paidAmount,
        remainingDebt,
        paymentStatus: createdSale.paymentStatus,
        customerName,
        itemsCount: preparedItems.length,
      },
    }
  })

  let result: Awaited<ReturnType<typeof executeSaleTransaction>>
  try {
    result = await executeSaleTransaction(true)
  } catch (error) {
    if (paymentStatus === 'cicil' && isSchemaOutdatedError(error)) {
      return c.json(
        {
          code: 'DB_SCHEMA_OUTDATED',
          message:
            'Fitur Bayar Sebagian memerlukan migrasi database terbaru. Pastikan migrasi sudah dijalankan ke database aktif aplikasi ini.',
        },
        503,
      )
    }
    if (paymentStatus !== 'cicil' && isUndefinedColumnError(error)) {
      result = await executeSaleTransaction(false)
    } else {
      throw error
    }
  }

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
