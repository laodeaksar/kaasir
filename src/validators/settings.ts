import * as v from 'valibot'
import { isValidThresholdForBaseUnit } from '@/lib/stock-alerts'
import { kembaliSearchSchema } from './search'

export const settingsRouteSearchSchema = v.object({
  kembali: kembaliSearchSchema,
})
export type SettingsRouteSearch = v.InferOutput<
  typeof settingsRouteSearchSchema
>

export const updateSettingsSchema = v.object({
  appName: v.pipe(
    v.string('Nama aplikasi wajib diisi'),
    v.trim(),
    v.minLength(1, 'Nama aplikasi wajib diisi'),
    v.maxLength(60, 'Nama aplikasi maksimal 60 karakter'),
  ),
  maxCashiers: v.pipe(
    v.nullable(v.number('Batas jumlah kasir harus berupa angka')),
    v.check(
      (val) => val !== null && Number.isInteger(val) && val >= 1,
      'Batas jumlah kasir minimal 1 dan harus bilangan bulat',
    ),
    v.transform((val) => val as number),
  ),
  lowStockThresholdPcs: v.pipe(
    v.nullable(v.number('Batas stok pcs harus berupa angka')),
    v.check(
      (val) => val !== null && isValidThresholdForBaseUnit('pcs', val),
      'Batas stok pcs wajib bilangan bulat 0 atau lebih',
    ),
    v.transform((val) => val as number),
  ),
  lowStockThresholdButir: v.pipe(
    v.nullable(v.number('Batas stok butir harus berupa angka')),
    v.check(
      (val) => val !== null && isValidThresholdForBaseUnit('butir', val),
      'Batas stok butir wajib bilangan bulat 0 atau lebih',
    ),
    v.transform((val) => val as number),
  ),
  lowStockThresholdKg: v.pipe(
    v.nullable(v.number('Batas stok kg harus berupa angka')),
    v.check(
      (val) => val !== null && isValidThresholdForBaseUnit('kg', val),
      'Batas stok kg wajib 0 atau lebih (maksimal 1 angka di belakang koma)',
    ),
    v.transform((val) => val as number),
  ),
})

export type UpdateSettingsInput = v.InferOutput<typeof updateSettingsSchema>
