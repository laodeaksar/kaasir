import { asc } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { getDb, isDatabaseConfigured } from '@/server/db'
import * as schema from '@/server/db/schema'
import { createCustomerSchema } from '@/validators/customers'
import { requireAuth } from './middleware'
import type { ApiEnv } from './middleware'

function collectFieldErrors(
  issues: ReadonlyArray<v.BaseIssue<unknown>>,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {}
  for (const issue of issues) {
    const key = issue.path?.[0]?.key
    if (typeof key === 'string' && !fieldErrors[key]) {
      fieldErrors[key] = issue.message
    }
  }
  return fieldErrors
}

export const customersApi = new Hono<ApiEnv>()

// Bisa diakses oleh kasir maupun admin (wajib login)
customersApi.use('*', requireAuth)

// Daftar pembeli untuk pilihan di kasir (transaksi utang)
customersApi.get('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const db = getDb()
  const rows = await db
    .select({
      id: schema.customers.id,
      name: schema.customers.name,
      phone: schema.customers.phone,
      createdAt: schema.customers.createdAt,
    })
    .from(schema.customers)
    .orderBy(asc(schema.customers.name))

  return c.json({
    data: rows.map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone,
      createdAt: row.createdAt.toISOString(),
    })),
  })
})

// Tambah pembeli baru (nomor telepon opsional)
customersApi.post('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data pembeli tidak valid.' }, 400)
  }

  const normalizedBody =
    body && typeof body === 'object'
      ? { phone: '', ...(body as Record<string, unknown>) }
      : body

  const parsed = v.safeParse(createCustomerSchema, normalizedBody)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali data pembeli.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const db = getDb()
  const [created] = await db
    .insert(schema.customers)
    .values({
      name: parsed.output.name,
      phone: parsed.output.phone.length > 0 ? parsed.output.phone : null,
    })
    .returning({
      id: schema.customers.id,
      name: schema.customers.name,
      phone: schema.customers.phone,
      createdAt: schema.customers.createdAt,
    })

  return c.json(
    {
      data: {
        id: created.id,
        name: created.name,
        phone: created.phone,
        createdAt: created.createdAt.toISOString(),
      },
    },
    201,
  )
})
