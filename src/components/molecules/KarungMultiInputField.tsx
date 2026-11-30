import { useId } from 'react'
import { cn } from '@/lib/cn'
import { formatRupiahInput, parseRupiahInput } from '@/lib/format'
import { calculateBaseQuantity, formatQuantity } from '@/lib/products'
import type { KarungSize } from '@/lib/products'
import { FieldWrapper } from './FieldWrapper'

export interface KarungCreateRowValue {
  size: KarungSize
  sellPrice: number | null
  initialStock: number | null
}

export interface KarungStockEntryRowValue {
  productId: string
  size: number
  quantity: number | null
}

interface KarungCreateProductModeProps {
  mode: 'create-product'
  label?: string
  hint?: string
  error?: string
  disabled?: boolean
  rows: ReadonlyArray<KarungCreateRowValue>
  existingSizes?: ReadonlyArray<number>
  onChange: (nextRows: Array<KarungCreateRowValue>) => void
}

interface KarungStockEntryModeProps {
  mode: 'stock-entry'
  label?: string
  hint?: string
  error?: string
  disabled?: boolean
  rows: ReadonlyArray<KarungStockEntryRowValue>
  onChange: (nextRows: Array<KarungStockEntryRowValue>) => void
}

export type KarungMultiInputFieldProps =
  | KarungCreateProductModeProps
  | KarungStockEntryModeProps

