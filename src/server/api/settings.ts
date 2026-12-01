import { and, count, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { toNumericString } from '@/lib/products'
import { DEFAULT_LOW_STOCK_THRESHOLDS } from '@/lib/stock-alerts'
import { getDb, isDatabaseConfigured } from '@/server/db'
import * as schema from '@/server/db/schema'
import { updateSettingsSchema } from '@/validators/settings'
import { requireAdmin, requireAuth } from './middleware'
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

export const settingsApi = new Hono<ApiEnv>()

settingsApi.use('*', requireAuth, requireAdmin)

settingsApi.get('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const db = getDb()
  const [settingsRows, activeCountRows] = await Promise.all([
    db
      .select({
        appName: schema.settings.appName,
        maxCashiers: schema.settings.maxCashiers,
        lowStockThresholdPcs: schema.settings.lowStockThresholdPcs,
        lowStockThresholdButir: schema.settings.lowStockThresholdButir,
        lowStockThresholdKg: schema.settings.lowStockThresholdKg,
        updatedAt: schema.settings.updatedAt,
      })
      .from(schema.settings)
      .where(eq(schema.settings.id, 1))
      .limit(1),
    db
      .select({ total: count() })
      .from(schema.user)
      .where(
        and(eq(schema.user.role, 'kasir'), eq(schema.user.isActive, true)),
      ),
  ])

  const row = settingsRows[0]
  const activeCashiers = Number(activeCountRows[0]?.total ?? 0)

  return c.json({
    data: {
      appName: row?.appName ?? 'Kasiar',
      maxCashiers: row?.maxCashiers ?? 1,
      lowStockThresholdPcs:
        row?.lowStockThresholdPcs ?? DEFAULT_LOW_STOCK_THRESHOLDS.pcs,
      lowStockThresholdButir:
        row?.lowStockThresholdButir ?? DEFAULT_LOW_STOCK_THRESHOLDS.butir,
      lowStockThresholdKg: row
        ? Number(row.lowStockThresholdKg)
        : DEFAULT_LOW_STOCK_THRESHOLDS.kg,
      activeCashiers,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    },
  })
})

settingsApi.patch('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data pengaturan tidak valid.' }, 400)
  }

  const parsed = v.safeParse(updateSettingsSchema, body)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali isian pengaturan.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const db = getDb()
  const {
    appName,
    maxCashiers,
    lowStockThresholdPcs,
    lowStockThresholdButir,
    lowStockThresholdKg,
  } = parsed.output

  const result = await db.transaction(async (tx) => {
    const [activeCountRow] = await tx
      .select({ total: count() })
      .from(schema.user)
      .where(
        and(eq(schema.user.role, 'kasir'), eq(schema.user.isActive, true)),
      )

    const activeCashiers = Number(activeCountRow?.total ?? 0)

    // Keputusan Project Owner (Opsi 1): tolak penurunan batas di bawah jumlah kasir aktif
    if (maxCashiers < activeCashiers) {
      const errMsg = `Batas tidak dapat kurang dari ${activeCashiers} karena saat ini ada ${activeCashiers} akun kasir aktif. Nonaktifkan akun kasir terlebih dahulu.`
      return {
        ok: false as const,
        status: 409 as const,
        message: errMsg,
        fieldErrors: {
          maxCashiers: errMsg,
        },
      }
    }

    const existing = await tx
      .select({ id: schema.settings.id })
      .from(schema.settings)
      .where(eq(schema.settings.id, 1))
      .limit(1)

    const now = new Date()
    const kgThresholdNumeric = toNumericString(lowStockThresholdKg)

    if (existing.length === 0) {
      const [inserted] = await tx
        .insert(schema.settings)
        .values({
          id: 1,
          appName,
          maxCashiers,
          lowStockThresholdPcs,
          lowStockThresholdButir,
          lowStockThresholdKg: kgThresholdNumeric,
          updatedAt: now,
        })
        .returning()

      return {
        ok: true as const,
        data: {
          appName: inserted.appName,
          maxCashiers: inserted.maxCashiers,
          lowStockThresholdPcs: inserted.lowStockThresholdPcs,
          lowStockThresholdButir: inserted.lowStockThresholdButir,
          lowStockThresholdKg: Number(inserted.lowStockThresholdKg),
          activeCashiers,
          updatedAt: inserted.updatedAt.toISOString(),
        },
      }
    }

    const [updated] = await tx
      .update(schema.settings)
      .set({
        appName,
        maxCashiers,
        lowStockThresholdPcs,
        lowStockThresholdButir,
        lowStockThresholdKg: kgThresholdNumeric,
        updatedAt: now,
      })
      .where(eq(schema.settings.id, 1))
      .returning()

    return {
      ok: true as const,
      data: {
        appName: updated.appName,
        maxCashiers: updated.maxCashiers,
        lowStockThresholdPcs: updated.lowStockThresholdPcs,
        lowStockThresholdButir: updated.lowStockThresholdButir,
        lowStockThresholdKg: Number(updated.lowStockThresholdKg),
        activeCashiers,
        updatedAt: updated.updatedAt.toISOString(),
      },
    }
  })

  if (!result.ok) {
    return c.json(
      {
        message: result.message,
        fieldErrors: result.fieldErrors,
      },
      result.status,
    )
  }

  return c.json({ data: result.data })
})
