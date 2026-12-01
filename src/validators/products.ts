import * as v from 'valibot'
import {
  KARUNG_SIZES,
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS,
  getBaseUnitForType,
  isCustomContentType,
  isKarungType,
  isValidContentSizeForType,
  isValidKarungSize,
  isValidQuantityForType,
} from '@/lib/products'
import type { KarungSize, ProductType } from '@/lib/products'
import {
  STOCK_FILTER_VALUES,
  isValidThresholdForBaseUnit,
} from '@/lib/stock-alerts'
import type { StockFilterValue } from '@/lib/stock-alerts'
import {
  aksiSearchSchema,
  createListSearchSchema,
  itemIdSearchSchema,
  kembaliSearchSchema,
} from './search'

export { PRODUCT_TYPES, KARUNG_SIZES }
export type { ProductType, KarungSize, StockFilterValue }

export const PRODUCT_TYPE_OPTIONS: ReadonlyArray<{
  value: ProductType
  label: string
}> = PRODUCT_TYPES.map((type) => ({
  value: type,
  label: PRODUCT_TYPE_LABELS[type],
}))

export const PRODUCT_STATUS_FILTER_VALUES = [
  'semua',
  'aktif',
  'nonaktif',
] as const
export type ProductStatusFilter = (typeof PRODUCT_STATUS_FILTER_VALUES)[number]

export const productStatusFilterSchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => {
        if (typeof val !== 'string') return 'semua'
        const trimmed = val.trim().toLowerCase()
        if (trimmed === 'aktif' || trimmed === 'nonaktif') return trimmed
        return 'semua'
      }),
      v.picklist(PRODUCT_STATUS_FILTER_VALUES),
    ),
    'semua',
  ),
  'semua',
)

export const productStockFilterSchema = v.optional(
  v.fallback(
    v.pipe(
      v.unknown(),
      v.transform((val) => {
        if (typeof val !== 'string') return 'semua'
        const trimmed = val.trim().toLowerCase()
        return trimmed === 'menipis' ? 'menipis' : 'semua'
      }),
      v.picklist(STOCK_FILTER_VALUES),
    ),
    'semua',
  ),
  'semua',
)

export const productsListSearchSchema = createListSearchSchema({
  status: productStatusFilterSchema,
  stok: productStockFilterSchema,
})
export type ProductsListSearch = v.InferOutput<typeof productsListSearchSchema>

export const productsRouteSearchSchema = createListSearchSchema({
  status: productStatusFilterSchema,
  stok: productStockFilterSchema,
  aksi: aksiSearchSchema,
  id: itemIdSearchSchema,
  kembali: kembaliSearchSchema,
})
export type ProductsRouteSearch = v.InferOutput<
  typeof productsRouteSearchSchema
>

export const productNameFormSchema = v.object({
  name: v.pipe(
    v.string('Nama barang wajib diisi'),
    v.trim(),
    v.minLength(2, 'Nama barang minimal 2 karakter'),
    v.maxLength(120, 'Nama barang maksimal 120 karakter'),
  ),
})

export type ProductNameFormInput = v.InferInput<typeof productNameFormSchema>
export type ProductNameFormOutput = v.InferOutput<typeof productNameFormSchema>

export const karungCreateRowSchema = v.object({
  size: v.pipe(
    v.number('Ukuran karung tidak valid'),
    v.check(
      (val) => isValidKarungSize(val),
      'Ukuran karung hanya boleh 50, 25, 10, atau 5 kg',
    ),
    v.transform((val) => val as KarungSize),
  ),
  sellPrice: v.nullable(v.number('Harga jual harus berupa angka')),
  initialStock: v.nullable(v.number('Jumlah karung harus berupa angka')),
})

export type KarungCreateRowInput = v.InferInput<typeof karungCreateRowSchema>
export type KarungCreateRowOutput = v.InferOutput<typeof karungCreateRowSchema>

