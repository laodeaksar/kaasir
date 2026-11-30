import * as v from 'valibot'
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
})

export type UpdateSettingsInput = v.InferOutput<typeof updateSettingsSchema>
