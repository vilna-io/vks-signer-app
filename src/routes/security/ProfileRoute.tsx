import { useTranslation } from 'react-i18next'
import { useEffect, useRef, useState } from 'react'
import { changeMePassword, disableMeTOTP } from '@/api/generated/local-auth/local-auth'
import type { Confirmation } from '@/api/generated/models'
import { runAuthAction } from '@/auth/authActions'
import { useSession } from '@/auth/SessionProvider'
import { isSelected } from '@/auth/sessionContext'
import { useAuthFlow } from '@/auth/useAuthFlow'
import { useSensitiveAction } from '@/auth/useSensitiveAction'
import { InlineConfirmation } from '@/components/auth/InlineConfirmation'
import { PageHeader } from '@/components/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TOTPSetupForm } from '@/routes/auth/TOTPSetupForm'
import { actionFailure, validCode, validPassword } from '@/routes/auth/validation'

export function ProfileRoute() {
  const { t } = useTranslation('management')
  const [pending, setPending] = useState(false)
  return (
    <div className="max-w-lg">
      <PageHeader title={t('profile.title')} titleId="profile-title" />
      <Tabs defaultValue="password">
        <TabsList className="grid w-full grid-cols-2" aria-label={t('profile.settings')}>
          <TabsTrigger value="password" disabled={pending}>{t('profile.password')}</TabsTrigger>
          <TabsTrigger value="otp" disabled={pending}>OTP</TabsTrigger>
        </TabsList>
        <TabsContent value="password"><Card><CardContent><PasswordForm onPendingChange={setPending} /></CardContent></Card></TabsContent>
        <TabsContent value="otp"><Card><CardContent><OTPSettings onPendingChange={setPending} /></CardContent></Card></TabsContent>
      </Tabs>
    </div>
  )
}

function PasswordForm({ onPendingChange }: { onPendingChange: (pending: boolean) => void }) {
  const { t } = useTranslation('management')
  const handle = useSession()
  const flow = useAuthFlow(handle)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [error, setError] = useState('')
  const mounted = useMounted()
  const action = useSensitiveAction(handle.context, 'personal-access', async () => {
    if (!confirmation || (confirmation.kind === 'totp' && !validCode(confirmation.code))) throw new Error('Confirmation required')
    return runAuthAction(handle.context, (options) => changeMePassword({ password, confirmation }, options))
  })
  usePending(action.pending, onPendingChange)
  if (handle.session.flow.state !== 'authenticated') return null
  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      if (!validPassword(password) || action.pending) return
      setError('')
      void action.submit(undefined).then((response) => { if (response?.status === 204) flow.requireRelogin() }).catch(() => { if (mounted.current && isSelected(handle.context)) setError(actionFailure) }).finally(() => { if (mounted.current) { setPassword(''); setConfirmation(undefined) } })
    }}>
      <Label className="grid gap-2">{t('profile.newPassword')}<Input disabled={action.pending} type="password" autoComplete="new-password" value={password} onChange={(event) => { setPassword(event.target.value) }} required /></Label>
      <p className="text-muted-foreground">{t('profile.passwordRules')}</p>
      <InlineConfirmation disabled={action.pending} totpEnabled={handle.session.flow.totp_enabled} value={confirmation} onChange={setConfirmation} />
      <div className="flex justify-end"><Button disabled={action.pending || !validPassword(password)} type="submit">{t('profile.changePassword')}</Button></div>
      {error ? <p role="alert">{t(error)}</p> : null}
    </form>
  )
}

function OTPSettings({ onPendingChange }: { onPendingChange: (pending: boolean) => void }) {
  const { t } = useTranslation('management')
  const handle = useSession()
  const flow = useAuthFlow(handle)
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [error, setError] = useState('')
  const [setupPending, setSetupPending] = useState(false)
  const mounted = useMounted()
  const action = useSensitiveAction(handle.context, 'disable-totp', async () => {
    if (!confirmation || (confirmation.kind === 'totp' && !validCode(confirmation.code))) throw new Error('Confirmation required')
    return runAuthAction(handle.context, (options) => disableMeTOTP({ confirmation }, options))
  })
  usePending(action.pending || setupPending, onPendingChange)
  if (handle.session.flow.state !== 'authenticated') return null
  const current = handle.session.flow
  if (current.totp_policy === 'disabled') return <p>{t('profile.otpDisabled')}</p>
  return (
    <div className="space-y-6">
      <p>{current.totp_enabled ? t('profile.otpEnabled') : t('profile.otpNotEnabled')}</p>
      <fieldset disabled={action.pending}><TOTPSetupForm onPendingChange={setSetupPending} /></fieldset>
      {current.totp_policy === 'required' ? <p className="text-muted-foreground">{t('profile.otpRequired')}</p> : current.totp_enabled ? (
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault()
          if (action.pending || setupPending) return
          setError('')
          void action.submit(undefined).then((response) => { if (response?.status === 204) flow.requireRelogin() }).catch(() => { if (mounted.current && isSelected(handle.context)) setError(actionFailure) }).finally(() => { if (mounted.current) setConfirmation(undefined) })
        }}>
          <h2 className="text-xl font-semibold">{t('profile.disableOTP')}</h2>
          <InlineConfirmation disabled={action.pending || setupPending} totpEnabled={current.totp_enabled} value={confirmation} onChange={setConfirmation} />
          <div className="flex justify-end"><Button variant="outline" disabled={action.pending || setupPending} type="submit">{t('profile.disableOTP')}</Button></div>
          {error ? <p role="alert">{t(error)}</p> : null}
        </form>
      ) : null}
    </div>
  )
}

function usePending(pending: boolean, onPendingChange: (pending: boolean) => void) {
  useEffect(() => { onPendingChange(pending); return () => { onPendingChange(false) } }, [pending, onPendingChange])
}

function useMounted() {
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  return mounted
}
