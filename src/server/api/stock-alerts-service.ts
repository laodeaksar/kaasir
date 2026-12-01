import { asc, eq, sql } from 'drizzle-orm'
import type { BaseUnit } from '@/lib/products'
import {
  DEFAULT_LOW_STOCK_THRESHOLDS,
  LOGIN_LOW_STOCK_PREVIEW_LIMIT,
  calculateStockAlertStatus,
} from '@/lib/stock-alerts'
import type {
  GlobalLowStockThresholds,
  StockAlertStatus,
} from '@/lib/stock-alerts'
import type { Database } from '@/server/db'
import * as schema from '@/server/db/schema'

export interface EvaluatedProductNameStock {
  productNameId: string
  name: string
  baseUnit: BaseUnit
  stock: number
  lowStockThreshold: number | null
  effectiveThreshold: number
  status: StockAlertStatus
  hasActiveProduct: boolean
}

export interface StockAlertPreviewItem {
  productNameId: string
  name: string
  baseUnit: BaseUnit
  stock: number
  lowStockThreshold: number | null
  effectiveThreshold: number
  status: 'habis' | 'hampir_habis'
}

export interface StockAlertsSummaryData {
  totalAlertCount: number
  outOfStockCount: number
  lowStockCount: number
  previewLimit: number
  items: Array<StockAlertPreviewItem>
  globalThresholds: GlobalLowStockThresholds
}

export async function getGlobalLowStockThresholds(
  db: Database,
): Promise<GlobalLowStockThresholds> {
  const rows = await db
    .select({
      pcs: schema.settings.lowStockThresholdPcs,
      butir: schema.settings.lowStockThresholdButir,
      kg: schema.settings.lowStockThresholdKg,
    })
    .from(schema.settings)
    .where(eq(schema.settings.id, 1))
    .limit(1)

  const row = rows[0]
  if (!row) {
    return { ...DEFAULT_LOW_STOCK_THRESHOLDS }
  }

  return {
    pcs: row.pcs,
    butir: row.butir,
    kg: Number(row.kg),
  }
}

/**
 * Mengevaluasi status stok seluruh nama barang menggunakan satu fungsi perhitungan bersama.
 * Dipakai oleh endpoint ringkasan peringatan stok maupun filter daftar barang agar selalu konsisten.
 */
export async function evaluateAllProductNamesStock(db: Database): Promise<{
  globalThresholds: GlobalLowStockThresholds
  items: Array<EvaluatedProductNameStock>
}> {
  const hasActiveExpr = sql<boolean>`EXISTS (
    SELECT 1 FROM products p
    WHERE p.product_name_id = ${schema.productNames.id}
      AND p.is_active = true
  )`

  const [globalThresholds, rows] = await Promise.all([
    getGlobalLowStockThresholds(db),
    db
      .select({
        id: schema.productNames.id,
        name: schema.productNames.name,
        baseUnit: schema.productNames.baseUnit,
        stock: schema.productNames.stock,
        lowStockThreshold: schema.productNames.lowStockThreshold,
        hasActiveProduct: hasActiveExpr,
      })
      .from(schema.productNames)
      .orderBy(asc(schema.productNames.name)),
  ])

  const items: Array<EvaluatedProductNameStock> = rows.map((row) => {
    const stockNum = Number(row.stock)
    const customThreshold =
      row.lowStockThreshold !== null ? Number(row.lowStockThreshold) : null
    const { status, effectiveThreshold } = calculateStockAlertStatus({
      stock: stockNum,
      baseUnit: row.baseUnit,
      customThreshold,
      globalThresholds,
    })

    return {
      productNameId: row.id,
      name: row.name,
      baseUnit: row.baseUnit,
      stock: stockNum,
      lowStockThreshold: customThreshold,
      effectiveThreshold,
      status,
      hasActiveProduct: Boolean(row.hasActiveProduct),
    }
  })

  return { globalThresholds, items }
}

export async function getStockAlertsSummary(
  db: Database,
  previewLimit = LOGIN_LOW_STOCK_PREVIEW_LIMIT,
): Promise<StockAlertsSummaryData> {
  const { globalThresholds, items } = await evaluateAllProductNamesStock(db)

  const alerted = items.filter(
    (item): item is EvaluatedProductNameStock & { status: 'habis' | 'hampir_habis' } =>
      item.hasActiveProduct && item.status !== 'aman',
  )

  // Urutkan: Habis dulu, lalu stok paling sedikit, lalu nama A-Z
  alerted.sort((a, b) => {
    const priorityA = a.status === 'habis' ? 0 : 1
    const priorityB = b.status === 'habis' ? 0 : 1
    if (priorityA !== priorityB) return priorityA - priorityB
    if (a.stock !== b.stock) return a.stock - b.stock
    return a.name.localeCompare(b.name, 'id-ID')
  })

  const outOfStockCount = alerted.filter((i) => i.status === 'habis').length
  const lowStockCount = alerted.length - outOfStockCount

  return {
    totalAlertCount: alerted.length,
    outOfStockCount,
    lowStockCount,
    previewLimit,
    items: alerted.slice(0, previewLimit).map((item) => ({
      productNameId: item.productNameId,
      name: item.name,
      baseUnit: item.baseUnit,
      stock: item.stock,
      lowStockThreshold: item.lowStockThreshold,
      effectiveThreshold: item.effectiveThreshold,
      status: item.status,
    })),
    globalThresholds,
  }
}
