import { createContext, useContext } from 'react'
import type { ThemeName } from './theme'

export interface ThemeContextValue {
  theme: ThemeName
  setTheme: (next: ThemeName) => void
  toggleTheme: () => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme harus digunakan di dalam ThemeProvider')
  }
  return ctx
}
