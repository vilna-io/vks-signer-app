import type { Session } from '@/api/generated/models'

export function canAccessOwner(session: Session): boolean {
  return session.flow.state === 'authenticated' && session.user.role === 'owner'
}

export function canAccessWork(session: Session): boolean {
  return session.flow.state === 'authenticated' && ['owner', 'operator'].includes(session.user.role)
}

export function canAccessRoute(session: Session, path: string): boolean {
  if (path === '/__root__' || path === '/nodes/$nodeKey') return canAccessWork(session)
  let normalized: string
  try {
    normalized = decodeURIComponent(path).toLowerCase().replace(/\/+$/u, '') || '/'
  } catch {
    return false
  }
  normalized = normalized.replace(/^\/nodes\/[^/]+/u, '') || '/'
  const ownerPaths = ['/settings', '/users', '/access-policy', '/audit-log']
  const ownerRoute = ownerPaths.some((ownerPath) =>
    normalized === ownerPath || normalized.startsWith(`${ownerPath}/`))
  if (ownerRoute) {
    return canAccessOwner(session)
  }
  return canAccessWork(session)
}
