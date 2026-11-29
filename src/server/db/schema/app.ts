import { sql } from 'drizzle-orm'
import {
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from './auth'

export const productUnitEnum = pgEnum('product_unit', [
  'kg',
  'butir',
  'rak',
  'pcs',
  'karung',
])

export type ProductUnit = (typeof productUnitEnum.enumValues)[number]

export const salePaymentStatusEnum = pgEnum('sale_payment_status', [
  'lunas',
  'utang',
])

export type SalePaymentStatus = (typeof salePaymentStatusEnum.enumValues)[number]

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    unit: productUnitEnum('unit').notNull(),
    sellPrice: integer('sell_price').notNull(),
    stock: integer('stock').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('products_stock_non_negative', sql`${table.stock} >= 0`),
    check('products_sell_price_positive', sql`${table.sellPrice} > 0`),
    index('products_name_idx').on(table.name),
  ],
)

export const stockEntries = pgTable(
  'stock_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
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
      'sales_debt_requires_customer',
      sql`${table.paymentStatus} <> 'utang' OR ${table.customerId} IS NOT NULL`,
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
    quantity: integer('quantity').notNull(),
    unitPrice: integer('unit_price').notNull(),
  },
  (table) => [
    check('sale_items_quantity_positive', sql`${table.quantity} > 0`),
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
    index('debt_payments_payment_date_idx').on(table.paymentDate),
  ],
)

export const settings = pgTable(
  'settings',
  {
    id: integer('id').primaryKey().default(1),
    appName: text('app_name').notNull().default('Kasiar'),
    maxCashiers: integer('max_cashiers').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check('settings_singleton_id', sql`${table.id} = 1`),
    check('settings_max_cashiers_positive', sql`${table.maxCashiers} >= 1`),
  ],
)
