import crypto from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { and, count, desc, eq, ilike, ne, or } from 'drizzle-orm'
import { Hono } from 'hono'
import * as v from 'valibot'
import { evaluatePasswordStrength } from '@/lib/password-strength'
import { getDb, isDatabaseConfigured } from '@/server/db'
import * as schema from '@/server/db/schema'
import { DEFAULT_PAGE_SIZE } from '@/validators/search'
import {
  createCashierSchema,
  toggleCashierStatusSchema,
  updateCashierSchema,
  usersListSearchSchema,
} from '@/validators/users'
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

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase()
}

export const usersApi = new Hono<ApiEnv>()

usersApi.use('*', requireAuth, requireAdmin)

// Daftar akun kasir (server-side pagination 20 baris, search q, filter status)
usersApi.get('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const query = v.parse(usersListSearchSchema, {
    q: c.req.query('q'),
    halaman: c.req.query('halaman'),
    status: c.req.query('status'),
  })

  const db = getDb()
  const conditions = [eq(schema.user.role, 'kasir')]

  if (query.status === 'aktif') {
    conditions.push(eq(schema.user.isActive, true))
  } else if (query.status === 'nonaktif') {
    conditions.push(eq(schema.user.isActive, false))
  }

  if (query.q.length > 0) {
    const pattern = `%${query.q}%`
    const searchCond = or(
      ilike(schema.user.username, pattern),
      ilike(schema.user.name, pattern),
    )
    if (searchCond) {
      conditions.push(searchCond)
    }
  }

  const whereClause = and(...conditions)
  const offset = (query.halaman - 1) * DEFAULT_PAGE_SIZE

  const [rows, totalRows, activeCountRows, settingsRows] = await Promise.all([
    db
      .select({
        id: schema.user.id,
        username: schema.user.username,
        displayUsername: schema.user.displayUsername,
        name: schema.user.name,
        role: schema.user.role,
        isActive: schema.user.isActive,
        createdAt: schema.user.createdAt,
        updatedAt: schema.user.updatedAt,
      })
      .from(schema.user)
      .where(whereClause)
      .orderBy(desc(schema.user.createdAt))
      .limit(DEFAULT_PAGE_SIZE)
      .offset(offset),
    db
      .select({ total: count() })
      .from(schema.user)
      .where(whereClause),
    db
      .select({ total: count() })
      .from(schema.user)
      .where(
        and(eq(schema.user.role, 'kasir'), eq(schema.user.isActive, true)),
      ),
    db
      .select({ maxCashiers: schema.settings.maxCashiers })
      .from(schema.settings)
      .where(eq(schema.settings.id, 1))
      .limit(1),
  ])

  const total = Number(totalRows[0]?.total ?? 0)
  const activeCashiers = Number(activeCountRows[0]?.total ?? 0)
  const maxCashiers = settingsRows[0]?.maxCashiers ?? 1

  return c.json({
    data: rows.map((row) => ({
      id: row.id,
      username: row.username,
      displayUsername: row.displayUsername ?? row.username,
      name: row.name,
      role: row.role,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
    total,
    page: query.halaman,
    pageSize: DEFAULT_PAGE_SIZE,
    summary: {
      activeCashiers,
      maxCashiers,
    },
  })
})

// Tambah akun kasir baru
usersApi.post('/', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data tidak valid.' }, 400)
  }

  const normalizedBody =
    body && typeof body === 'object'
      ? { name: '', ...(body as Record<string, unknown>) }
      : body

  const parsed = v.safeParse(createCashierSchema, normalizedBody)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali data akun kasir.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const normalizedUsername = normalizeUsername(parsed.output.username)
  const strength = evaluatePasswordStrength(
    parsed.output.password,
    normalizedUsername,
  )
  if (!strength.isAcceptable) {
    return c.json(
      {
        message: 'Password terlalu lemah.',
        fieldErrors: {
          password:
            'Password terlalu lemah. Minimal 8 karakter dan tidak boleh mengandung username.',
        },
      },
      400,
    )
  }

  const db = getDb()
  const passwordHash = await hashPassword(parsed.output.password)
  const displayName =
    parsed.output.name.length > 0 ? parsed.output.name : parsed.output.username

  const result = await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.username, normalizedUsername))
      .limit(1)

    if (existing.length > 0) {
      return {
        ok: false as const,
        status: 409 as const,
        message: 'Username sudah digunakan.',
        fieldErrors: {
          username: 'Username sudah digunakan. Pilih username lain.',
        },
      }
    }

    const [settingsRow] = await tx
      .select({ maxCashiers: schema.settings.maxCashiers })
      .from(schema.settings)
      .where(eq(schema.settings.id, 1))
      .limit(1)

    const maxCashiers = settingsRow?.maxCashiers ?? 1

    const [activeCountRow] = await tx
      .select({ total: count() })
      .from(schema.user)
      .where(
        and(eq(schema.user.role, 'kasir'), eq(schema.user.isActive, true)),
      )

    const activeCashiers = Number(activeCountRow?.total ?? 0)
    if (activeCashiers >= maxCashiers) {
      return {
        ok: false as const,
        status: 409 as const,
        message: `Batas jumlah kasir aktif (${maxCashiers}) sudah tercapai. Naikkan batas di Pengaturan atau nonaktifkan akun kasir lain terlebih dahulu.`,
      }
    }

    const userId = crypto.randomUUID()
    const accountId = crypto.randomUUID()
    const internalEmail = `${normalizedUsername}@kasiar.internal`

    const [created] = await tx
      .insert(schema.user)
      .values({
        id: userId,
        name: displayName,
        email: internalEmail,
        emailVerified: true,
        username: normalizedUsername,
        displayUsername: parsed.output.username,
        role: 'kasir',
        isActive: true,
      })
      .returning({
        id: schema.user.id,
        username: schema.user.username,
        displayUsername: schema.user.displayUsername,
        name: schema.user.name,
        role: schema.user.role,
        isActive: schema.user.isActive,
        createdAt: schema.user.createdAt,
        updatedAt: schema.user.updatedAt,
      })

    await tx.insert(schema.account).values({
      id: accountId,
      accountId: userId,
      providerId: 'credential',
      userId,
      password: passwordHash,
    })

    return {
      ok: true as const,
      data: {
        ...created,
        displayUsername: created.displayUsername ?? created.username,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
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

  return c.json({ data: result.data }, 201)
})

