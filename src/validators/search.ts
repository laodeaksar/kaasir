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
