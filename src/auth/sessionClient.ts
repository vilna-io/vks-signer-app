import { QueryClient } from '@tanstack/react-query'
import { SignerAPIError } from '@/api/fetcher'
import { deleteCurrentSession, getCurrentSession } from '@/api/generated/local-auth/local-auth'
import { disposeSession, isLive, logoutLocalSession, updateSession } from '@/auth/sessionContext'
import type { RequestContext } from '@/auth/sessionContext'

export function retrySessionQuery(failureCount: number, error: unknown): boolean {
  return !(error instanceof SignerAPIError && [401, 403].includes(error.status)) && failureCount < 1
}
export function createSessionClient(context: RequestContext): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: (count, error) => isLive(context) && retrySessionQuery(count, error), staleTime: 30_000 },
      mutations: { retry: false, gcTime: 0 },
    },
  })
}
export type SessionProbeResult = 'valid' | 'unauthorized' | 'unavailable' | 'obsolete'
const probes = new Map<string, Promise<SessionProbeResult>>()
// Shared by factor-401 handling and stale idle-deadline reconciliation.
export function reconcileSession(context: RequestContext): Promise<SessionProbeResult> {
  if (!isLive(context)) return Promise.resolve('obsolete')
  const pending = probes.get(context.sessionInstance)
  if (pending) return pending
  const probe = (async (): Promise<SessionProbeResult> => {
    try {
      const response = await getCurrentSession({ context, probe: true })
      if (!isLive(context)) return 'obsolete'
      if (response.status === 200) updateSession(context, response.data.item)
      return 'valid'
    } catch (error) {
      if (!isLive(context)) return 'obsolete'
      if (error instanceof SignerAPIError && error.status === 401) {
        disposeSession(context)
        return 'unauthorized'
      }
      return 'unavailable'
    } finally {
      probes.delete(context.sessionInstance)
    }
  })()
  probes.set(context.sessionInstance, probe)
  return probe
}

export const handleUnauthorized = reconcileSession

export async function revokeSession(context: RequestContext): Promise<void> {
  try { await deleteCurrentSession({ context, secret: true }) }
  catch { /* Best effort: local logout does not depend on server availability. */ }
}

export async function logoutSession(context: RequestContext): Promise<void> {
  const request = revokeSession(context)
  logoutLocalSession(context)
  await request
}