// Ubah akun kasir (username, nama, dan opsional password baru)
usersApi.patch('/:id', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const id = c.req.param('id')

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data tidak valid.' }, 400)
  }

  const normalizedBody =
    body && typeof body === 'object'
      ? { name: '', password: '', ...(body as Record<string, unknown>) }
      : body

  const parsed = v.safeParse(updateCashierSchema, normalizedBody)
  if (!parsed.success) {
    return c.json(
      {
        message: 'Periksa kembali data akun kasir.',
        fieldErrors: collectFieldErrors(parsed.issues),
      },
      400,
    )
  }

  const normalizedUsername = normalizeUsername(parsed.output.username)
  const newPassword = parsed.output.password

  if (newPassword.length > 0) {
    const strength = evaluatePasswordStrength(newPassword, normalizedUsername)
    if (!strength.isAcceptable) {
      return c.json(
        {
          message: 'Password baru terlalu lemah.',
          fieldErrors: {
            password:
              'Password baru terlalu lemah. Minimal 8 karakter dan tidak boleh mengandung username.',
          },
        },
        400,
      )
    }
  }

  const db = getDb()
  const newPasswordHash =
    newPassword.length > 0 ? await hashPassword(newPassword) : null

  const result = await db.transaction(async (tx) => {
    const [target] = await tx
      .select({
        id: schema.user.id,
        role: schema.user.role,
        username: schema.user.username,
      })
      .from(schema.user)
      .where(and(eq(schema.user.id, id), eq(schema.user.role, 'kasir')))
      .limit(1)

    if (!target) {
      return {
        ok: false as const,
        status: 404 as const,
        message: 'Akun kasir tidak ditemukan.',
      }
    }

    const duplicate = await tx
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(
        and(
          eq(schema.user.username, normalizedUsername),
          ne(schema.user.id, id),
        ),
      )
      .limit(1)

    if (duplicate.length > 0) {
      return {
        ok: false as const,
        status: 409 as const,
        message: 'Username sudah digunakan.',
        fieldErrors: {
          username: 'Username sudah digunakan. Pilih username lain.',
        },
      }
    }

    const displayName =
      parsed.output.name.length > 0
        ? parsed.output.name
        : parsed.output.username

    const [updated] = await tx
      .update(schema.user)
      .set({
        username: normalizedUsername,
        displayUsername: parsed.output.username,
        name: displayName,
        email: `${normalizedUsername}@kasiar.internal`,
        updatedAt: new Date(),
      })
      .where(eq(schema.user.id, id))
      .returning({
        id: schema.user.id,
        username: schema.user.username,
        displayUsername: schema.user.displayUsername,
        name: schema.user.name,
        role: schema.user.role,
        isActive: schema.user.isActive,
        createdAt: schema.user.createdAt,
        updatedAt: schema.user.updatedAt,
      })

    if (newPasswordHash) {
      const existingCredential = await tx
        .select({ id: schema.account.id })
        .from(schema.account)
        .where(
          and(
            eq(schema.account.userId, id),
            eq(schema.account.providerId, 'credential'),
          ),
        )
        .limit(1)

      if (existingCredential.length > 0) {
        await tx
          .update(schema.account)
          .set({
            password: newPasswordHash,
            updatedAt: new Date(),
          })
          .where(eq(schema.account.id, existingCredential[0].id))
      } else {
        await tx.insert(schema.account).values({
          id: crypto.randomUUID(),
          accountId: id,
          providerId: 'credential',
          userId: id,
          password: newPasswordHash,
        })
      }

      // Cabut sesi lama setelah password diganti admin
      await tx.delete(schema.session).where(eq(schema.session.userId, id))
    }

    return {
      ok: true as const,
      data: {
        ...updated,
        displayUsername: updated.displayUsername ?? updated.username,
        createdAt: updated.createdAt.toISOString(),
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

// Nonaktifkan atau aktifkan kembali akun kasir
usersApi.patch('/:id/status', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const id = c.req.param('id')

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return c.json({ message: 'Format data tidak valid.' }, 400)
  }

  const parsed = v.safeParse(toggleCashierStatusSchema, body)
  if (!parsed.success) {
    return c.json({ message: 'Status akun tidak valid.' }, 400)
  }

  const nextActive = parsed.output.isActive
  const db = getDb()

  const result = await db.transaction(async (tx) => {
    const [target] = await tx
      .select({
        id: schema.user.id,
        isActive: schema.user.isActive,
        role: schema.user.role,
      })
      .from(schema.user)
      .where(and(eq(schema.user.id, id), eq(schema.user.role, 'kasir')))
      .limit(1)

    if (!target) {
      return {
        ok: false as const,
        status: 404 as const,
        message: 'Akun kasir tidak ditemukan.',
      }
    }

    if (nextActive && !target.isActive) {
      const [settingsRow] = await tx
        .select({ maxCashiers: schema.settings.maxCashiers })
        .from(schema.settings)
        .where(eq(schema.settings.id, 1))
        .limit(1)

      const maxCashiers = settingsRow?.maxCashiers ?? 1

      const [activeCountRow] = await tx
        .select({ total: count() })
        .from(schema.user)
        .where(
          and(eq(schema.user.role, 'kasir'), eq(schema.user.isActive, true)),
        )

      const activeCashiers = Number(activeCountRow?.total ?? 0)
      if (activeCashiers >= maxCashiers) {
        return {
          ok: false as const,
          status: 409 as const,
          message: `Batas jumlah kasir aktif (${maxCashiers}) sudah tercapai. Naikkan batas di Pengaturan atau nonaktifkan akun kasir lain terlebih dahulu.`,
        }
      }
    }

    const [updated] = await tx
      .update(schema.user)
      .set({
        isActive: nextActive,
        updatedAt: new Date(),
      })
      .where(eq(schema.user.id, id))
      .returning({
        id: schema.user.id,
        username: schema.user.username,
        displayUsername: schema.user.displayUsername,
        name: schema.user.name,
        role: schema.user.role,
        isActive: schema.user.isActive,
        createdAt: schema.user.createdAt,
        updatedAt: schema.user.updatedAt,
      })

    if (!nextActive) {
      await tx.delete(schema.session).where(eq(schema.session.userId, id))
    }

    return {
      ok: true as const,
      data: {
        ...updated,
        displayUsername: updated.displayUsername ?? updated.username,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    }
  })

  if (!result.ok) {
    return c.json({ message: result.message }, result.status)
  }

  return c.json({ data: result.data })
})
