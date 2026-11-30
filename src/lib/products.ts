export const BASE_UNITS = ['pcs', 'butir', 'kg'] as const
export type BaseUnit = (typeof BASE_UNITS)[number]

export const PRODUCT_TYPES = [
  'pcs',
  'butir',
  'kg',
  'dus',
  'rak',
  'karung',
] as const
export type ProductType = (typeof PRODUCT_TYPES)[number]

export const KARUNG_SIZES = [50, 25, 10, 5] as const
export type KarungSize = (typeof KARUNG_SIZES)[number]

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  pcs: 'pcs (satuan)',
  butir: 'butir (satuan)',
  kg: 'kg (eceran)',
  dus: 'dus (isi pcs)',
  rak: 'rak (isi butir)',
  karung: 'karung (ukuran kg)',
}

const quantityFormatter = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
})

/**
 * Menurunkan satuan dasar dari jenis barang:
 * - pcs & dus -> pcs
 * - butir & rak -> butir
 * - kg & karung -> kg
 */
export function getBaseUnitForType(type: ProductType): BaseUnit {
  switch (type) {
    case 'pcs':
    case 'dus':
      return 'pcs'
    case 'butir':
    case 'rak':
      return 'butir'
    case 'kg':
    case 'karung':
      return 'kg'
  }
}

export function isBasicProductType(type: ProductType): boolean {
  return type === 'pcs' || type === 'butir' || type === 'kg'
}

export function isCustomContentType(type: ProductType): boolean {
  return type === 'dus' || type === 'rak'
}

export function isKarungType(type: ProductType): boolean {
  return type === 'karung'
}

/**
 * Hanya jenis `kg` eceran yang mendukung angka desimal (maksimal 1 angka di belakang koma).
 */
export function isDecimalAllowedForType(type: ProductType): boolean {
  return type === 'kg'
}

export function isValidKarungSize(size: number): size is KarungSize {
  return KARUNG_SIZES.includes(size as KarungSize)
}

/**
 * Konversi angka ke satuan persepuluhan (bilangan bulat) untuk mencegah
 * galat pembulatan floating-point (misalnya 0.1 + 0.2 !== 0.3).
 */
export function toTenths(value: number): number {
  return Math.round(value * 10)
}

export function fromTenths(tenths: number): number {
  return Math.round(tenths) / 10
}

/**
 * Mengubah angka ke string dengan tepat 1 angka di belakang koma untuk kolom PostgreSQL `numeric(12, 1)`.
 */
export function toNumericString(value: number): string {
  const safeTenths = toTenths(Number.isFinite(value) ? value : 0)
  return (safeTenths / 10).toFixed(1)
}

/**
 * Memeriksa apakah nilai memiliki maksimal 1 angka di belakang koma.
 */
export function hasAtMostOneDecimal(value: number): boolean {
  if (!Number.isFinite(value)) return false
  return Math.abs(value * 10 - Math.round(value * 10)) < 1e-6
}

/**
 * Memeriksa validitas jumlah sesuai jenis barang:
 * - Untuk `kg`: boleh 1 angka desimal (kelipatan 0.1)
 * - Untuk jenis lainnya: wajib bilangan bulat
 */
export function isValidQuantityForType(
  type: ProductType,
  value: number,
  options?: { allowZero?: boolean },
): boolean {
  if (!Number.isFinite(value)) return false
  const allowZero = options?.allowZero ?? false
  if (allowZero ? value < 0 : value <= 0) return false

  if (isDecimalAllowedForType(type)) {
    return hasAtMostOneDecimal(value)
  }
  return Number.isInteger(value)
}

/**
 * Memeriksa validitas nilai `isi` (content_size) sesuai jenis barang.
 */
export function isValidContentSizeForType(
  type: ProductType,
  contentSize: number,
): boolean {
  if (!Number.isInteger(contentSize) || contentSize <= 0) return false
  if (isBasicProductType(type)) return contentSize === 1
  if (isKarungType(type)) return isValidKarungSize(contentSize)
  return contentSize >= 1
}

/**
 * Menghitung jumlah dalam satuan dasar secara presisi: `jumlah × isi`.
 */
export function calculateBaseQuantity(
  quantity: number,
  contentSize: number,
): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(contentSize)) return 0
  const baseTenths = toTenths(quantity) * Math.round(contentSize)
  return fromTenths(baseTenths)
}

