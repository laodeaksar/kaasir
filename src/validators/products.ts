import * as v from 'valibot'
import { baseListSearchSchema } from './search'

export const PRODUCT_UNITS = ['kg', 'butir', 'rak', 'pcs', 'karung'] as const
export type ProductUnit = (typeof PRODUCT_UNITS)[number]

export const PRODUCT_UNIT_OPTIONS: ReadonlyArray<{
  value: ProductUnit
  label: string
}> = [
  { value: 'kg', label: 'kg (eceran)' },
  { value: 'butir', label: 'butir (telur eceran)' },
  { value: 'rak', label: 'rak (telur)' },
  { value: 'pcs', label: 'pcs' },
  { value: 'karung', label: 'karung (beras 50 / 25 / 10 / 5 kg)' },
]

export const productsListSearchSchema = baseListSearchSchema
export type ProductsListSearch = v.InferOutput<typeof productsListSearchSchema>

export const productFormSchema = v.object({
  name: v.pipe(
    v.string('Nama barang wajib diisi'),
    v.trim(),
    v.minLength(2, 'Nama barang minimal 2 karakter'),
    v.maxLength(120, 'Nama barang maksimal 120 karakter'),
  ),
  unit: v.pipe(
    v.string('Satuan wajib dipilih'),
    v.check(
      (val) => (PRODUCT_UNITS as ReadonlyArray<string>).includes(val),
      'Satuan tidak valid. Pilih kg, butir, rak, pcs, atau karung.',
    ),
    v.transform((val) => val as ProductUnit),
  ),
  sellPrice: v.pipe(
    v.nullable(v.number('Harga jual harus berupa angka')),
    v.check(
      (val) => val !== null && Number.isInteger(val) && val > 0,
      'Harga jual wajib diisi dengan bilangan bulat lebih dari Rp0',
    ),
    v.transform((val) => val as number),
  ),
})

export type ProductFormInput = v.InferInput<typeof productFormSchema>
export type ProductFormOutput = v.InferOutput<typeof productFormSchema>
