import * as v from 'valibot'
import {
  getCurrentMonthWita,
  getTodayWita,
  isValidDateKey,
  isValidMonthKey,
} from '@/lib/wita'
import { createListSearchSchema } from './search'

export const REPORT_TYPES = ['harian', 'bulanan'] as const
export type ReportType = (typeof REPORT_TYPES)[number]

export const REPORT_DETAIL_TABS = [
  'terlaris',
  'barang_masuk',
  'stok',
] as const
export type ReportDetailTab = (typeof REPORT_DETAIL_TABS)[number]

const dateKeySchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => {
        if (typeof val === 'string') {
          const trimmed = val.trim()
          if (isValidDateKey(trimmed)) {
            return trimmed
          }
        }
        return getTodayWita()
      }),
      v.string(),
    ),
    () => getTodayWita(),
  ),
  () => getTodayWita(),
)

const monthKeySchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => {
        if (typeof val === 'string') {
          const trimmed = val.trim()
          if (isValidMonthKey(trimmed)) {
            return trimmed
          }
        }
        return getCurrentMonthWita()
      }),
      v.string(),
    ),
    () => getCurrentMonthWita(),
  ),
  () => getCurrentMonthWita(),
)

export const reportPeriodSchema = v.object({
  jenis: v.optional(
    v.fallback(v.picklist(REPORT_TYPES), 'harian'),
    'harian',
  ),
  tanggal: dateKeySchema,
  bulan: monthKeySchema,
})

export type ReportPeriodQuery = v.InferOutput<typeof reportPeriodSchema>

export const reportsSearchSchema = createListSearchSchema({
  jenis: v.optional(
    v.fallback(v.picklist(REPORT_TYPES), 'harian'),
    'harian',
  ),
  tanggal: dateKeySchema,
  bulan: monthKeySchema,
  rincian: v.optional(
    v.fallback(v.picklist(REPORT_DETAIL_TABS), 'terlaris'),
    'terlaris',
  ),
})

export type ReportsSearch = v.InferOutput<typeof reportsSearchSchema>