/**
 * Menghitung subtotal rupiah bilangan bulat secara presisi: `round((tenths(jumlah) × harga) / 10)`.
 */
export function calculateLineSubtotal(
  quantity: number,
  unitPrice: number,
): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0
  return Math.round((toTenths(quantity) * Math.round(unitPrice)) / 10)
}

/**
 * Memformat angka jumlah/stok dalam format Indonesia (tanpa .0 di belakang, maksimal 1 desimal).
 */
export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return '0'
  const clean = fromTenths(toTenths(value))
  return quantityFormatter.format(clean)
}

/**
 * Memformat label standar barang di seluruh aplikasi:
 * - pcs/butir/kg: "Telur butir", "Beras kg", "Mie Instan pcs"
 * - dus: "Mie Instan dus isi 12 pcs"
 * - rak: "Telur rak isi 30 butir"
 * - karung: "Beras karung 25 kg"
 */
export function formatProductLabel(input: {
  productName: string
  type: ProductType
  contentSize: number
}): string {
  const name = input.productName.trim()
  switch (input.type) {
    case 'pcs':
    case 'butir':
    case 'kg':
      return `${name} ${input.type}`
    case 'dus':
      return `${name} dus isi ${input.contentSize} pcs`
    case 'rak':
      return `${name} rak isi ${input.contentSize} butir`
    case 'karung':
      return `${name} karung ${input.contentSize} kg`
  }
}

/**
 * Petunjuk konversi singkat untuk form, misalnya:
 * - "1 dus = 12 pcs"
 * - "1 rak = 30 butir"
 * - "1 karung = 50 kg"
 * - "Satuan dasar: kg (boleh 1 angka di belakang koma, mis. 0,5 kg)"
 */
export function formatConversionHint(
  type: ProductType,
  contentSize: number,
): string {
  const baseUnit = getBaseUnitForType(type)
  switch (type) {
    case 'dus':
      return `1 dus = ${contentSize} pcs`
    case 'rak':
      return `1 rak = ${contentSize} butir`
    case 'karung':
      return `1 karung = ${contentSize} kg`
    case 'kg':
      return 'Satuan dasar: kg (boleh 1 angka desimal, mis. 0,5 kg)'
    default:
      return `Satuan dasar: ${baseUnit} (bilangan bulat)`
  }
}

/**
 * Pratinjau hasil konversi langsung untuk form & keranjang kasir:
 * - dus: "3 dus × 12 = 36 pcs"
 * - rak: "2 rak × 30 = 60 butir"
 * - karung: "2 karung 25 kg = 50 kg"
 * - pcs/butir/kg: "5 pcs" atau "1,5 kg"
 */
export function formatConversionPreview(
  quantity: number,
  type: ProductType,
  contentSize: number,
): string {
  const baseUnit = getBaseUnitForType(type)
  const qtyText = formatQuantity(quantity)
  const baseQty = calculateBaseQuantity(quantity, contentSize)
  const baseText = formatQuantity(baseQty)

  if (type === 'dus' || type === 'rak') {
    return `${qtyText} ${type} × ${contentSize} = ${baseText} ${baseUnit}`
  }
  if (type === 'karung') {
    return `${qtyText} karung ${contentSize} kg = ${baseText} kg`
  }
  return `${qtyText} ${baseUnit}`
}

/**
 * Format jumlah dengan jenisnya untuk riwayat barang masuk / transaksi.
 */
export function formatQuantityWithType(
  quantity: number,
  type: ProductType,
  contentSize: number,
): string {
  const qtyText = formatQuantity(quantity)
  if (type === 'karung') {
    return `${qtyText} karung (${contentSize} kg)`
  }
  if (type === 'dus') {
    return `${qtyText} dus (isi ${contentSize})`
  }
  if (type === 'rak') {
    return `${qtyText} rak (isi ${contentSize})`
  }
  return `${qtyText} ${type}`
}

export function getAllowedTypesForBaseUnit(baseUnit: BaseUnit): ProductType[] {
  switch (baseUnit) {
    case 'pcs':
      return ['pcs', 'dus']
    case 'butir':
      return ['butir', 'rak']
    case 'kg':
      return ['kg', 'karung']
  }
}