export function KarungMultiInputField(props: KarungMultiInputFieldProps) {
  const autoId = useId()
  const id = `karung-multi-${autoId}`

  if (props.mode === 'create-product') {
    const { rows, onChange, existingSizes } = props
    const existingSet = new Set(existingSizes ?? [])

    let filledSizesCount = 0
    let totalInitialKg = 0
    for (const row of rows) {
      if (existingSet.has(row.size)) continue
      if (row.sellPrice !== null && row.sellPrice > 0) {
        filledSizesCount += 1
        if (row.initialStock !== null && row.initialStock > 0) {
          totalInitialKg += calculateBaseQuantity(row.initialStock, row.size)
        }
      }
    }

    function updateCreateRow(
      size: KarungSize,
      patch: Partial<Omit<KarungCreateRowValue, 'size'>>,
    ) {
      onChange(rows.map((r) => (r.size === size ? { ...r, ...patch } : r)))
    }

    return (
      <FieldWrapper
        id={id}
        label={props.label ?? 'Daftar Ukuran Karung'}
        required
        hint={
          props.hint ??
          'Isi harga jual pada ukuran karung yang dijual. Baris yang kosong akan diabaikan.'
        }
        error={props.error}
      >
        <div
          id={id}
          className={cn(
            'space-y-2.5 rounded-box border border-base-300 bg-base-200/40 p-3',
            props.error && 'border-error',
          )}
        >
          {props.rows.map((row) => {
            const alreadyRegistered = existingSet.has(row.size)
            const rowDisabled = Boolean(props.disabled || alreadyRegistered)
            const qty = row.initialStock ?? 0
            const convertedKg =
              !alreadyRegistered && qty > 0
                ? calculateBaseQuantity(qty, row.size)
                : 0

            return (
              <div
                key={row.size}
                className={cn(
                  'rounded-box border border-base-300 bg-base-100 p-3 transition-colors',
                  alreadyRegistered && 'bg-base-200/60 opacity-65',
                  !alreadyRegistered &&
                    row.sellPrice !== null &&
                    row.sellPrice > 0 &&
                    'border-primary/40',
                )}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="badge badge-neutral badge-sm font-semibold tabular-nums">
                      {row.size} kg
                    </span>
                    <span className="text-xs text-base-content/65">
                      1 karung = {row.size} kg
                    </span>
                  </div>
                  {alreadyRegistered && (
                    <span className="badge badge-ghost badge-xs">
                      Sudah terdaftar
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-base-content/75">
                      Harga Jual / karung
                    </label>
                    <div className="input input-bordered input-sm flex min-h-10 w-full items-center gap-1.5 bg-base-100">
                      <span className="text-xs font-semibold text-base-content/70">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={rowDisabled}
                        placeholder="Kosongkan jika tidak dijual"
                        value={formatRupiahInput(row.sellPrice)}
                        onChange={(e) => {
                          const parsed = parseRupiahInput(e.target.value)
                          updateCreateRow(row.size, { sellPrice: parsed })
                        }}
                        className="w-full grow bg-transparent text-sm text-base-content tabular-nums outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-base-content/75">
                      Jumlah Stok Awal (karung)
                    </label>
                    <div className="input input-bordered input-sm flex min-h-10 w-full items-center gap-1.5 bg-base-100">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        disabled={rowDisabled}
                        placeholder="0"
                        value={
                          row.initialStock === null
                            ? ''
                            : String(row.initialStock)
                        }
                        onChange={(e) => {
                          const raw = e.target.value
                          if (raw === '') {
                            updateCreateRow(row.size, { initialStock: null })
                            return
                          }
                          const parsed = Number(raw)
                          updateCreateRow(row.size, {
                            initialStock: Number.isFinite(parsed)
                              ? parsed
                              : null,
                          })
                        }}
                        className="w-full grow bg-transparent text-sm text-base-content tabular-nums outline-none"
                      />
                      <span className="shrink-0 text-xs text-base-content/60">
                        karung
                      </span>
                    </div>
                  </div>
                </div>

                {convertedKg > 0 && (
                  <p className="mt-2 text-xs font-medium text-primary tabular-nums">
                    Konversi stok awal: {formatQuantity(qty)} × {row.size} kg ={' '}
                    {formatQuantity(convertedKg)} kg
                  </p>
                )}
              </div>
            )
          })}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-field bg-base-100 px-3 py-2 text-xs border border-base-300">
            <span className="text-base-content/75">
              Ukuran yang akan dibuat:{' '}
              <strong className="text-base-content tabular-nums">
                {filledSizesCount} ukuran
              </strong>
            </span>
            <span className="font-semibold text-primary tabular-nums">
              Total stok awal: {formatQuantity(totalInitialKg)} kg
            </span>
          </div>
        </div>
      </FieldWrapper>
    )
  }

  // Mode: stock-entry (jumlah per ukuran karung yang sudah terdaftar pada nama barang)
  const { rows, onChange } = props
  let totalAddedKg = 0
  let filledEntriesCount = 0
  for (const row of rows) {
    if (row.quantity !== null && row.quantity > 0) {
      filledEntriesCount += 1
      totalAddedKg += calculateBaseQuantity(row.quantity, row.size)
    }
  }

  function updateEntryRow(productId: string, quantity: number | null) {
    onChange(
      rows.map((r) => (r.productId === productId ? { ...r, quantity } : r)),
    )
  }

  return (
    <FieldWrapper
      id={id}
      label={props.label ?? 'Jumlah Karung Masuk per Ukuran'}
      required
      hint={
        props.hint ??
        'Isi jumlah karung yang masuk untuk ukuran yang relevan. Baris kosong akan diabaikan.'
      }
      error={props.error}
    >
      <div
        id={id}
        className={cn(
          'space-y-2 rounded-box border border-base-300 bg-base-200/40 p-3',
          props.error && 'border-error',
        )}
      >
        {props.rows.map((row) => {
          const qty = row.quantity ?? 0
          const convertedKg =
            qty > 0 ? calculateBaseQuantity(qty, row.size) : 0

          return (
            <div
              key={row.productId}
              className={cn(
                'flex flex-col gap-2 rounded-box border border-base-300 bg-base-100 p-3 sm:flex-row sm:items-center sm:justify-between',
                qty > 0 && 'border-primary/40',
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="badge badge-neutral badge-sm font-semibold tabular-nums">
                    Karung {row.size} kg
                  </span>
                  <span className="text-xs text-base-content/60">
                    1 karung = {row.size} kg
                  </span>
                </div>
                {convertedKg > 0 && (
                  <p className="mt-1 text-xs font-medium text-primary tabular-nums">
                    {formatQuantity(qty)} × {row.size} kg ={' '}
                    {formatQuantity(convertedKg)} kg
                  </p>
                )}
              </div>

              <div className="input input-bordered input-sm flex min-h-10 w-full items-center gap-2 bg-base-100 sm:w-44">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  disabled={props.disabled}
                  placeholder="0"
                  value={row.quantity === null ? '' : String(row.quantity)}
                  onChange={(e) => {
                    const raw = e.target.value
                    if (raw === '') {
                      updateEntryRow(row.productId, null)
                      return
                    }
                    const parsed = Number(raw)
                    updateEntryRow(
                      row.productId,
                      Number.isFinite(parsed) ? parsed : null,
                    )
                  }}
                  className="w-full grow bg-transparent text-sm text-base-content tabular-nums outline-none"
                />
                <span className="shrink-0 text-xs text-base-content/60">
                  karung
                </span>
              </div>
            </div>
          )
        })}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-field border border-base-300 bg-base-100 px-3 py-2 text-xs">
          <span className="text-base-content/75">
            Ukuran diisi:{' '}
            <strong className="text-base-content tabular-nums">
              {filledEntriesCount} ukuran
            </strong>
          </span>
          <span className="font-semibold text-primary tabular-nums">
            Total masuk: +{formatQuantity(totalAddedKg)} kg
          </span>
        </div>
      </div>
    </FieldWrapper>
  )
}