export const createProductSchema = v.pipe(
  v.object({
    productNameId: v.pipe(v.string(), v.trim()),
    newProductName: v.pipe(v.string(), v.trim()),
    type: v.pipe(
      v.string('Jenis barang wajib dipilih'),
      v.check(
        (val) => (PRODUCT_TYPES as ReadonlyArray<string>).includes(val),
        'Jenis barang tidak valid. Pilih pcs, butir, kg, dus, rak, atau karung.',
      ),
      v.transform((val) => val as ProductType),
    ),
    contentSize: v.nullable(v.number('Isi harus berupa angka')),
    sellPrice: v.nullable(v.number('Harga jual harus berupa angka')),
    initialStock: v.nullable(v.number('Stok awal harus berupa angka')),
    lowStockThreshold: v.optional(
      v.nullable(v.number('Batas stok hampir habis harus berupa angka')),
      null,
    ),
    karungRows: v.array(karungCreateRowSchema),
  }),
  v.rawCheck(({ dataset, addIssue }) => {
    if (!dataset.typed) return
    const data = dataset.value

    if (data.lowStockThreshold !== null && data.lowStockThreshold !== undefined) {
      const baseUnit = getBaseUnitForType(data.type)
      if (!isValidThresholdForBaseUnit(baseUnit, data.lowStockThreshold)) {
        addIssue({
          message:
            baseUnit === 'kg'
              ? 'Batas stok hampir habis untuk kg harus 0 atau lebih (maksimal 1 angka di belakang koma)'
              : `Batas stok hampir habis untuk ${baseUnit} harus bilangan bulat 0 atau lebih`,
          path: [
            {
              type: 'object',
              origin: 'value',
              input: data,
              key: 'lowStockThreshold',
              value: data.lowStockThreshold,
            },
          ],
        })
      }
    }

    if (!data.productNameId) {
      if (data.newProductName.length < 2) {
        addIssue({
          message: 'Pilih nama barang atau ketik nama baru minimal 2 karakter',
          path: [
            {
              type: 'object',
              origin: 'value',
              input: data,
              key: 'newProductName',
              value: data.newProductName,
            },
          ],
        })
      } else if (data.newProductName.length > 120) {
        addIssue({
          message: 'Nama barang maksimal 120 karakter',
          path: [
            {
              type: 'object',
              origin: 'value',
              input: data,
              key: 'newProductName',
              value: data.newProductName,
            },
          ],
        })
      }
    }

    if (isKarungType(data.type)) {
      const seenSizes = new Set<number>()
      let filledCount = 0

      for (const row of data.karungRows) {
        if (seenSizes.has(row.size)) {
          addIssue({
            message: `Ukuran karung ${row.size} kg tidak boleh ganda`,
            path: [
              {
                type: 'object',
                origin: 'value',
                input: data,
                key: 'karungRows',
                value: data.karungRows,
              },
            ],
          })
          return
        }
        seenSizes.add(row.size)

        const hasPrice = row.sellPrice !== null
        const hasStock = row.initialStock !== null && row.initialStock > 0

        if (hasStock && !hasPrice) {
          addIssue({
            message: `Isi harga jual untuk ukuran karung ${row.size} kg jika jumlah stok awal diisi`,
            path: [
              {
                type: 'object',
                origin: 'value',
                input: data,
                key: 'karungRows',
                value: data.karungRows,
              },
            ],
          })
          return
        }

        if (hasPrice) {
          if (!Number.isInteger(row.sellPrice) || (row.sellPrice ?? 0) <= 0) {
            addIssue({
              message: `Harga jual karung ${row.size} kg wajib bilangan bulat lebih dari Rp0`,
              path: [
                {
                  type: 'object',
                  origin: 'value',
                  input: data,
                  key: 'karungRows',
                  value: data.karungRows,
                },
              ],
            })
            return
          }
          filledCount += 1
        }

        if (row.initialStock !== null) {
          if (!Number.isInteger(row.initialStock) || row.initialStock < 0) {
            addIssue({
              message: `Jumlah karung ${row.size} kg harus bilangan bulat 0 atau lebih`,
              path: [
                {
                  type: 'object',
                  origin: 'value',
                  input: data,
                  key: 'karungRows',
                  value: data.karungRows,
                },
              ],
            })
            return
          }
        }
      }

      if (filledCount === 0) {
        addIssue({
          message:
            'Isi harga jual minimal pada satu ukuran karung (50, 25, 10, atau 5 kg)',
          path: [
            {
              type: 'object',
              origin: 'value',
              input: data,
              key: 'karungRows',
              value: data.karungRows,
            },
          ],
        })
      }
      return
    }

    // Non-karung validations
    if (isCustomContentType(data.type)) {
      if (
        data.contentSize === null ||
        !Number.isInteger(data.contentSize) ||
        data.contentSize <= 0
      ) {
        addIssue({
          message:
            data.type === 'dus'
              ? 'Isi per dus wajib bilangan bulat lebih dari 0 pcs'
              : 'Isi per rak wajib bilangan bulat lebih dari 0 butir',
          path: [
            {
              type: 'object',
              origin: 'value',
              input: data,
              key: 'contentSize',
              value: data.contentSize,
            },
          ],
        })
      }
    }

    if (
      data.sellPrice === null ||
      !Number.isInteger(data.sellPrice) ||
      data.sellPrice <= 0
    ) {
      addIssue({
        message: 'Harga jual wajib diisi dengan bilangan bulat lebih dari Rp0',
        path: [
          {
            type: 'object',
            origin: 'value',
            input: data,
            key: 'sellPrice',
            value: data.sellPrice,
          },
        ],
      })
    }

    if (
      data.initialStock !== null &&
      !isValidQuantityForType(data.type, data.initialStock, { allowZero: true })
    ) {
      addIssue({
        message:
          data.type === 'kg'
            ? 'Stok awal kg harus 0 atau lebih dengan maksimal 1 angka di belakang koma (mis. 0,5)'
            : `Stok awal ${data.type} harus berupa bilangan bulat 0 atau lebih`,
        path: [
          {
            type: 'object',
            origin: 'value',
            input: data,
            key: 'initialStock',
            value: data.initialStock,
          },
        ],
      })
    }
  }),
)

