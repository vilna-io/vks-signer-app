import { useTranslation } from 'react-i18next'
import { useRef, useState } from 'react'
import { createSession } from '@/api/generated/local-auth/local-auth'
import { acceptIssuedSession } from '@/auth/acceptIssuedSession'
import { runAuthAction } from '@/auth/authActions'
import { parseNodeAddress, displayNodeAddress } from '@/auth/nodeAddress'
import { beginAccess, createAnonymousContext, getAccessAttempt, getConnections, isSelected, setAccessTarget } from '@/auth/sessionContext'
import type { Connection } from '@/auth/sessionContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { validLogin } from './validation'

export function LoginRoute({ connection }: { connection?: Connection }) {
  const { t } = useTranslation('auth')
  const [address, setAddress] = useState('')
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)

  return <form className="space-y-4" onSubmit={(event) => {
    event.preventDefault()
    if (busy.current || !validLogin(login) || !password) return
    let target: Connection
    try {
      if (!getAccessAttempt()) beginAccess(connection)
      if (connection) target = connection
      else {
        const baseURL = parseNodeAddress(address)
        if (getConnections().some((item) => item.baseURL === baseURL)) throw new Error('auth:connections.duplicate')
        target = { id: crypto.randomUUID(), baseURL }
        setAccessTarget(target)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'auth:connections.checkAddress')
      return
    }
    busy.current = true
    setPending(true)
    setError('')
    const context = createAnonymousContext(target)
    void runAuthAction(context, (options) => createSession({ login, password }, options)).then((response) => {
      if (response.status === 201) {
        try { acceptIssuedSession(context, response.data) }
        catch { setError('auth:connections.saveLoginFailed') }
      }
    }).catch(() => {
      if (isSelected(context)) setError('auth:login.failed')
    }).finally(() => {
      busy.current = false
      if (isSelected(context)) { setPassword(''); setPending(false) }
    })
  }}>
    {connection ? <Label className="grid gap-2">{t('fields.nodeAddress')}<Input value={displayNodeAddress(connection.baseURL)} disabled /></Label> : <>
      <Label className="grid gap-2">{t('fields.nodeAddress')}<Input autoFocus type="text" inputMode="url" autoComplete="url" value={address} onChange={(event) => { setAddress(event.target.value) }} placeholder="signer.example" required aria-describedby="node-address-help" disabled={pending} /></Label>
      <p id="node-address-help" className="text-muted-foreground text-sm">{t('fields.addressHint')}</p>
    </>}
    <Label className="grid gap-2">{t('fields.login')}<Input autoFocus={!!connection} autoComplete="username" value={login} onChange={(event) => { setLogin(event.target.value) }} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{0,63}" required disabled={pending} /></Label>
    <Label className="grid gap-2">{t('fields.password')}<Input autoComplete="current-password" type="password" value={password} onChange={(event) => { setPassword(event.target.value) }} required disabled={pending} /></Label>
    {error ? <p role="alert">{t(error)}</p> : null}
    <div className="flex justify-end"><Button disabled={pending} type="submit">{connection ? t('login.submit') : t('login.connect')}</Button></div>
  </form>
}
