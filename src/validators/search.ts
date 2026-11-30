import * as v from 'valibot'

export const DEFAULT_PAGE_SIZE = 20

const pageSchema = v.optional(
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

const queryStringSchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => (typeof val === 'string' ? val.trim() : '')),
      v.string(),
    ),
    '',
  ),
  '',
)

export const baseListSearchSchema = v.object({
  q: queryStringSchema,
  halaman: pageSchema,
})

export type BaseListSearch = v.InferOutput<typeof baseListSearchSchema>

export const ALLOWED_RETURN_PATHS = [
  '/',
  '/kasir',
  '/barang-masuk',
  '/barang',
  '/utang',
  '/laporan',
  '/akun-kasir',
  '/pengaturan',
] as const

export type ReturnPath = (typeof ALLOWED_RETURN_PATHS)[number]

export const RETURN_PATH_LABELS: Record<ReturnPath, string> = {
  '/': 'Beranda',
  '/kasir': 'Kasir',
  '/barang-masuk': 'Barang Masuk',
  '/barang': 'Data Barang',
  '/utang': 'Utang',
  '/laporan': 'Laporan',
  '/akun-kasir': 'Akun Kasir',
  '/pengaturan': 'Pengaturan',
}

export const kembaliSearchSchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => {
        if (typeof val !== 'string') return ''
        const trimmed = val.trim()
        return (ALLOWED_RETURN_PATHS as ReadonlyArray<string>).includes(trimmed)
          ? (trimmed as ReturnPath)
          : ''
      }),
      v.union([v.literal(''), v.picklist(ALLOWED_RETURN_PATHS)]),
    ),
    '',
  ),
  '',
)

export const MODAL_ACTIONS = ['', 'tambah', 'edit'] as const
export type ModalAction = (typeof MODAL_ACTIONS)[number]

export const aksiSearchSchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => {
        if (typeof val !== 'string') return ''
        const trimmed = val.trim()
        return trimmed === 'tambah' || trimmed === 'edit' ? trimmed : ''
      }),
      v.picklist(MODAL_ACTIONS),
    ),
    '',
  ),
  '',
)

export const itemIdSearchSchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => (typeof val === 'string' ? val.trim() : '')),
      v.string(),
    ),
    '',
  ),
  '',
)

export function createListSearchSchema<
  TExtra extends v.ObjectEntries,
>(extraEntries: TExtra) {
  return v.object({
    q: queryStringSchema,
    halaman: pageSchema,
    ...extraEntries,
  })
}

export function parseSearchWithSchema<
  TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>,
>(schema: TSchema, search: Record<string, unknown>): v.InferOutput<TSchema> {
  return v.parse(schema, search)
}
