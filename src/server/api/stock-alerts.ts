import { Hono } from 'hono'
import { LOGIN_LOW_STOCK_PREVIEW_LIMIT } from '@/lib/stock-alerts'
import { getDb, isDatabaseConfigured } from '@/server/db'
import { requireAuth } from './middleware'
import type { ApiEnv } from './middleware'
import { getStockAlertsSummary } from './stock-alerts-service'

export const stockAlertsApi = new Hono<ApiEnv>()

// Dapat diakses oleh admin dan kasir (wajib login)
stockAlertsApi.use('*', requireAuth)

stockAlertsApi.get('/summary', async (c) => {
  if (!isDatabaseConfigured()) {
    return c.json({ message: 'Database belum dikonfigurasi.' }, 503)
  }

  const db = getDb()
  const summary = await getStockAlertsSummary(db, LOGIN_LOW_STOCK_PREVIEW_LIMIT)

  return c.json({ data: summary })
})
