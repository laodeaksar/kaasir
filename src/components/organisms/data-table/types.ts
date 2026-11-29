import {
  createColumnHelper,
  tableFeatures,
} from '@tanstack/react-table'
import type { ColumnDef, RowData } from '@tanstack/react-table'

export type MobileColumnRole =
  | 'title'
  | 'primary'
  | 'detail'
  | 'actions'
  | 'hidden'

export interface DataTableColumnMeta {
  mobileRole?: MobileColumnRole
  mobileLabel?: string
  align?: 'left' | 'right' | 'center'
  headerClassName?: string
  cellClassName?: string
}

export const dataTableFeatures = tableFeatures({
  columnMeta: {} as DataTableColumnMeta,
})

export type DataTableFeatures = typeof dataTableFeatures

export type DataTableColumnDef<TData extends RowData> = ColumnDef<
  DataTableFeatures,
  TData,
  any
>

export function createDataTableColumnHelper<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>()
}
