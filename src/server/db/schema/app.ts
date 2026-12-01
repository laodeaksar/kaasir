import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from './auth'

export const baseUnitEnum = pgEnum('base_unit', ['pcs', 'butir', 'kg'])
export type BaseUnit = (typeof baseUnitEnum.enumValues)[number]

export const productTypeEnum = pgEnum('product_type', [
  'pcs',
  'butir',
  'kg',
  'dus',
  'rak',
  'karung',
])
export type ProductType = (typeof productTypeEnum.enumValues)[number]

export const salePaymentStatusEnum = pgEnum('sale_payment_status', [
  'lunas',
  'utang',
  'cicil',
])
export type SalePaymentStatus = (typeof salePaymentStatusEnum.enumValues)[number]

export const productNames = pgTable(
  'product_names',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    baseUnit: baseUnitEnum('base_unit').notNull(),
    stock: numeric('stock', { precision: 12, scale: 1 })
      .notNull()
      .default('0.0'),
    lowStockThreshold: numeric('low_stock_threshold', {
      precision: 12,
      scale: 1,
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('product_names_stock_non_negative', sql`${table.stock} >= 0`),
    check(
      'product_names_low_stock_threshold_non_negative',
      sql`${table.lowStockThreshold} IS NULL OR ${table.lowStockThreshold} >= 0`,
    ),
    uniqueIndex('product_names_name_lower_unique').on(sql`lower(${table.name})`),
    index('product_names_name_idx').on(table.name),
  ],
)

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productNameId: uuid('product_name_id')
      .notNull()
      .references(() => productNames.id, { onDelete: 'restrict' }),
    type: productTypeEnum('type').notNull(),
    contentSize: integer('content_size').notNull(),
    sellPrice: integer('sell_price').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('products_content_size_positive', sql`${table.contentSize} > 0`),
    check('products_sell_price_positive', sql`${table.sellPrice} > 0`),
    check(
      'products_type_content_size_valid',
      sql`(${table.type} IN ('pcs', 'butir', 'kg') AND ${table.contentSize} = 1) OR (${table.type} IN ('dus', 'rak') AND ${table.contentSize} > 0) OR (${table.type} = 'karung' AND ${table.contentSize} IN (50, 25, 10, 5))`,
    ),
    uniqueIndex('products_name_type_content_unique').on(
      table.productNameId,
      table.type,
      table.contentSize,
    ),
    index('products_product_name_id_idx').on(table.productNameId),
    index('products_is_active_idx').on(table.isActive),
  ],
)

export const stockEntries = pgTable(
  'stock_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    quantity: numeric('quantity', { precision: 12, scale: 1 }).notNull(),
    contentSize: integer('content_size').notNull(),
    baseQuantity: numeric('base_quantity', {
      precision: 12,
      scale: 1,
    }).notNull(),
    entryDate: date('entry_date').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('stock_entries_quantity_positive', sql`${table.quantity} > 0`),
    check('stock_entries_content_size_positive', sql`${table.contentSize} > 0`),
    check(
      'stock_entries_base_quantity_positive',
      sql`${table.baseQuantity} > 0`,
    ),
    index('stock_entries_product_id_idx').on(table.productId),
    index('stock_entries_entry_date_idx').on(table.entryDate),
  ],
)

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    phone: text('phone'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('customers_name_idx').on(table.name)],
)

export const sales = pgTable(
  'sales',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    saleDate: timestamp('sale_date', { withTimezone: true })
      .notNull()
      .defaultNow(),
    total: integer('total').notNull(),
    paidAmount: integer('paid_amount').notNull().default(0),
    paymentStatus: salePaymentStatusEnum('payment_status').notNull(),
    customerId: uuid('customer_id').references(() => customers.id, {
      onDelete: 'restrict',
    }),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('sales_total_non_negative', sql`${table.total} >= 0`),
    check(
      'sales_paid_amount_valid',
      sql`${table.paidAmount} >= 0 AND ${table.paidAmount} <= ${table.total}`,
    ),
    check(
      'sales_debt_requires_customer',
      sql`${table.paymentStatus} = 'lunas' OR ${table.customerId} IS NOT NULL`,
    ),
    index('sales_sale_date_idx').on(table.saleDate),
    index('sales_customer_id_idx').on(table.customerId),
    index('sales_payment_status_idx').on(table.paymentStatus),
  ],
)

export const saleItems = pgTable(
  'sale_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    quantity: numeric('quantity', { precision: 12, scale: 1 }).notNull(),
    contentSize: integer('content_size').notNull(),
    baseQuantity: numeric('base_quantity', {
      precision: 12,
      scale: 1,
    }).notNull(),
    unitPrice: integer('unit_price').notNull(),
  },
  (table) => [
    check('sale_items_quantity_positive', sql`${table.quantity} > 0`),
    check('sale_items_content_size_positive', sql`${table.contentSize} > 0`),
    check('sale_items_base_quantity_positive', sql`${table.baseQuantity} > 0`),
    check('sale_items_unit_price_non_negative', sql`${table.unitPrice} >= 0`),
    index('sale_items_sale_id_idx').on(table.saleId),
    index('sale_items_product_id_idx').on(table.productId),
  ],
)

export const debtPayments = pgTable(
  'debt_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    saleId: uuid('sale_id').references(() => sales.id, {
      onDelete: 'set null',
    }),
    amount: integer('amount').notNull(),
    paymentDate: timestamp('payment_date', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('debt_payments_amount_positive', sql`${table.amount} > 0`),
    index('debt_payments_customer_id_idx').on(table.customerId),
    index('debt_payments_sale_id_idx').on(table.saleId),
    index('debt_payments_payment_date_idx').on(table.paymentDate),
  ],
)

export const settings = pgTable(
  'settings',
  {
    id: integer('id').primaryKey().default(1),
    appName: text('app_name').notNull().default('Kasiar'),
    maxCashiers: integer('max_cashiers').notNull().default(1),
    lowStockThresholdPcs: integer('low_stock_threshold_pcs')
      .notNull()
      .default(15),
    lowStockThresholdButir: integer('low_stock_threshold_butir')
      .notNull()
      .default(30),
    lowStockThresholdKg: numeric('low_stock_threshold_kg', {
      precision: 12,
      scale: 1,
    })
      .notNull()
      .default('50.0'),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('settings_singleton_id', sql`${table.id} = 1`),
    check('settings_max_cashiers_positive', sql`${table.maxCashiers} >= 1`),
    check(
      'settings_low_stock_threshold_pcs_non_negative',
      sql`${table.lowStockThresholdPcs} >= 0`,
    ),
    check(
      'settings_low_stock_threshold_butir_non_negative',
      sql`${table.lowStockThresholdButir} >= 0`,
    ),
    check(
      'settings_low_stock_threshold_kg_non_negative',
      sql`${table.lowStockThresholdKg} >= 0`,
    ),
  ],
)
