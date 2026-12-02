import { acceptIssuedSession } from '@/auth/acceptIssuedSession'
import type { SessionIssuedResponse } from '@/api/generated/models'
import { disposeSession, isSelected, requireAccessRelogin } from '@/auth/sessionContext'
import type { SessionHandle } from '@/auth/sessionContext'

export function useAuthFlow(handle: SessionHandle) {
  return {
    acceptIssued(response: SessionIssuedResponse) { acceptIssuedSession(handle.context, response) },
    uncertainActivation() { requireAccessRelogin(handle.context, 'auth:activation.uncertain') },
    requireRelogin() { if (isSelected(handle.context)) disposeSession(handle.context) },
  }
}
