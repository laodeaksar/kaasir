import crypto from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { eq } from 'drizzle-orm'
import { evaluatePasswordStrength } from '@/lib/password-strength'
import { toNumericString } from '@/lib/products'
import { DEFAULT_LOW_STOCK_THRESHOLDS } from '@/lib/stock-alerts'
import { closeDb, getDb } from '@/server/db'
import * as schema from '@/server/db/schema'

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase()
}

export async function runSeed(): Promise<void> {
  const rawUsername = process.env.ADMIN_USERNAME?.trim() ?? ''
  const rawPassword = process.env.ADMIN_PASSWORD ?? ''
  const adminName = process.env.ADMIN_NAME?.trim() || 'Pemilik Toko'

  if (!rawUsername || !rawPassword) {
    throw new Error(
      'ADMIN_USERNAME dan ADMIN_PASSWORD wajib diisi di file .env sebelum menjalankan seed.',
    )
  }

  const normalizedUsername = normalizeUsername(rawUsername)
  if (!/^[a-z0-9_.-]{3,30}$/.test(normalizedUsername)) {
    throw new Error(
      'ADMIN_USERNAME harus 3–30 karakter dan hanya boleh huruf, angka, titik, strip, atau garis bawah.',
    )
  }

  const strength = evaluatePasswordStrength(rawPassword, normalizedUsername)
  if (!strength.isAcceptable) {
    const unmet = strength.requirements
      .filter((r) => r.kind === 'required' && !r.met)
      .map((r) => r.label)
      .join(', ')
    throw new Error(
      `ADMIN_PASSWORD terlalu lemah (${strength.label}). Syarat wajib belum terpenuhi: ${unmet}.`,
    )
  }

  const db = getDb()

  // 1. Pengaturan awal aplikasi (idempotensi: tidak menimpa jika sudah ada)
  const existingSettings = await db
    .select({ id: schema.settings.id })
    .from(schema.settings)
    .where(eq(schema.settings.id, 1))
    .limit(1)

  if (existingSettings.length === 0) {
    await db.insert(schema.settings).values({
      id: 1,
      appName: 'Kasiar',
      maxCashiers: 1,
      lowStockThresholdPcs: DEFAULT_LOW_STOCK_THRESHOLDS.pcs,
      lowStockThresholdButir: DEFAULT_LOW_STOCK_THRESHOLDS.butir,
      lowStockThresholdKg: toNumericString(DEFAULT_LOW_STOCK_THRESHOLDS.kg),
    })
    console.log(
      `Pengaturan awal dibuat (nama aplikasi: Kasiar, batas kasir: 1, batas stok: pcs ${DEFAULT_LOW_STOCK_THRESHOLDS.pcs}, butir ${DEFAULT_LOW_STOCK_THRESHOLDS.butir}, kg ${DEFAULT_LOW_STOCK_THRESHOLDS.kg}).`,
    )
  } else {
    console.log('Pengaturan aplikasi sudah ada, dilewati.')
  }

  // 2. Akun admin awal (idempotensi: tidak membuat duplikat jika sudah ada)
  const existingAdmin = await db
    .select({ id: schema.user.id, username: schema.user.username })
    .from(schema.user)
    .where(eq(schema.user.username, normalizedUsername))
    .limit(1)

  if (existingAdmin.length > 0) {
    console.log(`Akun admin "${normalizedUsername}" sudah tersedia, dilewati.`)
    return
  }

  const userId = crypto.randomUUID()
  const accountId = crypto.randomUUID()
  const passwordHash = await hashPassword(rawPassword)
  const internalEmail = `${normalizedUsername}@kasiar.internal`

  await db.transaction(async (tx) => {
    await tx.insert(schema.user).values({
      id: userId,
      name: adminName,
      email: internalEmail,
      emailVerified: true,
      username: normalizedUsername,
      displayUsername: rawUsername,
      role: 'admin',
      isActive: true,
    })

    await tx.insert(schema.account).values({
      id: accountId,
      accountId: userId,
      providerId: 'credential',
      userId,
      password: passwordHash,
    })
  })

  console.log(
    `Akun admin awal "${normalizedUsername}" berhasil dibuat (tingkat password: ${strength.label}).`,
  )
}

async function main() {
  try {
    await runSeed()
  } catch (error) {
    console.error(
      'Gagal menjalankan seed:',
      error instanceof Error ? error.message : 'Kesalahan tidak diketahui',
    )
    process.exitCode = 1
  } finally {
    await closeDb()
  }
}

void main()
