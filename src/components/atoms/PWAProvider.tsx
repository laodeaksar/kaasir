import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { initPWA } from '@/lib/pwa'

export interface PWAProviderProps {
  children: ReactNode
}

export function PWAProvider({ children }: PWAProviderProps) {
  useEffect(() => {
    return initPWA()
  }, [])

  return <>{children}</>
}
