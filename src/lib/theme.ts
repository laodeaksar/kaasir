export type ThemeName = 'light' | 'dark'

const THEME_STORAGE_KEY = 'kasiar-theme'
const themeListeners = new Set<() => void>()

export function getStoredTheme(): ThemeName | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : null
  } catch {
    return null
  }
}

export function getSystemTheme(): ThemeName {
  if (typeof window === 'undefined') {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function resolveInitialTheme(): ThemeName {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme')
    if (attr === 'light' || attr === 'dark') {
      return attr
    }
  }
  return getStoredTheme() ?? getSystemTheme()
}

export function applyTheme(theme: ThemeName): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme)
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Abaikan jika penyimpanan browser dibatasi
    }
  }
  for (const listener of themeListeners) {
    listener()
  }
}

export function subscribeTheme(listener: () => void): () => void {
  themeListeners.add(listener)
  if (typeof window === 'undefined') {
    return () => {
      themeListeners.delete(listener)
    }
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      const next = getStoredTheme() ?? getSystemTheme()
      document.documentElement.setAttribute('data-theme', next)
      listener()
    }
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  const handleMedia = () => {
    if (!getStoredTheme()) {
      const next = getSystemTheme()
      document.documentElement.setAttribute('data-theme', next)
      listener()
    }
  }

  window.addEventListener('storage', handleStorage)
  mediaQuery.addEventListener('change', handleMedia)

  return () => {
    themeListeners.delete(listener)
    window.removeEventListener('storage', handleStorage)
    mediaQuery.removeEventListener('change', handleMedia)
  }
}

export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}else if(window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.setAttribute('data-theme','dark');}else{document.documentElement.setAttribute('data-theme','light');}}catch(e){}})();`
