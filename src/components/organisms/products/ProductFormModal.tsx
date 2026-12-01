import { useMemo, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { Info, Lock } from 'lucide-react'
import { EntityFormShell } from '@/components/molecules/EntityFormShell'
import {
  CreatableSelectField,
  KarungMultiInputField,
  NumberField,
  RupiahField,
  SelectField,
} from '@/components/molecules/FormFields'
import type {
  CreatableSelectOption,
  KarungCreateRowValue,
  SelectOption,
} from '@/components/molecules/FormFields'
import { Modal } from '@/components/organisms/Modal'
import { getErrorMessage, isApiError } from '@/lib/api-client'
import type { FieldErrors } from '@/lib/api-client'
import {
  KARUNG_SIZES,
  calculateBaseQuantity,
  formatConversionHint,
  formatConversionPreview,
  formatQuantity,
  getAllowedTypesForBaseUnit,
  getBaseUnitForType,
  isCustomContentType,
  isDecimalAllowedForType,
  isKarungType,
} from '@/lib/products'
import type { ProductType } from '@/lib/products'
import { DEFAULT_LOW_STOCK_THRESHOLDS } from '@/lib/stock-alerts'
import {
  useCreateProductMutation,
  useProductNamesQuery,
  useUpdateProductMutation,
} from '@/queries/products'
import type { ProductItem, ProductNameItem } from '@/queries/products'
import { useStockAlertsSummaryQuery } from '@/queries/stock-alerts'
import {
  PRODUCT_TYPE_OPTIONS,
  createProductSchema,
  updateProductSchema,
} from '@/validators/products'
import type {
  CreateProductInput,
  UpdateProductInput,
} from '@/validators/products'

const EMPTY_PRODUCT_NAMES: ReadonlyArray<ProductNameItem> = []

const KARUNG_SIZE_SELECT_OPTIONS: ReadonlyArray<SelectOption> =
  KARUNG_SIZES.map((size) => ({
    value: String(size),
    label: `${size} kg (1 karung = ${size} kg)`,
  }))

function createEmptyKarungRows(): Array<KarungCreateRowValue> {
  return KARUNG_SIZES.map((size) => ({
    size,
    sellPrice: null,
    initialStock: null,
  }))
}

export interface ProductFormCreatedResult {
  productNameId: string
  productName: string
  firstProductId?: string
  createdCount: number
  isKarung: boolean
}

export interface ProductFormModalProps {
  open: boolean
  onClose: () => void
  editingProduct: ProductItem | null
  onSuccess: (message: string, result?: ProductFormCreatedResult) => void
}

interface CreateProductFormContentProps {
  onClose: () => void
  onSuccess: (message: string, result?: ProductFormCreatedResult) => void
}

function CreateProductFormContent({
  onClose,
  onSuccess,
}: CreateProductFormContentProps) {
  const productNamesQuery = useProductNamesQuery()
  const stockAlertsQuery = useStockAlertsSummaryQuery()
  const createMutation = useCreateProductMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({})

  const productNames = productNamesQuery.data ?? EMPTY_PRODUCT_NAMES
  const globalThresholds =
    stockAlertsQuery.data?.globalThresholds ?? DEFAULT_LOW_STOCK_THRESHOLDS

  const productNameOptions: ReadonlyArray<CreatableSelectOption> = useMemo(
    () =>
      productNames.map((pn) => ({
        value: pn.id,
        label: pn.name,
        meta: `Satuan dasar: ${pn.baseUnit} · Stok: ${formatQuantity(pn.stock)} ${pn.baseUnit}`,
      })),
    [productNames],
  )

  const clearFieldError = (fieldName: string) => {
    if (serverFieldErrors[fieldName]) {
      setServerFieldErrors((prev) => {
        const next = { ...prev }
        delete next[fieldName]
        return next
      })
    }
  }

  const defaultCreateValues: CreateProductInput = {
    productNameId: '',
    newProductName: '',
    type: '',
    contentSize: null,
    sellPrice: null,
    initialStock: null,
    lowStockThreshold: null,
    karungRows: createEmptyKarungRows(),
  }

  const form = useForm({
    defaultValues: defaultCreateValues,
    validators: {
      onSubmit: createProductSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      setServerFieldErrors({})

      try {
        const res = await createMutation.mutateAsync({
          productNameId: value.productNameId,
          newProductName: value.newProductName.trim(),
          type: value.type,
          contentSize: value.contentSize,
          sellPrice: value.sellPrice,
          initialStock: value.initialStock,
          lowStockThreshold: value.lowStockThreshold ?? null,
          karungRows: value.karungRows,
        })

        const created = res.data
        const stockNote =
          created.totalBaseQuantityAdded > 0
            ? ` Stok awal +${formatQuantity(created.totalBaseQuantityAdded)} ${created.baseUnit} tercatat sebagai barang masuk hari ini.`
            : ''

        const msg =
          created.createdCount > 1
            ? `${created.createdCount} ukuran karung "${created.productName}" berhasil ditambahkan.${stockNote}`
            : `Barang "${created.products[0]?.label ?? created.productName}" berhasil ditambahkan.${stockNote}`

        onSuccess(msg, {
          productNameId: created.productNameId,
          productName: created.productName,
          firstProductId: created.products[0]?.id,
          createdCount: created.createdCount,
          isKarung: isKarungType(value.type as ProductType),
        })
        onClose()
      } catch (error) {
        if (isApiError(error)) {
          setServerFieldErrors(error.fieldErrors)
          setFormError(error.message)
          return
        }
        setFormError(getErrorMessage(error))
      }
    },
  })

  return (
    <EntityFormShell
      mode="create"
      onSubmit={() => form.handleSubmit()}
      onCancel={onClose}
      isSubmitting={createMutation.isPending}
      submitLabel="Simpan Barang"
      formError={formError}
    >
      <form.Subscribe
        selector={(state) => ({
          productNameId: state.values.productNameId,
          newProductName: state.values.newProductName,
          type: state.values.type,
          contentSize: state.values.contentSize,
          initialStock: state.values.initialStock,
          karungRows: state.values.karungRows,
        })}
      >
        {({
          productNameId,
          newProductName,
          type,
          contentSize,
          initialStock,
          karungRows,
        }) => {
          const selectedName =
            productNames.find((pn) => pn.id === productNameId) ?? null
          const allowedTypes = selectedName
            ? getAllowedTypesForBaseUnit(selectedName.baseUnit)
            : null

          const typeOptions: ReadonlyArray<SelectOption> =
            PRODUCT_TYPE_OPTIONS.map((opt) => ({
              value: opt.value,
              label:
                allowedTypes && !allowedTypes.includes(opt.value)
                  ? `${opt.label} (tidak cocok dengan ${selectedName?.baseUnit})`
                  : opt.label,
              disabled: allowedTypes
                ? !allowedTypes.includes(opt.value)
                : false,
            }))

          const currentType = type as ProductType | ''
          const showDusOrRak =
            currentType !== '' && isCustomContentType(currentType)
          const showKarung = currentType !== '' && isKarungType(currentType)
          const showBasic =
            currentType !== '' && !showDusOrRak && !showKarung

          const currentBaseUnit =
            currentType !== '' ? getBaseUnitForType(currentType) : null

          const effectiveContentSize = showDusOrRak
            ? (contentSize ?? 0)
            : currentType !== ''
              ? 1
              : 0

          const showConversionBox =
            currentType !== '' &&
            !showKarung &&
            initialStock !== null &&
            initialStock > 0 &&
            effectiveContentSize > 0

          return (
            <>
              <CreatableSelectField
                label="Nama Barang"
                placeholder="Pilih nama yang ada atau ketik nama baru..."
                required
                disabled={createMutation.isPending}
                options={productNameOptions}
                selectedValue={productNameId}
                createdLabel={newProductName}
                hint={
                  selectedName
                    ? `Stok gabung saat ini: ${formatQuantity(selectedName.stock)} ${selectedName.baseUnit}. Hanya jenis bersatuan dasar ${selectedName.baseUnit} yang dapat dipilih.`
                    : 'Ketik nama baru (mis. Beras Medium, Telur Ayam, Mie Instan) untuk menambahkannya sekaligus.'
                }
                error={
                  serverFieldErrors.productNameId ??
                  serverFieldErrors.newProductName
                }
                onSelectExisting={(nextId) => {
                  clearFieldError('productNameId')
                  clearFieldError('newProductName')
                  clearFieldError('type')
                  clearFieldError('lowStockThreshold')
                  form.setFieldValue('productNameId', nextId)
                  form.setFieldValue('newProductName', '')

                  const matched = productNames.find((pn) => pn.id === nextId)
                  form.setFieldValue(
                    'lowStockThreshold',
                    matched?.lowStockThreshold ?? null,
                  )
                  if (matched && currentType) {
                    const allowed = getAllowedTypesForBaseUnit(matched.baseUnit)
                    if (!allowed.includes(currentType)) {
                      form.setFieldValue('type', '')
                      form.setFieldValue('contentSize', null)
                      form.setFieldValue('sellPrice', null)
                      form.setFieldValue('initialStock', null)
                      form.setFieldValue('karungRows', createEmptyKarungRows())
                    }
                  }
                }}
                onCreateNew={(nextName) => {
                  clearFieldError('productNameId')
                  clearFieldError('newProductName')
                  clearFieldError('lowStockThreshold')
                  form.setFieldValue('productNameId', '')
                  form.setFieldValue('newProductName', nextName)
                  form.setFieldValue('lowStockThreshold', null)
                }}
                onClear={() => {
                  clearFieldError('productNameId')
                  clearFieldError('newProductName')
                  clearFieldError('lowStockThreshold')
                  form.setFieldValue('productNameId', '')
                  form.setFieldValue('newProductName', '')
                  form.setFieldValue('lowStockThreshold', null)
                }}
              />

              <form.Field name="type">
                {(field) => (
                  <SelectField
                    field={{
                      name: field.name,
                      state: field.state,
                      handleBlur: field.handleBlur,
                      handleChange: (val) => {
                        clearFieldError('type')
                        clearFieldError('contentSize')
                        clearFieldError('sellPrice')
                        clearFieldError('initialStock')
                        clearFieldError('karungRows')
                        field.handleChange(val)
                        // Kosongkan isian yang tidak relevan saat jenis berganti (ARCHITECTURE 8.5)
                        form.setFieldValue('contentSize', null)
                        form.setFieldValue('sellPrice', null)
                        form.setFieldValue('initialStock', null)
                        form.setFieldValue(
                          'karungRows',
                          createEmptyKarungRows(),
                        )
                      },
                    }}
                    label="Jenis Barang"
                    placeholder="Pilih jenis barang..."
                    options={typeOptions}
                    hint={
                      currentType
                        ? `Satuan dasar: ${currentBaseUnit}. Stok akan digabung berdasarkan nama barang dalam satuan ${currentBaseUnit}.`
                        : 'Pilih salah satu dari 6 jenis: pcs, butir, kg, dus, rak, atau karung.'
                    }
                    required
                    disabled={createMutation.isPending}
                    error={serverFieldErrors.type}
                  />
                )}
              </form.Field>

              {showDusOrRak && (
                <div className="space-y-4 rounded-box border border-base-300 bg-base-200/35 p-3.5">
                  <form.Field name="contentSize">
                    {(field) => (
                      <NumberField
                        field={{
                          name: field.name,
                          state: field.state,
                          handleBlur: field.handleBlur,
                          handleChange: (val) => {
                            clearFieldError('contentSize')
                            field.handleChange(val)
                          },
                        }}
                        label={
                          currentType === 'dus'
                            ? 'Isi per Dus'
                            : 'Isi per Rak'
                        }
                        placeholder={
                          currentType === 'dus' ? 'Contoh: 12' : 'Contoh: 30'
                        }
                        min={1}
                        step={1}
                        unit={currentType === 'dus' ? 'pcs' : 'butir'}
                        hint={
                          contentSize && contentSize > 0
                            ? formatConversionHint(currentType, contentSize)
                            : currentType === 'dus'
                              ? 'Jumlah pcs di dalam 1 dus (bilangan bulat).'
                              : 'Jumlah butir di dalam 1 rak (bilangan bulat).'
                        }
                        required
                        disabled={createMutation.isPending}
                        error={serverFieldErrors.contentSize}
                      />
                    )}
                  </form.Field>

                  <form.Field name="sellPrice">
                    {(field) => (
                      <RupiahField
                        field={{
                          name: field.name,
                          state: field.state,
                          handleBlur: field.handleBlur,
                          handleChange: (val) => {
                            clearFieldError('sellPrice')
                            field.handleChange(val)
                          },
                        }}
                        label={`Harga Jual per ${currentType}`}
                        placeholder="Contoh: 45.000"
                        hint="Isi bilangan bulat dalam rupiah."
                        required
                        disabled={createMutation.isPending}
                        error={serverFieldErrors.sellPrice}
                      />
                    )}
                  </form.Field>

                  <form.Field name="initialStock">
                    {(field) => (
                      <NumberField
                        field={{
                          name: field.name,
                          state: field.state,
                          handleBlur: field.handleBlur,
                          handleChange: (val) => {
                            clearFieldError('initialStock')
                            field.handleChange(val)
                          },
                        }}
                        label={`Jumlah ${currentType === 'dus' ? 'Dus' : 'Rak'} (Stok Awal)`}
                        placeholder="0"
                        min={0}
                        step={1}
                        unit={currentType}
                        optional
                        validator={false}
                        hint="Boleh dikosongkan atau diisi 0 jika belum ada stok awal."
                        disabled={createMutation.isPending}
                        error={serverFieldErrors.initialStock}
                      />
                    )}
                  </form.Field>
                </div>
              )}

              {showBasic && (
                <div className="space-y-4">
                  <form.Field name="sellPrice">
                    {(field) => (
                      <RupiahField
                        field={{
                          name: field.name,
                          state: field.state,
                          handleBlur: field.handleBlur,
                          handleChange: (val) => {
                            clearFieldError('sellPrice')
                            field.handleChange(val)
                          },
                        }}
                        label={`Harga Jual per ${currentType}`}
                        placeholder="Contoh: 15.000"
                        hint="Isi bilangan bulat dalam rupiah."
                        required
                        disabled={createMutation.isPending}
                        error={serverFieldErrors.sellPrice}
                      />
                    )}
                  </form.Field>

                  <form.Field name="initialStock">
                    {(field) => (
                      <NumberField
                        field={{
                          name: field.name,
                          state: field.state,
                          handleBlur: field.handleBlur,
                          handleChange: (val) => {
                            clearFieldError('initialStock')
                            field.handleChange(val)
                          },
                        }}
                        label={`Jumlah Stok Awal (${currentType})`}
                        placeholder="0"
                        min={0}
                        step={
                          isDecimalAllowedForType(currentType) ? 0.1 : 1
                        }
                        unit={currentType}
                        optional
                        validator={false}
                        hint={
                          currentType === 'kg'
                            ? 'Boleh 0 atau angka desimal 1 angka di belakang koma (mis. 0,5 kg).'
                            : 'Boleh dikosongkan atau diisi 0 jika belum ada stok awal.'
                        }
                        disabled={createMutation.isPending}
                        error={serverFieldErrors.initialStock}
                      />
                    )}
                  </form.Field>
                </div>
              )}

              {showKarung && (
                <form.Field name="karungRows">
                  {(field) => (
                    <KarungMultiInputField
                      mode="create-product"
                      rows={karungRows as ReadonlyArray<KarungCreateRowValue>}
                      existingSizes={selectedName?.existingKarungSizes}
                      disabled={createMutation.isPending}
                      error={
                        serverFieldErrors.karungRows ??
                        (field.state.meta.errors[0]
                          ? String(
                              typeof field.state.meta.errors[0] === 'object' &&
                                field.state.meta.errors[0] !== null &&
                                'message' in field.state.meta.errors[0]
                                ? (
                                    field.state.meta.errors[0] as {
                                      message: string
                                    }
                                  ).message
                                : field.state.meta.errors[0],
                            )
                          : undefined)
                      }
                      onChange={(nextRows) => {
                        clearFieldError('karungRows')
                        field.handleChange(nextRows)
                      }}
                    />
                  )}
                </form.Field>
              )}

              {showConversionBox && (
                <div
                  role="status"
                  className="alert alert-info alert-soft flex items-start gap-2.5 text-xs sm:text-sm"
                >
                  <Info
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold tabular-nums">
                      Konversi stok awal:{' '}
                      {formatConversionPreview(
                        initialStock,
                        currentType,
                        effectiveContentSize,
                      )}
                    </p>
                    <p className="text-xs opacity-85 mt-0.5">
                      Stok awal sebesar{' '}
                      {formatQuantity(
                        calculateBaseQuantity(
                          initialStock,
                          effectiveContentSize,
                        ),
                      )}{' '}
                      {currentBaseUnit} akan dicatat otomatis sebagai barang
                      masuk bertanggal hari ini.
                    </p>
                  </div>
                </div>
              )}

              {currentBaseUnit && (
                <form.Field name="lowStockThreshold">
                  {(field) => (
                    <NumberField
                      field={{
                        name: field.name,
                        state: {
                          value: field.state.value ?? null,
                          meta: field.state.meta,
                        },
                        handleBlur: field.handleBlur,
                        handleChange: (val) => {
                          clearFieldError('lowStockThreshold')
                          field.handleChange(val)
                        },
                      }}
                      label="Batas Stok Hampir Habis"
                      placeholder={`Batas umum: ${formatQuantity(globalThresholds[currentBaseUnit])}`}
                      min={0}
                      step={currentBaseUnit === 'kg' ? 0.1 : 1}
                      unit={currentBaseUnit}
                      optional
                      validator={false}
                      hint={`Kosong berarti memakai batas umum (${formatQuantity(globalThresholds[currentBaseUnit])} ${currentBaseUnit}). Berlaku untuk semua jenis dalam nama barang ini.`}
                      disabled={createMutation.isPending}
                      error={serverFieldErrors.lowStockThreshold}
                    />
                  )}
                </form.Field>
              )}
            </>
          )
        }}
      </form.Subscribe>
    </EntityFormShell>
  )
}

interface EditProductFormContentProps {
  editingProduct: ProductItem
  onClose: () => void
  onSuccess: (message: string) => void
}

function EditProductFormContent({
  editingProduct,
  onClose,
  onSuccess,
}: EditProductFormContentProps) {
  const stockAlertsQuery = useStockAlertsSummaryQuery()
  const updateMutation = useUpdateProductMutation()
  const [formError, setFormError] = useState<string | null>(null)
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({})

  const globalThresholds =
    stockAlertsQuery.data?.globalThresholds ?? DEFAULT_LOW_STOCK_THRESHOLDS
  const structureLocked = editingProduct.hasHistory

  const clearFieldError = (fieldName: string) => {
    if (serverFieldErrors[fieldName]) {
      setServerFieldErrors((prev) => {
        const next = { ...prev }
        delete next[fieldName]
        return next
      })
    }
  }

  const defaultEditValues: UpdateProductInput = {
    type: editingProduct.type,
    contentSize: editingProduct.contentSize,
    sellPrice: editingProduct.sellPrice,
    lowStockThreshold: editingProduct.lowStockThreshold,
  }

  const form = useForm({
    defaultValues: defaultEditValues,
    validators: {
      onSubmit: updateProductSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      setServerFieldErrors({})

      const submittedType = value.type as ProductType
      const normalizedContentSize =
        isCustomContentType(submittedType) || isKarungType(submittedType)
          ? value.contentSize
          : 1

      try {
        const res = await updateMutation.mutateAsync({
          id: editingProduct.id,
          payload: {
            type: submittedType,
            contentSize: normalizedContentSize,
            sellPrice: value.sellPrice,
            lowStockThreshold: value.lowStockThreshold ?? null,
          },
        })
        onSuccess(`Barang "${res.data.label}" berhasil diperbarui.`)
        onClose()
      } catch (error) {
        if (isApiError(error)) {
          setServerFieldErrors(error.fieldErrors)
          setFormError(error.message)
          return
        }
        setFormError(getErrorMessage(error))
      }
    },
  })

  return (
    <EntityFormShell
      mode="edit"
      onSubmit={() => form.handleSubmit()}
      onCancel={onClose}
      isSubmitting={updateMutation.isPending}
      submitLabel="Simpan Perubahan"
      formError={formError}
    >
      <div className="rounded-box border border-base-300 bg-base-200/50 p-3.5 text-sm space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-base-content/65">
            Nama Barang
          </span>
          <span className="badge badge-ghost badge-xs">
            Stok: {formatQuantity(editingProduct.stock)}{' '}
            {editingProduct.baseUnit}
          </span>
        </div>
        <p className="font-semibold text-base-content">
          {editingProduct.productName}
        </p>
        <p className="text-xs text-base-content/65">
          Untuk mengganti nama barang secara menyeluruh, gunakan tombol{' '}
          <strong>Kelola Nama Barang</strong> di halaman Data Barang.
        </p>
      </div>

      {structureLocked && (
        <div
          role="status"
          className="alert alert-warning alert-soft flex items-start gap-2.5 text-xs sm:text-sm"
        >
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Barang ini sudah memiliki riwayat barang masuk atau transaksi. Jenis
            dan isi tidak dapat diubah — Anda dapat memperbarui{' '}
            <strong>harga jual</strong>.
          </span>
        </div>
      )}

      <form.Subscribe
        selector={(state) => ({
          type: state.values.type,
          contentSize: state.values.contentSize,
        })}
      >
        {({ type, contentSize }) => {
          const currentType = type as ProductType
          const allowedTypes = getAllowedTypesForBaseUnit(
            editingProduct.baseUnit,
          )
          const typeOptions: ReadonlyArray<SelectOption> =
            PRODUCT_TYPE_OPTIONS.map((opt) => ({
              value: opt.value,
              label: opt.label,
              disabled: !allowedTypes.includes(opt.value),
            }))

          return (
            <>
              <form.Field name="type">
                {(field) => (
                  <SelectField
                    field={{
                      name: field.name,
                      state: field.state,
                      handleBlur: field.handleBlur,
                      handleChange: (val) => {
                        const nextType = val as ProductType
                        clearFieldError('type')
                        clearFieldError('contentSize')
                        field.handleChange(nextType)
                        if (isKarungType(nextType)) {
                          form.setFieldValue('contentSize', 50)
                        } else if (isCustomContentType(nextType)) {
                          form.setFieldValue('contentSize', null)
                        } else {
                          form.setFieldValue('contentSize', 1)
                        }
                      },
                    }}
                    label="Jenis Barang"
                    options={typeOptions}
                    hint={
                      contentSize && contentSize > 0
                        ? formatConversionHint(currentType, contentSize)
                        : undefined
                    }
                    required
                    disabled={updateMutation.isPending || structureLocked}
                    error={serverFieldErrors.type}
                  />
                )}
              </form.Field>

              {isCustomContentType(currentType) && (
                <form.Field name="contentSize">
                  {(field) => (
                    <NumberField
                      field={{
                        name: field.name,
                        state: field.state,
                        handleBlur: field.handleBlur,
                        handleChange: (val) => {
                          clearFieldError('contentSize')
                          field.handleChange(val)
                        },
                      }}
                      label={
                        currentType === 'dus' ? 'Isi per Dus' : 'Isi per Rak'
                      }
                      min={1}
                      step={1}
                      unit={currentType === 'dus' ? 'pcs' : 'butir'}
                      hint={
                        contentSize && contentSize > 0
                          ? formatConversionHint(currentType, contentSize)
                          : undefined
                      }
                      required
                      disabled={updateMutation.isPending || structureLocked}
                      error={serverFieldErrors.contentSize}
                    />
                  )}
                </form.Field>
              )}

              {isKarungType(currentType) && (
                <form.Field name="contentSize">
                  {(field) => (
                    <SelectField
                      field={{
                        name: field.name,
                        state: {
                          ...field.state,
                          value:
                            field.state.value === null
                              ? ''
                              : String(field.state.value),
                        },
                        handleBlur: field.handleBlur,
                        handleChange: (val) => {
                          clearFieldError('contentSize')
                          field.handleChange(val ? Number(val) : null)
                        },
                      }}
                      label="Ukuran Karung"
                      options={KARUNG_SIZE_SELECT_OPTIONS}
                      hint={
                        contentSize && contentSize > 0
                          ? formatConversionHint('karung', contentSize)
                          : undefined
                      }
                      required
                      disabled={updateMutation.isPending || structureLocked}
                      error={serverFieldErrors.contentSize}
                    />
                  )}
                </form.Field>
              )}

              <form.Field name="sellPrice">
                {(field) => (
                  <RupiahField
                    field={{
                      name: field.name,
                      state: field.state,
                      handleBlur: field.handleBlur,
                      handleChange: (val) => {
                        clearFieldError('sellPrice')
                        field.handleChange(val)
                      },
                    }}
                    label={`Harga Jual per ${type}`}
                    placeholder="Contoh: 15.000"
                    hint="Isi bilangan bulat dalam rupiah."
                    required
                    disabled={updateMutation.isPending}
                    error={serverFieldErrors.sellPrice}
                  />
                )}
              </form.Field>
            </>
          )
        }}
      </form.Subscribe>

      <form.Field name="lowStockThreshold">
        {(field) => (
          <NumberField
            field={{
              name: field.name,
              state: {
                value: field.state.value ?? null,
                meta: field.state.meta,
              },
              handleBlur: field.handleBlur,
              handleChange: (val) => {
                clearFieldError('lowStockThreshold')
                field.handleChange(val)
              },
            }}
            label="Batas Stok Hampir Habis"
            placeholder={`Batas umum: ${formatQuantity(globalThresholds[editingProduct.baseUnit])}`}
            min={0}
            step={editingProduct.baseUnit === 'kg' ? 0.1 : 1}
            unit={editingProduct.baseUnit}
            optional
            validator={false}
            hint={`Kosong berarti memakai batas umum (${formatQuantity(globalThresholds[editingProduct.baseUnit])} ${editingProduct.baseUnit}). Berlaku untuk semua jenis "${editingProduct.productName}".`}
            disabled={updateMutation.isPending}
            error={serverFieldErrors.lowStockThreshold}
          />
        )}
      </form.Field>

      <div
        role="status"
        className="alert alert-info alert-soft flex items-start gap-2.5 text-xs sm:text-sm"
      >
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          Perubahan jumlah stok hanya dilakukan lewat menu{' '}
          <strong>Barang Masuk</strong> dan <strong>Kasir</strong>.
        </span>
      </div>
    </EntityFormShell>
  )
}

export function ProductFormModal({
  open,
  onClose,
  editingProduct,
  onSuccess,
}: ProductFormModalProps) {
  const isEdit = editingProduct !== null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Ubah Data Barang' : 'Tambah Barang Baru'}
      description={
        isEdit
          ? `Perbarui data untuk "${editingProduct.label}".`
          : 'Pilih atau tambah nama barang, tentukan jenis dan isi, lalu isi harga jual (dan stok awal bila ada).'
      }
      size={isEdit ? 'md' : 'lg'}
    >
      {open &&
        (isEdit ? (
          <EditProductFormContent
            key={editingProduct.id}
            editingProduct={editingProduct}
            onClose={onClose}
            onSuccess={(msg) => onSuccess(msg)}
          />
        ) : (
          <CreateProductFormContent
            key="create"
            onClose={onClose}
            onSuccess={onSuccess}
          />
        ))}
    </Modal>
  )
}
