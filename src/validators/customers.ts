import * as v from 'valibot'

export const createCustomerSchema = v.object({
  name: v.pipe(
    v.string('Nama pembeli wajib diisi'),
    v.trim(),
    v.minLength(2, 'Nama pembeli minimal 2 karakter'),
    v.maxLength(100, 'Nama pembeli maksimal 100 karakter'),
  ),
  phone: v.pipe(
    v.string(),
    v.trim(),
    v.check(
      (val) => val === '' || /^[0-9+\-\s]{6,20}$/.test(val),
      'Nomor telepon harus 6–20 karakter (angka, spasi, + atau -)',
    ),
  ),
})

export type CreateCustomerInput = v.InferInput<typeof createCustomerSchema>
export type CreateCustomerOutput = v.InferOutput<typeof createCustomerSchema>
