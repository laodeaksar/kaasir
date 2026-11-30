import * as v from 'valibot'
import { hasAtMostOneDecimal } from '@/lib/products'
import {
  aksiSearchSchema,
  baseListSearchSchema,
  createListSearchSchema,
  kembaliSearchSchema,
} from './search'

export const stockEntriesListSearchSchema = baseListSearchSchema
export type StockEntriesListSearch = v.InferOutput<
  typeof stockEntriesListSearchSchema
>

export const stockEntriesRouteSearchSchema = createListSearchSchema({
  aksi: aksiSearchSchema,
  kembali: kembaliSearchSchema,
})
export type StockEntriesRouteSearch = v.InferOutput<
  typeof stockEntriesRouteSearchSchema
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

const entryDateField = v.pipe(
  v.string('Tanggal masuk wajib diisi'),
  v.trim(),
  v.check(isValidIsoDate, 'Format tanggal masuk tidak valid'),
)

export const createSingleStockEntrySchema = v.object({
  mode: v.literal('single'),
  productId: v.pipe(
    v.string('Barang wajib dipilih'),
    v.trim(),
    v.minLength(1, 'Barang wajib dipilih'),
  ),
  quantity: v.pipe(
    v.nullable(v.number('Jumlah barang masuk harus berupa angka')),
    v.check(
      (val) => val !== null && val > 0 && hasAtMostOneDecimal(val),
      'Jumlah barang masuk harus lebih dari 0 (maksimal 1 angka desimal untuk kg)',
    ),
    v.transform((val) => val as number),
  ),
  entryDate: entryDateField,
})

export const karungStockEntryRowSchema = v.object({
  productId: v.pipe(
    v.string('Ukuran karung tidak valid'),
    v.trim(),
    v.minLength(1, 'Ukuran karung tidak valid'),
  ),
  quantity: v.nullable(v.number('Jumlah karung harus berupa angka')),
})

export const createKarungStockEntrySchema = v.pipe(
  v.object({
    mode: v.literal('karung'),
    productNameId: v.pipe(
      v.string('Nama barang wajib dipilih'),
      v.trim(),
      v.minLength(1, 'Nama barang wajib dipilih'),
    ),
    entryDate: entryDateField,
    rows: v.array(karungStockEntryRowSchema),
  }),
  v.rawCheck(({ dataset, addIssue }) => {
    if (!dataset.typed) return
    const data = dataset.value
    let filledCount = 0

    for (const row of data.rows) {
      if (row.quantity === null) continue
      if (!Number.isInteger(row.quantity) || row.quantity < 0) {
        addIssue({
          message: 'Jumlah karung harus berupa bilangan bulat 0 atau lebih',
          path: [
            {
              type: 'object',
              origin: 'value',
              input: data,
              key: 'rows',
              value: data.rows,
            },
          ],
        })
        return
      }
      if (row.quantity > 0) {
        filledCount += 1
      }
    }

    if (filledCount === 0) {
      addIssue({
        message: 'Isi jumlah karung lebih dari 0 minimal pada satu ukuran',
        path: [
          {
            type: 'object',
            origin: 'value',
            input: data,
            key: 'rows',
            value: data.rows,
          },
        ],
      })
    }
  }),
)

export const createStockEntrySchema = v.variant('mode', [
  createSingleStockEntrySchema,
  createKarungStockEntrySchema,
])

export type CreateSingleStockEntryInput = v.InferInput<
  typeof createSingleStockEntrySchema
>
export type CreateKarungStockEntryInput = v.InferInput<
  typeof createKarungStockEntrySchema
>
export type CreateStockEntryInput = v.InferInput<typeof createStockEntrySchema>
export type CreateStockEntryOutput = v.InferOutput<
  typeof createStockEntrySchema
>
