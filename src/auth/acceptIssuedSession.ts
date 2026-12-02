import type { SessionIssuedResponse } from '@/api/generated/models'
import { getAccessAttempt, installSession, isSelected } from '@/auth/sessionContext'
import type { RequestContext } from '@/auth/sessionContext'
import { classifyNodePath, decodeNodeKey, encodeNodeKey } from '@/auth/nodeRoute'
import { router } from '@/router'

// Only a newly issued, still selected session can choose an entry destination.
// Direct route visits continue through the shell's permission boundary.
export function acceptIssuedSession(context: RequestContext, response: SessionIssuedResponse): void {
  if (!isSelected(context)) return
  // History changes synchronously, before the React gate effect reconciles.
  // A late response must not accept the session or persist its endpoint there.
  const route = classifyNodePath(router.parseLocation(router.history.location).pathname)
  if (route.kind === 'connections') {
    if (!getAccessAttempt()?.fromConnections) return
  } else {
    const key = route.kind === 'node' ? route.nodeKey : undefined
    try { if (!key || decodeNodeKey(key) !== context.normalizedBaseURL) return } catch { return }
  }
  const handle = installSession(context, response)
  if (!isSelected(handle.context) || handle.session.flow.state !== 'authenticated') return
  if (route.kind === 'connections') {
    void router.navigate({ to: '/nodes/$nodeKey/transactions', params: { nodeKey: encodeNodeKey(context.normalizedBaseURL) } })
  }
}
