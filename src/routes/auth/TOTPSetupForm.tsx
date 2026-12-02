import { useTranslation } from 'react-i18next'
import { formatTimestamp } from '@/app/format'
import { useEffect, useRef, useState } from 'react'
import { confirmMeTOTPSetup } from '@/api/generated/local-auth/local-auth'
import type { Confirmation } from '@/api/generated/models'
import { runAuthAction } from '@/auth/authActions'
import { useSession } from '@/auth/SessionProvider'
import { isSelected } from '@/auth/sessionContext'
import { useAuthFlow } from '@/auth/useAuthFlow'
import { useSensitiveAction } from '@/auth/useSensitiveAction'
import { InlineConfirmation } from '@/components/auth/InlineConfirmation'
import { LocalTOTPQR } from '@/components/auth/LocalTOTPQR'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTOTPDraft } from './useTOTPDraft'
import { actionFailure, validCode } from './validation'

export function TOTPSetupForm({ onPendingChange }: { onPendingChange?: (pending: boolean) => void }) {
  const { t } = useTranslation('auth')
  const handle = useSession()
  const flow = useAuthFlow(handle)
  const setup = useTOTPDraft(handle.context)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const personal = handle.session.flow.state === 'authenticated'
  const totpEnabled = handle.session.flow.state === 'authenticated' && handle.session.flow.totp_enabled
  const [code, setCode] = useState('')
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [error, setError] = useState('')
  const action = useSensitiveAction(handle.context, 'confirm-totp', async () => {
    const draft = setup.draft
    if (setup.pending || !validCode(code) || !draft || Date.parse(draft.expires_at) <= Date.now()) throw new Error('Expired draft')
    return runAuthAction(handle.context, (options) => confirmMeTOTPSetup({ setup_id: draft.setup_id, code, ...(personal ? { confirmation } : {}) }, options))
  })
  const pending = setup.pending || action.pending
  useEffect(() => { onPendingChange?.(pending); return () => { onPendingChange?.(false) } }, [pending, onPendingChange])
  function reset() { setup.clear(); setCode(''); setConfirmation(undefined); setError('') }
  function failure() { if (mounted.current && isSelected(handle.context)) { setError(actionFailure); setCode(''); setConfirmation(undefined) } }
  function generate() {
    setCode('')
    setConfirmation(undefined)
    setError('')
    void setup.create().catch(failure)
  }
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{personal ? t('totp.title') : t('totp.loginTitle')}</h2>
      {!setup.draft ? <Button type="button" variant="outline" disabled={pending} onClick={generate}>{t('totp.start')}</Button> : null}
      {setup.draft ? (
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault()
          if (pending || !setup.draft || Date.parse(setup.draft.expires_at) <= Date.now() || !validCode(code) || (personal && (!confirmation || (confirmation.kind === 'totp' && !validCode(confirmation.code))))) return
          void action.submit(undefined).then((response) => {
            if (response?.status === 200) flow.acceptIssued(response.data)
            else if (response?.status === 204) flow.requireRelogin()
          }).catch(failure)
        }}>
          <LocalTOTPQR otpauthURI={setup.draft.otpauth_uri} />
          <Button type="button" variant="link" disabled={pending} onClick={generate}>{t('totp.regenerate')}</Button>
          <p>{t('totp.expires', { date: formatTimestamp(setup.draft.expires_at) })}</p>
          <Label className="grid gap-2">
            {t('fields.newSecretCode')}
            <Input disabled={pending} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required value={code} onChange={(event) => { setCode(event.target.value) }} />
          </Label>
          {personal ? (
            <InlineConfirmation totpEnabled={totpEnabled} value={confirmation} onChange={setConfirmation} disabled={pending} />
          ) : null}
          <p className="text-muted-foreground">{t('totp.nextCode')}</p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button className="h-auto min-h-9 whitespace-normal" disabled={pending} type="button" variant="outline" onClick={reset}>{t('totp.close')}</Button>
            <Button className="h-auto min-h-9 whitespace-normal" disabled={pending} type="submit">{t('totp.confirm')}</Button>
          </div>
        </form>
      ) : null}
      {error ? <p role="alert">{t(error)}</p> : null}
    </section>
  )
}
