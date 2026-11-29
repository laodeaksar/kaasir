import * as v from 'valibot'
import { baseListSearchSchema } from './search'

export const stockEntriesListSearchSchema = baseListSearchSchema
export type StockEntriesListSearch = v.InferOutput<
  typeof stockEntriesListSearchSchema
>

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const [yearStr, monthStr, dayStr] = value.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const day = Number(dayStr)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export const createStockEntrySchema = v.object({
  productId: v.pipe(
    v.string('Barang wajib dipilih'),
    v.trim(),
    v.minLength(1, 'Barang wajib dipilih'),
  ),
  quantity: v.pipe(
    v.nullable(v.number('Jumlah barang masuk harus berupa angka')),
    v.check(
      (val) => val !== null && Number.isInteger(val) && val > 0,
      'Jumlah barang masuk harus bilangan bulat lebih dari 0',
    ),
    v.transform((val) => val as number),
  ),
  entryDate: v.pipe(
    v.string('Tanggal masuk wajib diisi'),
    v.trim(),
    v.check(isValidIsoDate, 'Format tanggal masuk tidak valid'),
  ),
})

export type CreateStockEntryInput = v.InferInput<typeof createStockEntrySchema>
export type CreateStockEntryOutput = v.InferOutput<
  typeof createStockEntrySchema
>
