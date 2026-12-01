const CACHE_VERSION = 'kasiar-pwa-v2'
const PRECACHE_NAME = `${CACHE_VERSION}-precache`
const RUNTIME_ASSETS_CACHE = `${CACHE_VERSION}-assets`
const FONT_CACHE = `${CACHE_VERSION}-fonts`

const MAX_RUNTIME_ASSET_ENTRIES = 80
const MAX_FONT_ENTRIES = 20

const PRECACHE_URLS = [
  '/offline.html',
  '/icon.svg',
  '/favicon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
]

const PRECACHE_URL_SET = new Set(PRECACHE_URLS)

const OFFLINE_WRITE_MESSAGE =
  'Koneksi internet terputus. Pencatatan kasir, barang masuk, dan perubahan data memerlukan internet agar stok tetap akurat. Sambungkan internet lalu coba simpan kembali.'

const OFFLINE_READ_MESSAGE =
  'Koneksi internet terputus. Tidak dapat memuat data terbaru dari server. Periksa koneksi internet Anda lalu coba lagi.'

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  if (keys.length <= maxEntries) {
    return
  }
  const excessCount = keys.length - maxEntries
  await Promise.all(keys.slice(0, excessCount).map((key) => cache.delete(key)))
}

function isDevInternalPath(pathname) {
  return (
    pathname.startsWith('/@') ||
    pathname.startsWith('/node_modules/') ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/__vite')
  )
}

function isCacheableStaticAsset(request, pathname) {
  if (isDevInternalPath(pathname)) {
    return false
  }
  if (pathname === '/sw.js' || pathname.startsWith('/api/')) {
    return false
  }
  if (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/_build/') ||
    /\.(?:js|mjs|css|png|jpg|jpeg|svg|ico|woff|woff2|webp)$/i.test(pathname)
  ) {
    return true
  }
  const dest = request.destination
  return (
    dest === 'style' ||
    dest === 'script' ||
    dest === 'image' ||
    dest === 'font'
  )
}

function createOfflineApiResponse(method) {
  const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())
  return new Response(
    JSON.stringify({
      code: 'OFFLINE',
      message: isWrite ? OFFLINE_WRITE_MESSAGE : OFFLINE_READ_MESSAGE,
    }),
    {
      status: 503,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    },
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PRECACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Hapus cache versi lama agar penyimpanan perangkat tetap rapi
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => !key.startsWith(CACHE_VERSION))
          .map((key) => caches.delete(key)),
      )

      // Aktifkan navigation preload jika didukung browser agar navigasi online tetap cepat
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable()
        } catch {
          // Abaikan jika browser membatasi navigation preload
        }
      }

      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting()
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // 1. Permintaan API (GET maupun POST/PUT/PATCH/DELETE):
  //    Selalu langsung ke server (tidak pernah di-cache).
  //    Jika offline, kembalikan respons JSON terstruktur berbahasa Indonesia.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() => createOfflineApiResponse(request.method)),
    )
    return
  }

  // Selain API, hanya tangani permintaan GET
  if (request.method !== 'GET') {
    return
  }

  // 2. Google Fonts: Cache-First agar tipografi tetap konsisten
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) {
          return cached
        }
        try {
          const response = await fetch(request)
          if (response && (response.ok || response.type === 'opaque')) {
            await cache.put(request, response.clone())
            void trimCache(FONT_CACHE, MAX_FONT_ENTRIES)
          }
          return response
        } catch {
          return Response.error()
        }
      }),
    )
    return
  }

  // Abaikan permintaan lintas domain lainnya
  if (url.origin !== self.location.origin) {
    return
  }

  // 3. Navigasi halaman: Network-First (dengan navigationPreload) -> fallback halaman offline ramah
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preloaded = await event.preloadResponse
          if (preloaded) {
            return preloaded
          }
          return await fetch(request)
        } catch {
          const offlinePage = await caches.match('/offline.html')
          if (offlinePage) {
            return offlinePage
          }
          return new Response('Koneksi internet terputus.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        }
      })(),
    )
    return
  }

  // 4. Aset inti yang sudah di-precache (ikon & halaman offline): Cache-First
  if (PRECACHE_URL_SET.has(url.pathname)) {
    event.respondWith(
      caches.open(PRECACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) {
          return cached
        }
        try {
          const response = await fetch(request)
          if (response && response.ok && response.type === 'basic') {
            await cache.put(request, response.clone())
          }
          return response
        } catch {
          return Response.error()
        }
      }),
    )
    return
  }

  // 5. Aset tampilan aplikasi (CSS, JS build, gambar statis): Stale-While-Revalidate
  if (isCacheableStaticAsset(request, url.pathname)) {
    event.respondWith(
      caches.open(RUNTIME_ASSETS_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        const networkPromise = fetch(request)
          .then(async (response) => {
            if (response && response.ok && response.type === 'basic') {
              await cache.put(request, response.clone())
              void trimCache(RUNTIME_ASSETS_CACHE, MAX_RUNTIME_ASSET_ENTRIES)
            }
            return response
          })
          .catch(() => cached || Response.error())

        return cached || networkPromise
      }),
    )
  }
})
