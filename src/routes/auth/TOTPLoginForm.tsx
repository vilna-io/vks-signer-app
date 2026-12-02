import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { verifyCurrentSessionTOTP } from '@/api/generated/local-auth/local-auth'
import { runAuthAction } from '@/auth/authActions'
import { useSession } from '@/auth/SessionProvider'
import { isSelected } from '@/auth/sessionContext'
import { useAuthFlow } from '@/auth/useAuthFlow'
import { useSensitiveAction } from '@/auth/useSensitiveAction'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { actionFailure, validCode } from './validation'

export function TOTPLoginForm() {
  const { t } = useTranslation('auth')
  const handle = useSession()
  const flow = useAuthFlow(handle)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const action = useSensitiveAction(handle.context, 'verify', async (value: string) => runAuthAction(handle.context, (options) => verifyCurrentSessionTOTP({ code: value }, options)))
  return <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (!validCode(code)) return; void action.submit(code).then((response) => { if (response?.status === 200) flow.acceptIssued(response.data) }).catch(() => { if (isSelected(handle.context)) setError(actionFailure) }).finally(() => { if (isSelected(handle.context)) setCode('') }) }}><h1 className="text-2xl font-semibold">{t('login.confirm')}</h1><Label className="grid gap-2">{t('fields.totpCode')}<Input value={code} onChange={(event) => { setCode(event.target.value) }} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></Label>{error ? <p role="alert">{t(error)}</p> : null}<div className="flex justify-end"><Button disabled={action.pending} type="submit">{t('login.confirmAction')}</Button></div></form>
}
