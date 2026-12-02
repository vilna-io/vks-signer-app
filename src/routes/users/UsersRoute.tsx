import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createUser, invalidateListUsers, useListUsers } from '@/api/generated/local-auth/local-auth'
import type { Confirmation, UserCredentialsIssuedResponse, UserSortParameter } from '@/api/generated/models'
import { successData } from '@/app/apiResponse'
import { liveCollectionOptions } from '@/app/liveCollection'
import { formatTimestamp } from '@/app/format'
import { listLimitOptions, useListParameters } from '@/app/useListParameters'
import { runAuthAction } from '@/auth/authActions'
import { useSession } from '@/auth/SessionProvider'
import { isLive, isSelected } from '@/auth/sessionContext'
import { useSensitiveAction } from '@/auth/useSensitiveAction'
import { InlineConfirmation } from '@/components/auth/InlineConfirmation'
import { IssuedCredentialsContent } from '@/components/auth/IssuedCredentialsContent'
import { SortableTableHead } from '@/components/SortableTableHead'
import { PageHeader } from '@/components/PageHeader'
import { Pager } from '@/components/Pager'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { validLogin } from '@/routes/auth/validation'
import { isCreateUserPending, serializeCreateUserAction, subscribeUserActions, uncertainUserAction } from './userActions'

export function UsersRoute() {
  const { t } = useTranslation('management')
  const { context, session, client } = useSession()
  const parameters = useListParameters<UserSortParameter>('-created_at')
  const query = useListUsers({ limit: parameters.limit, page: parameters.page, sort: parameters.sort }, { request: { context }, query: { ...liveCollectionOptions, refetchOnMount: 'always' } })
  const body = query.data ? successData(query.data) : undefined
  const [open, setOpen] = useState(false)
  const generation = useRef(0)
  useEffect(() => () => { generation.current++ }, [context])
  const [login, setLogin] = useState('')
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [issued, setIssued] = useState<UserCredentialsIssuedResponse>()
  const [error, setError] = useState('')
  const createPending = useSyncExternalStore(subscribeUserActions, () => isCreateUserPending(context))
  const action = useSensitiveAction(context, 'create-user', async (input: { login: string; confirmation: Confirmation }) => {
    try {
      return await serializeCreateUserAction(context, () => runAuthAction(context, (options) => createUser(input, options)))
    } finally {
      // Refresh the captured source even when the closed panel suppresses its response.
      if (isLive(context)) void invalidateListUsers(client)
    }
  })

  function changeOpen(next: boolean) {
    generation.current++
    setLogin('')
    setConfirmation(undefined)
    setIssued(undefined)
    setError('')
    setOpen(next)
  }

  async function handleCreate(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!confirmation || !validLogin(login) || createPending || query.isPending || query.isError || !body) return
    setError('')
    const captured = generation.current
    try {
      const response = await action.submit({ login, confirmation })
      if (!response || captured !== generation.current || !isSelected(context)) return
      setIssued(successData(response))
      setLogin('')
    } catch {
      if (captured === generation.current && isSelected(context)) setError(uncertainUserAction)
    } finally {
      if (captured === generation.current && isSelected(context)) setConfirmation(undefined)
    }
  }

  return (
    <section className="max-w-[1060px]">
      <Sheet open={open} onOpenChange={changeOpen}>
        <PageHeader title={t('users.title')} titleId="users-title" summary={t('users.summary')} actions={<SheetTrigger asChild><Button>{t('users.add')}</Button></SheetTrigger>} />
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{issued ? t('users.issuedTitle') : t('users.add')}</SheetTitle>
            <SheetDescription>{issued ? t('users.issuedDescription') : t('users.createDescription')}</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-4 pb-4">
            {issued ? <IssuedCredentialsContent issued={issued} /> : (
              <form className="space-y-4" onSubmit={(event) => { void handleCreate(event) }}>
                <Label className="grid gap-2">
                  {t('users.operatorLogin')}
                  <Input required autoComplete="off" disabled={createPending} value={login} onChange={(event) => { setLogin(event.target.value) }} />
                </Label>
                <p className="text-muted-foreground text-sm">{t('users.loginRules')}</p>
                <InlineConfirmation disabled={createPending} totpEnabled={session.flow.state === 'authenticated' && session.flow.totp_enabled} value={confirmation} onChange={setConfirmation} />
                <div className="flex justify-end"><Button type="submit" disabled={createPending || query.isPending || query.isError || !body || !confirmation || !validLogin(login)}>{createPending ? t('users.creating') : t('users.create')}</Button></div>
                {error ? <p role="alert">{t(error)}</p> : null}
              </form>
            )}
          </div>
        </SheetContent>
      </Sheet>
      <div className="space-y-6">
        <QueryState emptyDescription={t('users.empty')} error={query.error} errorContext={t('users.unavailable')} isEmpty={body?.items.length === 0} isError={query.isError} isPending={query.isPending} />
        {body ? (
          <Card className="gap-0 overflow-hidden py-0">
            <Table>
              <TableHeader className="bg-secondary">
                <TableRow>
                  <SortableTableHead<UserSortParameter> ascending="login" descending="-login" sort={parameters.sort} onSortChange={parameters.setSort} label={t('fields.login')} />
                  <TableHead>{t('fields.role')}</TableHead>
                  <TableHead>{t('fields.state')}</TableHead>
                  <SortableTableHead<UserSortParameter> ascending="created_at" descending="-created_at" sort={parameters.sort} onSortChange={parameters.setSort} label={t('fields.created')} />
                </TableRow>
              </TableHeader>
              <TableBody>
                {body.items.map((user) => (
                  <TableRow key={user.user_id}>
                    <TableCell><Link className="font-semibold hover:underline" from="/nodes/$nodeKey" to="/nodes/$nodeKey/users/$userId" params={{ userId: user.user_id }}>{user.login}</Link></TableCell>
                    <TableCell>{user.role === 'owner' ? t('users.owner') : t('users.operator')}</TableCell>
                    <TableCell>{user.status === 'pending' ? t('users.pending') : user.status === 'deleted' ? t('users.deleted') : t('users.active')}</TableCell>
                    <TableCell>{formatTimestamp(user.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager limit={parameters.limit} limitOptions={listLimitOptions} onLimitChange={parameters.setLimit} isBusy={query.isPending || query.isPlaceholderData} onPageChange={parameters.setPage} pager={body.pager} />
          </Card>
        ) : null}
      </div>
    </section>
  )
}
