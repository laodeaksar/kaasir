import { redirect } from '@tanstack/react-router'
import type { ActiveSession } from '@/server/auth'

export interface GuardContext {
  session: ActiveSession | null
}

export function requireSession(context: GuardContext): ActiveSession {
  if (!context.session) {
    throw redirect({ to: '/login' })
  }
  return context.session
}

export function requireAdminRole(context: GuardContext): ActiveSession {
  const session = requireSession(context)
  if (session.user.role !== 'admin') {
    throw redirect({ to: '/' })
  }
  return session
}
