import * as v from 'valibot'
import { hasAtMostOneDecimal } from '@/lib/products'
import { aksiSearchSchema, kembaliSearchSchema } from './search'

export const PAYMENT_STATUSES = ['lunas', 'cicil', 'utang'] as const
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
      'Pilih cara bayar Lunas, Bayar Sebagian, atau Utang',
    ),
    customerId: v.pipe(v.string(), v.trim()),
    paidAmount: v.optional(
      v.nullable(
        v.pipe(
          v.number('Jumlah dibayar harus berupa angka rupiah'),
          v.integer('Jumlah dibayar harus bilangan bulat rupiah'),
          v.minValue(0, 'Jumlah dibayar tidak boleh negatif'),
        ),
      ),
      null,
    ),
  }),
  v.forward(
    v.check(
      (input) =>
        input.paymentStatus === 'lunas' || input.customerId.length > 0,
      'Nama pembeli wajib dipilih untuk transaksi utang atau bayar sebagian',
    ),
    ['customerId'],
  ),
  v.forward(
    v.check(
      (input) =>
        input.paymentStatus !== 'cicil' ||
        (typeof input.paidAmount === 'number' &&
          Number.isInteger(input.paidAmount) &&
          input.paidAmount > 0),
      'Jumlah dibayar sekarang wajib diisi lebih dari Rp 0',
    ),
    ['paidAmount'],
  ),
)

export type CreateSaleInput = v.InferInput<typeof createSaleSchema>
export type CreateSaleOutput = v.InferOutput<typeof createSaleSchema>
