import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

export type Database = ReturnType<typeof createDbClient>

let cachedDb: Database | null = null
let cachedSql: ReturnType<typeof postgres> | null = null

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim())
}

function createDbClient(connectionString: string) {
  const client = postgres(connectionString, {
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
    max_lifetime: 60 * 5,
  })
  cachedSql = client
  return drizzle(client, { schema })
}

export function getDb(): Database {
  if (cachedDb) {
    return cachedDb
  }
  const connectionString = process.env.DATABASE_URL?.trim()
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL belum diatur. Isi alamat koneksi PostgreSQL Supabase di file .env terlebih dahulu.',
    )
  }
  cachedDb = createDbClient(connectionString)
  return cachedDb
}

export async function closeDb(): Promise<void> {
  if (cachedSql) {
    await cachedSql.end({ timeout: 5 })
    cachedSql = null
    cachedDb = null
  }
}
