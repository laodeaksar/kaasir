import { useCallback, useSyncExternalStore } from 'react'

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: ReadonlyArray<string>
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed'
    platform: string
  }>
  prompt: () => Promise<void>
}

interface PWAInstallSnapshot {
  isInstallable: boolean
  isInstalled: boolean
  isIOS: boolean
}

const SERVER_INSTALL_SNAPSHOT: PWAInstallSnapshot = {
  isInstallable: false,
  isInstalled: false,
  isIOS: false,
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let cachedSnapshot: PWAInstallSnapshot = SERVER_INSTALL_SNAPSHOT
let initialized = false
const installListeners = new Set<() => void>()

function detectStandalone(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  )
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  const ua = window.navigator.userAgent.toLowerCase()
  const isClassicIOS = /iphone|ipad|ipod/.test(ua)
  const isIPadOS =
    window.navigator.platform === 'MacIntel' &&
    window.navigator.maxTouchPoints > 1
  return isClassicIOS || isIPadOS
}

function updateSnapshot(): void {
  const next: PWAInstallSnapshot = {
    isInstallable: deferredPrompt !== null,
    isInstalled: detectStandalone(),
    isIOS: detectIOS(),
  }

  if (
    next.isInstallable === cachedSnapshot.isInstallable &&
    next.isInstalled === cachedSnapshot.isInstalled &&
    next.isIOS === cachedSnapshot.isIOS
  ) {
    return
  }

  cachedSnapshot = next
  for (const listener of installListeners) {
    listener()
  }
}

function subscribeInstallState(listener: () => void): () => void {
  installListeners.add(listener)
  return () => {
    installListeners.delete(listener)
  }
}

function getClientInstallSnapshot(): PWAInstallSnapshot {
  return cachedSnapshot
}

function getServerInstallSnapshot(): PWAInstallSnapshot {
  return SERVER_INSTALL_SNAPSHOT
}

export function initPWA(): () => void {
  if (typeof window === 'undefined') {
    return () => {}
  }

  if (initialized) {
    updateSnapshot()
    return () => {}
  }
  initialized = true
  updateSnapshot()

  const handleBeforeInstallPrompt = (event: Event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    updateSnapshot()
  }

  const handleAppInstalled = () => {
    deferredPrompt = null
    cachedSnapshot = {
      isInstallable: false,
      isInstalled: true,
      isIOS: detectIOS(),
    }
    for (const listener of installListeners) {
      listener()
    }
  }

  const standaloneMedia = window.matchMedia('(display-mode: standalone)')
  const handleDisplayModeChange = () => {
    updateSnapshot()
  }

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  window.addEventListener('appinstalled', handleAppInstalled)
  standaloneMedia.addEventListener('change', handleDisplayModeChange)

  // Daftarkan Service Worker untuk dukungan PWA dan pembaruan otomatis di latar belakang
  let swRegistration: ServiceWorkerRegistration | null = null
  let updateIntervalId: number | null = null

  const checkForUpdate = () => {
    if (swRegistration) {
      void swRegistration.update().catch(() => {
        // Abaikan jika perangkat sedang offline saat mengecek pembaruan
      })
    }
  }

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      checkForUpdate()
    }
  }

  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        swRegistration = registration
        // Cek pembaruan secara berkala setiap 60 menit secara diam-diam
        updateIntervalId = window.setInterval(checkForUpdate, 60 * 60 * 1000)
        document.addEventListener('visibilitychange', handleVisibilityChange)
      })
      .catch(() => {
        // Abaikan jika browser membatasi Service Worker (mis. mode privat tertentu)
      })
  }

  return () => {
    initialized = false
    window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.removeEventListener('appinstalled', handleAppInstalled)
    standaloneMedia.removeEventListener('change', handleDisplayModeChange)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    if (updateIntervalId !== null) {
      window.clearInterval(updateIntervalId)
    }
  }
}

export function usePWAInstall() {
  const snapshot = useSyncExternalStore(
    subscribeInstallState,
    getClientInstallSnapshot,
    getServerInstallSnapshot,
  )

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) {
      return false
    }
    try {
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        deferredPrompt = null
        cachedSnapshot = {
          ...cachedSnapshot,
          isInstallable: false,
          isInstalled: true,
        }
        for (const listener of installListeners) {
          listener()
        }
        return true
      }
      return false
    } catch {
      return false
    }
  }, [])

  return {
    isInstallable: snapshot.isInstallable,
    isInstalled: snapshot.isInstalled,
    isIOS: snapshot.isIOS,
    install,
  }
}

function subscribeOnlineStatus(listener: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {}
  }
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

function getClientOnlineSnapshot(): boolean {
  if (typeof window === 'undefined') {
    return true
  }
  return window.navigator.onLine
}

function getServerOnlineSnapshot(): boolean {
  return true
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnlineStatus,
    getClientOnlineSnapshot,
    getServerOnlineSnapshot,
  )
}
