import { useTranslation } from 'react-i18next'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { deleteUser, invalidateGetUser, invalidateListUsers, resetUserAccess, useGetUser } from '@/api/generated/local-auth/local-auth'
import type { Confirmation, UserCredentialsIssuedResponse } from '@/api/generated/models'
import { successData } from '@/app/apiResponse'
import { formatTimestamp } from '@/app/format'
import { runAuthAction } from '@/auth/authActions'
import { useSession } from '@/auth/SessionProvider'
import { isSelected } from '@/auth/sessionContext'
import { useSensitiveAction } from '@/auth/useSensitiveAction'
import { InlineConfirmation } from '@/components/auth/InlineConfirmation'
import { IssuedCredentialsDialog } from '@/components/auth/IssuedCredentialsDialog'
import { KeyValueList } from '@/components/KeyValueList'
import { PageHeader } from '@/components/PageHeader'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { serializeUserAction, uncertainUserAction } from './userActions'

export function UserRoute() {
  const { userId } = useParams({ from: '/nodes/$nodeKey/users/$userId' })
  return <UserDetail key={userId} userId={userId} />
}

function UserDetail({ userId }: { userId: string }) {
  const { t } = useTranslation('management')
  const { context, session, client } = useSession()
  const query = useGetUser(userId, { request: { context } })
  const user = query.data ? successData(query.data).item : undefined
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [issued, setIssued] = useState<UserCredentialsIssuedResponse>()
  const [message, setMessage] = useState('')
  const allowed = user !== undefined && user.user_id !== session.user.user_id && user.role !== 'owner' && user.status !== 'deleted'
  const action = useSensitiveAction(context, `user:${userId}`, async (input: { kind: 'reset' | 'delete'; confirmation: Confirmation }) =>
    serializeUserAction(context, `user:${userId}`, () => runAuthAction(context, async (options) => {
      if (input.kind === 'reset') return await resetUserAccess(userId, { confirmation: input.confirmation }, options)
      return await deleteUser(userId, { confirmation: input.confirmation }, options)
    })))

  async function handleAction(kind: 'reset' | 'delete') {
    if (!allowed || !confirmation || action.pending) return
    setMessage('')
    try {
      const response = await action.submit({ kind, confirmation })
      if (!response || !isSelected(context)) return
      if (response.status === 200) setIssued(successData(response))
      if (response.status === 204) setMessage('users.deletedNotice')
      void invalidateGetUser(client, userId)
      void invalidateListUsers(client)
    } catch {
      if (isSelected(context)) setMessage(uncertainUserAction)
    } finally {
      if (isSelected(context)) setConfirmation(undefined)
    }
  }

  return (
    <section className="max-w-[816px]">
      <PageHeader title={user?.login ?? t('users.user')} titleId="user-title" back={{ label: t('users.title'), to: '/users' }} />
      <div className="space-y-6">
        <Button variant="outline" disabled={query.isFetching} onClick={() => { void query.refetch() }}>{t('users.refresh')}</Button>
        <QueryState emptyDescription="" error={query.error} errorContext={t('users.userUnavailable')} isEmpty={false} isError={query.isError} isPending={query.isPending} />
        {user ? (
          <Card>
            <CardContent className="space-y-6">
              <KeyValueList entries={[
                { label: 'ID', value: user.user_id },
                { label: t('fields.role'), value: user.role === 'owner' ? t('users.owner') : t('users.operator') },
                { label: t('fields.state'), value: user.status === 'pending' ? t('users.pending') : user.status === 'deleted' ? t('users.deleted') : t('users.active') },
                { label: 'TOTP', value: user.totp_enabled ? t('users.totpEnabled') : t('users.totpNotEnabled') },
                { label: t('fields.created'), value: formatTimestamp(user.created_at) },
                { label: t('fields.updated'), value: formatTimestamp(user.updated_at) },
                ...(user.status === 'pending' && user.activation_expires_at ? [{ label: t('users.activationExpiry'), value: formatTimestamp(user.activation_expires_at) }] : []),
              ]} />
              {allowed ? (
                <form className="max-w-lg space-y-4" onSubmit={(event) => { event.preventDefault(); void handleAction('reset') }}>
                  <p>{t('users.actionDescription')}</p>
                  <InlineConfirmation disabled={action.pending} totpEnabled={session.flow.state === 'authenticated' && session.flow.totp_enabled} value={confirmation} onChange={setConfirmation} />
                  <div className="flex flex-wrap gap-3">
                    <Button disabled={action.pending || !confirmation} type="submit">{action.pending ? t('actions.performing') : t('users.reset')}</Button>
                    <Button disabled={action.pending || !confirmation} type="button" variant="destructive" onClick={() => { void handleAction('delete') }}>{t('users.delete')}</Button>
                  </div>
                </form>
              ) : <p className="text-muted-foreground">{user.status === 'deleted' ? t('users.deletedDescription') : t('users.ownerDescription')}</p>}
              {message ? <p role="status">{t(message)}</p> : null}
            </CardContent>
          </Card>
        ) : null}
        <IssuedCredentialsDialog issued={issued} onClose={() => { setIssued(undefined) }} />
      </div>
    </section>
  )
}
