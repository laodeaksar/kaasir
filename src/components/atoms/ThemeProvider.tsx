import { useCallback, useMemo, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import {
  applyTheme,
  resolveInitialTheme,
  subscribeTheme,
} from '@/lib/theme'
import type { ThemeName } from '@/lib/theme'
import { ThemeContext } from '@/lib/use-theme'

export interface ThemeProviderProps {
  children: ReactNode
}

function getServerThemeSnapshot(): ThemeName {
  return 'light'
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    resolveInitialTheme,
    getServerThemeSnapshot,
  )

  const setTheme = useCallback((next: ThemeName) => {
    applyTheme(next)
  }, [])

  const toggleTheme = useCallback(() => {
    const current = resolveInitialTheme()
    applyTheme(current === 'dark' ? 'light' : 'dark')
  }, [])

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
