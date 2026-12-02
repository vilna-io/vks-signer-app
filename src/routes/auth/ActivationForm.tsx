import { useTranslation } from 'react-i18next'
import { SignerAPIError } from '@/api/fetcher'
import { formatTimestamp } from '@/app/format'
import { useState } from 'react'
import { activateCurrentSession } from '@/api/generated/local-auth/local-auth'
import { runAuthAction } from '@/auth/authActions'
import { useSession } from '@/auth/SessionProvider'
import { isSelected } from '@/auth/sessionContext'
import { useAuthFlow } from '@/auth/useAuthFlow'
import { useSensitiveAction } from '@/auth/useSensitiveAction'
import { LocalTOTPQR } from '@/components/auth/LocalTOTPQR'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTOTPDraft } from './useTOTPDraft'
import { actionFailure, validCode, validLogin, validPassword } from './validation'

export function ActivationForm() {
  const { t } = useTranslation('auth')
  const handle = useSession()
  const flow = useAuthFlow(handle)
  const [login, setLogin] = useState(handle.session.user.login)
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const setup = useTOTPDraft(handle.context)
  const action = useSensitiveAction(handle.context, 'activate', async () => runAuthAction(handle.context, (options) => activateCurrentSession({ password, ...(canChange ? { login } : {}), ...(handle.session.flow.state === 'activation_required' && handle.session.flow.totp_policy !== 'disabled' && setup.draft ? { totp: { setup_id: setup.draft.setup_id, code } } : {}) }, options)))
  if (handle.session.flow.state !== 'activation_required') return null
  const policy = handle.session.flow.totp_policy
  const canChange = handle.session.user.role === 'owner' && handle.session.flow.can_change_login
  function failure() { if (isSelected(handle.context)) { setError(actionFailure); setPassword(''); setCode('') } }
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      if (!validPassword(password) || !validLogin(login) ||
        (setup.draft && (!validCode(code) || Date.parse(setup.draft.expires_at) <= Date.now())) ||
        (policy === 'required' && !setup.draft)) return
      void action.submit(undefined).then((response) => {
        if (response?.status === 200) flow.acceptIssued(response.data)
      }).catch((caught: unknown) => {
        if (caught instanceof SignerAPIError) failure()
        else if (isSelected(handle.context)) flow.uncertainActivation()
      })
    }}>
      <h1 className="text-2xl font-semibold">{t('activation.title')}</h1>
      <p>{t('activation.expires', { date: formatTimestamp(handle.session.flow.activation_expires_at) })}</p>
      <Label className="grid gap-2">
        {t('fields.login')}
        <Input disabled={!canChange || action.pending} value={login} onChange={(event) => { setLogin(event.target.value) }} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{0,63}" required />
      </Label>
      <Label className="grid gap-2">
        {t('fields.newPassword')}
        <Input disabled={action.pending} autoComplete="new-password" type="password" value={password} onChange={(event) => { setPassword(event.target.value) }} required />
      </Label>
      <p className="text-muted-foreground">{t('fields.passwordHint')}</p>
      {policy !== 'disabled' ? (
        <>
          <Button className="h-auto min-h-9 whitespace-normal" disabled={setup.pending || action.pending} type="button" variant="outline" onClick={() => {
            setCode('')
            void setup.create().catch(failure)
          }}>
            {setup.draft ? t('totp.replace') : t('totp.setup')}
          </Button>
          {setup.draft ? (
            <>
              <LocalTOTPQR otpauthURI={setup.draft.otpauth_uri} />
              <p>{t('totp.expires', { date: formatTimestamp(setup.draft.expires_at) })}</p>
              <Label className="grid gap-2">
                {t('fields.firstTotpCode')}
                <Input value={code} onChange={(event) => { setCode(event.target.value) }} inputMode="numeric" pattern="[0-9]{6}" required />
              </Label>
              {policy === 'optional' ? (
                <Button className="h-auto min-h-9 whitespace-normal" variant="outline" type="button" disabled={action.pending} onClick={() => {
                  setup.clear()
                  setCode('')
                }}>{t('totp.cancel')}</Button>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      {error ? <p role="alert">{t(error)}</p> : null}
      <div className="flex justify-end"><Button className="h-auto min-h-9 whitespace-normal" disabled={action.pending || setup.pending || !validPassword(password) || (policy === 'required' && !setup.draft)} type="submit">{t('activation.submit')}</Button></div>
    </form>
  )
}
