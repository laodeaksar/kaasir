import type { BaseUnit } from './products'
import { hasAtMostOneDecimal, toTenths } from './products'

export const DEFAULT_LOW_STOCK_THRESHOLDS: Record<BaseUnit, number> = {
  pcs: 15,
  butir: 30,
  kg: 50,
}

export const LOGIN_LOW_STOCK_PREVIEW_LIMIT = 5

export const STOCK_FILTER_VALUES = ['semua', 'menipis'] as const
export type StockFilterValue = (typeof STOCK_FILTER_VALUES)[number]

export type StockAlertStatus = 'aman' | 'hampir_habis' | 'habis'

export interface GlobalLowStockThresholds {
  pcs: number
  butir: number
  kg: number
}

/**
 * Mengembalikan batas stok hampir habis yang berlaku untuk satu nama barang:
 * memakai batas khusus nama barang jika diisi, jika kosong memakai batas umum per satuan dasar.
 */
export function getEffectiveLowStockThreshold(
  baseUnit: BaseUnit,
  customThreshold: number | null | undefined,
  globalThresholds: GlobalLowStockThresholds,
): number {
  if (
    customThreshold !== null &&
    customThreshold !== undefined &&
    Number.isFinite(customThreshold) &&
    customThreshold >= 0
  ) {
    return customThreshold
  }
  return globalThresholds[baseUnit]
}

/**
 * Satu fungsi bersama untuk menghitung status stok per nama barang dari stok saat ini:
 * - Habis: stok <= 0
 * - Hampir habis: stok > 0 dan stok <= batas yang berlaku
 * - Aman: stok > batas yang berlaku
 */
export function calculateStockAlertStatus(input: {
  stock: number
  baseUnit: BaseUnit
  customThreshold: number | null | undefined
  globalThresholds: GlobalLowStockThresholds
}): {
  status: StockAlertStatus
  effectiveThreshold: number
} {
  const effectiveThreshold = getEffectiveLowStockThreshold(
    input.baseUnit,
    input.customThreshold,
    input.globalThresholds,
  )

  const stockTenths = toTenths(input.stock)
  const thresholdTenths = toTenths(effectiveThreshold)

  if (stockTenths <= 0) {
    return { status: 'habis', effectiveThreshold }
  }

  if (stockTenths <= thresholdTenths) {
    return { status: 'hampir_habis', effectiveThreshold }
  }

  return { status: 'aman', effectiveThreshold }
}

/**
 * Validasi batas stok hampir habis per satuan dasar:
 * - Semua satuan: angka >= 0
 * - kg: boleh 1 angka di belakang koma (mis. 2,5 kg)
 * - pcs & butir: wajib bilangan bulat
 */
export function isValidThresholdForBaseUnit(
  baseUnit: BaseUnit,
  value: number,
): boolean {
  if (!Number.isFinite(value) || value < 0) return false
  if (baseUnit === 'kg') {
    return hasAtMostOneDecimal(value)
  }
  return Number.isInteger(value)
}

export function getStockAlertStatusLabel(status: StockAlertStatus): string {
  switch (status) {
    case 'habis':
      return 'Habis'
    case 'hampir_habis':
      return 'Hampir habis'
    case 'aman':
      return 'Aman'
  }
}
