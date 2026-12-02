import { useEffect, useState } from 'react'
import { createMeTOTPSetup } from '@/api/generated/local-auth/local-auth'
import type { TOTPSetup } from '@/api/generated/models'
import { runAuthAction } from '@/auth/authActions'
import type { RequestContext } from '@/auth/sessionContext'
import { useSensitiveAction } from '@/auth/useSensitiveAction'

export function useTOTPDraft(context: RequestContext) {
  const [draft, setDraft] = useState<TOTPSetup>()
  const action = useSensitiveAction(context, 'totp-draft', async () => runAuthAction(context, (options) => createMeTOTPSetup(options)))
  useEffect(() => {
    if (!draft) return
    const timer = window.setTimeout(() => { setDraft(undefined) }, Math.max(0, Date.parse(draft.expires_at) - Date.now()))
    return () => { window.clearTimeout(timer) }
  }, [draft])
  async function create() {
    setDraft(undefined)
    const response = await action.submit(undefined)
    if (response?.status === 201) setDraft(response.data.item)
  }
  return { draft, create, pending: action.pending, clear() { action.clear(); setDraft(undefined) } }
}
