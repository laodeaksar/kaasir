import * as v from 'valibot'

/**
 * Skema validasi login (PRD bagian 5):
 * Form login TIDAK memeriksa kekuatan password, hanya memeriksa bahwa
 * username dan password diisi.
 */
export const loginSchema = v.object({
  username: v.pipe(
    v.string('Username wajib diisi'),
    v.trim(),
    v.minLength(1, 'Username wajib diisi'),
  ),
  password: v.pipe(
    v.string('Password wajib diisi'),
    v.minLength(1, 'Password wajib diisi'),
  ),
})

export type LoginInput = v.InferOutput<typeof loginSchema>
