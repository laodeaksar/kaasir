import * as v from 'valibot'
import { evaluatePasswordStrength } from '@/lib/password-strength'
import {
  aksiSearchSchema,
  createListSearchSchema,
  itemIdSearchSchema,
  kembaliSearchSchema,
} from './search'

export const USER_STATUS_FILTERS = ['aktif', 'nonaktif', 'semua'] as const
export type UserStatusFilter = (typeof USER_STATUS_FILTERS)[number]

const userStatusSearchSchema = v.optional(
  v.fallback(v.picklist(USER_STATUS_FILTERS), 'semua'),
  'semua',
)

export const usersListSearchSchema = createListSearchSchema({
  status: userStatusSearchSchema,
})

export type UsersListSearch = v.InferOutput<typeof usersListSearchSchema>

export const usersRouteSearchSchema = createListSearchSchema({
  status: userStatusSearchSchema,
  aksi: aksiSearchSchema,
  id: itemIdSearchSchema,
  kembali: kembaliSearchSchema,
})

export type UsersRouteSearch = v.InferOutput<typeof usersRouteSearchSchema>

const usernameFieldSchema = v.pipe(
  v.string('Username wajib diisi'),
  v.trim(),
  v.minLength(3, 'Username minimal 3 karakter'),
  v.maxLength(30, 'Username maksimal 30 karakter'),
  v.regex(
    /^[a-zA-Z0-9_.-]+$/,
    'Username hanya boleh huruf, angka, titik, strip, atau garis bawah',
  ),
)

const optionalNameFieldSchema = v.pipe(
  v.string(),
  v.trim(),
  v.maxLength(80, 'Nama tampilan maksimal 80 karakter'),
)

export const createCashierSchema = v.pipe(
  v.object({
    username: usernameFieldSchema,
    name: optionalNameFieldSchema,
    password: v.pipe(
      v.string('Password wajib diisi'),
      v.minLength(1, 'Password wajib diisi'),
    ),
  }),
  v.forward(
    v.check(
      (input) =>
        evaluatePasswordStrength(input.password, input.username).isAcceptable,
      'Password terlalu lemah. Minimal 8 karakter dan tidak boleh mengandung username.',
    ),
    ['password'],
  ),
)

export type CreateCashierInput = v.InferOutput<typeof createCashierSchema>

export const updateCashierSchema = v.pipe(
  v.object({
    username: usernameFieldSchema,
    name: optionalNameFieldSchema,
    password: v.string(),
  }),
  v.forward(
    v.check(
      (input) =>
        input.password.length === 0 ||
        evaluatePasswordStrength(input.password, input.username).isAcceptable,
      'Password baru terlalu lemah. Minimal 8 karakter dan tidak boleh mengandung username.',
    ),
    ['password'],
  ),
)

export type UpdateCashierInput = v.InferOutput<typeof updateCashierSchema>

export const toggleCashierStatusSchema = v.object({
  isActive: v.boolean('Status akun tidak valid'),
})

export type ToggleCashierStatusInput = v.InferOutput<
  typeof toggleCashierStatusSchema
>
