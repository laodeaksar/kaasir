import * as v from 'valibot'
import { hasAtMostOneDecimal } from '@/lib/products'
import { aksiSearchSchema, kembaliSearchSchema } from './search'

export const PAYMENT_STATUSES = ['lunas', 'utang'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

const pageOnlySchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => {
        const num = typeof val === 'number' ? val : Number(val)
        return Number.isInteger(num) && num >= 1 ? num : 1
      }),
      v.number(),
    ),
    1,
  ),
  1,
)

export const salesListSearchSchema = v.object({
  halaman: pageOnlySchema,
})

export const salesRouteSearchSchema = v.object({
  halaman: pageOnlySchema,
  aksi: aksiSearchSchema,
  kembali: kembaliSearchSchema,
})
export type SalesRouteSearch = v.InferOutput<typeof salesRouteSearchSchema>

export type SalesListSearch = v.InferOutput<typeof salesListSearchSchema>

export const saleCartItemSchema = v.object({
  productId: v.pipe(
    v.string('Barang wajib dipilih'),
    v.trim(),
    v.minLength(1, 'Barang wajib dipilih'),
  ),
  quantity: v.pipe(
    v.number('Jumlah barang harus berupa angka'),
    v.check(
      (val) => Number.isFinite(val) && val > 0 && hasAtMostOneDecimal(val),
      'Jumlah barang harus lebih dari 0 (maksimal 1 angka desimal untuk kg)',
    ),
  ),
})

export const createSaleSchema = v.pipe(
  v.object({
    items: v.pipe(
      v.array(saleCartItemSchema, 'Daftar barang tidak valid'),
      v.minLength(1, 'Tambahkan minimal 1 barang ke keranjang'),
    ),
    paymentStatus: v.picklist(
      PAYMENT_STATUSES,
      'Pilih cara bayar Lunas atau Utang',
    ),
    customerId: v.pipe(v.string(), v.trim()),
  }),
  v.forward(
    v.check(
      (input) =>
        input.paymentStatus !== 'utang' || input.customerId.length > 0,
      'Nama pembeli wajib dipilih untuk transaksi utang',
    ),
    ['customerId'],
  ),
)

export type CreateSaleInput = v.InferInput<typeof createSaleSchema>
export type CreateSaleOutput = v.InferOutput<typeof createSaleSchema>
