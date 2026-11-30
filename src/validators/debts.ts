import * as v from 'valibot'
import { formatRupiah } from '@/lib/format'
import { createListSearchSchema, kembaliSearchSchema } from './search'

export const DEBT_STATUS_FILTERS = ['belum_lunas', 'semua'] as const
export type DebtStatusFilter = (typeof DEBT_STATUS_FILTERS)[number]

export const debtsListSearchSchema = createListSearchSchema({
  status: v.optional(
    v.fallback(v.picklist(DEBT_STATUS_FILTERS), 'belum_lunas'),
    'belum_lunas',
  ),
  pembeli: v.optional(
    v.fallback(
      v.pipe(
        v.unknown(),
        v.transform((val) => (typeof val === 'string' ? val.trim() : '')),
        v.string(),
      ),
      '',
    ),
    '',
  ),
  kembali: kembaliSearchSchema,
})

export type DebtsListSearch = v.InferOutput<typeof debtsListSearchSchema>

const positiveRupiahSchema = v.pipe(
  v.nullable(v.number('Jumlah pembayaran harus berupa angka')),
  v.check(
    (val) => val !== null && Number.isInteger(val) && val > 0,
    'Jumlah pembayaran harus bilangan bulat lebih dari Rp0',
  ),
  v.transform((val) => val as number),
)

export const createDebtPaymentSchema = v.object({
  amount: positiveRupiahSchema,
})

export function createDebtPaymentFormSchema(maxRemainingDebt: number) {
  return v.object({
    amount: v.pipe(
      positiveRupiahSchema,
      v.check(
        (val) => val <= maxRemainingDebt,
        `Jumlah pembayaran tidak boleh melebihi sisa utang (${formatRupiah(maxRemainingDebt)})`,
      ),
    ),
  })
}

export type CreateDebtPaymentInput = {
  amount: number | null
}

export type CreateDebtPaymentOutput = v.InferOutput<
  typeof createDebtPaymentSchema
>
