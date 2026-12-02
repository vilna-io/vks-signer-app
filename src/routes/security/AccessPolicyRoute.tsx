import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { invalidateGetAuthSettings, updateAuthSettings, useGetAuthSettings } from '@/api/generated/local-auth/local-auth'
import type { Confirmation, TOTPPolicy } from '@/api/generated/models'
import { successData } from '@/app/apiResponse'
import { runAuthAction } from '@/auth/authActions'
import { useSession } from '@/auth/SessionProvider'
import { isSelected } from '@/auth/sessionContext'
import { reconcileSession } from '@/auth/sessionClient'
import { useSensitiveAction } from '@/auth/useSensitiveAction'
import { InlineConfirmation } from '@/components/auth/InlineConfirmation'
import { PageHeader } from '@/components/PageHeader'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function AccessPolicyRoute() {
  const { t } = useTranslation('management')
  const { context, session, client } = useSession()
  const query = useGetAuthSettings({ request: { context } })
  const policy = query.data ? successData(query.data).item.totp_policy : undefined
  const [selected, setSelected] = useState<TOTPPolicy>()
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [message, setMessage] = useState('')
  const choice = selected ?? policy
  const changed = choice !== undefined && policy !== undefined && choice !== policy
  const totpEnabled = session.flow.state === 'authenticated' && session.flow.totp_enabled
  const needsEnrollment = choice === 'required' && !totpEnabled
  const action = useSensitiveAction(context, 'auth-policy', async (input: { totp_policy: TOTPPolicy; confirmation: Confirmation }) =>
    runAuthAction(context, (options) => updateAuthSettings(input, options)))

  function handlePolicyChange(value: string) {
    if (value !== 'disabled' && value !== 'optional' && value !== 'required') return
    setSelected(value)
    setConfirmation(undefined)
    setMessage('')
  }

  async function handleSave(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!changed || !confirmation || needsEnrollment || action.pending) return
    setMessage('')
    try {
      const response = await action.submit({ totp_policy: choice, confirmation })
      if (!response || !isSelected(context)) return
      setSelected(successData(response).item.totp_policy)
      setMessage('policy.saved')
      // A successful response can already have revoked this owner's bearer.
      // Reconcile once with this captured context, without activity or replay.
      await reconcileSession(context)
      if (isSelected(context)) void invalidateGetAuthSettings(client)
    } catch {
      if (isSelected(context)) setMessage('policy.uncertain')
    } finally {
      if (isSelected(context)) setConfirmation(undefined)
    }
  }

  return (
    <section className="max-w-[816px]">
      <PageHeader title={t('policy.title')} titleId="auth-settings-title" summary={t('policy.summary')} />
      <div className="space-y-6">
        <QueryState emptyDescription="" error={query.error} errorContext={t('policy.unavailable')} isEmpty={false} isError={query.isError} isPending={query.isPending} />
        {policy ? (
          <Card>
            <CardContent>
              <form className="max-w-lg space-y-4" onSubmit={(event) => { void handleSave(event) }}>
                <Label htmlFor="totp-policy">{t('policy.nodeTOTP')}</Label>
                <Select value={choice} onValueChange={handlePolicyChange} disabled={action.pending}>
                  <SelectTrigger id="totp-policy"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="disabled">{t('policy.disabled')}</SelectItem>
                    <SelectItem value="optional">{t('policy.optional')}</SelectItem>
                    <SelectItem value="required">{t('policy.required')}</SelectItem>
                  </SelectContent>
                </Select>
                {changed ? (
                  <>
                    <p>{choice === 'disabled' ? t('policy.disableWarning') : choice === 'required' ? t('policy.requiredWarning') : t('policy.optionalWarning')}</p>
                    {needsEnrollment ? (
                      <p role="alert">
                        {policy === 'disabled'
                          ? t('policy.enrollFromDisabled')
                          : t('policy.enrollFirst')}
                      </p>
                    ) : (
                      <InlineConfirmation disabled={action.pending} totpEnabled={totpEnabled} value={confirmation} onChange={setConfirmation} />
                    )}
                  </>
                ) : <p className="text-muted-foreground">{t('policy.unchanged')}</p>}
                <div className="flex justify-end"><Button type="submit" disabled={!changed || !confirmation || needsEnrollment || action.pending}>{action.pending ? t('actions.saving') : t('policy.change')}</Button></div>
                {message ? <p role="status">{t(message)}</p> : null}
              </form>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </section>
  )
}