export type CreateProductInput = v.InferInput<typeof createProductSchema>
export type CreateProductOutput = v.InferOutput<typeof createProductSchema>

export const updateProductSchema = v.pipe(
  v.object({
    type: v.pipe(
      v.string('Jenis barang wajib dipilih'),
      v.check(
        (val) => (PRODUCT_TYPES as ReadonlyArray<string>).includes(val),
        'Jenis barang tidak valid',
      ),
      v.transform((val) => val as ProductType),
    ),
    contentSize: v.pipe(
      v.nullable(v.number('Isi harus berupa angka')),
      v.check(
        (val) => val !== null && Number.isInteger(val) && val > 0,
        'Isi harus berupa bilangan bulat lebih dari 0',
      ),
      v.transform((val) => val as number),
    ),
    sellPrice: v.pipe(
      v.nullable(v.number('Harga jual harus berupa angka')),
      v.check(
        (val) => val !== null && Number.isInteger(val) && val > 0,
        'Harga jual wajib diisi dengan bilangan bulat lebih dari Rp0',
      ),
      v.transform((val) => val as number),
    ),
    lowStockThreshold: v.optional(
      v.nullable(v.number('Batas stok hampir habis harus berupa angka')),
      null,
    ),
  }),
  v.rawCheck(({ dataset, addIssue }) => {
    if (!dataset.typed) return
    const data = dataset.value
    if (!isValidContentSizeForType(data.type, data.contentSize)) {
      addIssue({
        message:
          data.type === 'karung'
            ? 'Ukuran karung hanya boleh 50, 25, 10, atau 5 kg'
            : data.type === 'dus' || data.type === 'rak'
              ? `Isi per ${data.type} harus bilangan bulat lebih dari 0`
              : `Isi untuk jenis ${data.type} harus bernilai 1`,
        path: [
          {
            type: 'object',
            origin: 'value',
            input: data,
            key: 'contentSize',
            value: data.contentSize,
          },
        ],
      })
    }

    if (data.lowStockThreshold !== null && data.lowStockThreshold !== undefined) {
      const baseUnit = getBaseUnitForType(data.type)
      if (!isValidThresholdForBaseUnit(baseUnit, data.lowStockThreshold)) {
        addIssue({
          message:
            baseUnit === 'kg'
              ? 'Batas stok hampir habis untuk kg harus 0 atau lebih (maksimal 1 angka di belakang koma)'
              : `Batas stok hampir habis untuk ${baseUnit} harus bilangan bulat 0 atau lebih`,
          path: [
            {
              type: 'object',
              origin: 'value',
              input: data,
              key: 'lowStockThreshold',
              value: data.lowStockThreshold,
            },
          ],
        })
      }
    }
  }),
)

export type UpdateProductInput = v.InferInput<typeof updateProductSchema>
export type UpdateProductOutput = v.InferOutput<typeof updateProductSchema>

export const updateProductStatusSchema = v.object({
  isActive: v.boolean('Status aktif tidak valid'),
})

export type UpdateProductStatusInput = v.InferInput<
  typeof updateProductStatusSchema
>
