import { useState, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useSession } from '@/auth/SessionProvider'
import { isSelected } from '@/auth/sessionContext'
import { useListRPCSources, replaceRPCSource, deleteRPCSource } from '@/api/generated/settings/settings'
import { successData } from '@/app/apiResponse'
import { MutationNotice } from '@/components/MutationNotice'
import { QueryState } from '@/components/QueryState'
import { SectionTitle } from '@/components/SectionTitle'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// Secrets live only in this mounted draft and the request closure, never mutation variables/cache.
export function RPCSources() {
  const { t } = useTranslation('management')
  const { context } = useSession()
  const queryClient = useQueryClient()
  const query = useListRPCSources({ request: { context } })
  const [editing, setEditing] = useState(false)
  const [chain, setChain] = useState('')
  const [endpoint, setEndpoint] = useState('')
  const [headers, setHeaders] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()
  const [invalid, setInvalid] = useState(false)
  function clear() { setEditing(false); setChain(''); setEndpoint(''); setHeaders(''); setInvalid(false); setError(undefined) }
  async function retireContext() {
    // This client belongs to the captured node session. Cancel before removal
    // so an older in-flight response cannot restore a retired source's facts.
    const queryKey = ['getTransactionContext', context.connectionId, context.sessionInstance]
    await queryClient.cancelQueries({ queryKey })
    queryClient.removeQueries({ queryKey })
  }
  async function save(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault()
    let parsed: Record<string, string> = {}
    try {
      if (!/^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}$/u.test(chain)) throw new Error()
      const url = new URL(endpoint)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error()
      const value: unknown = headers === '' ? {} : JSON.parse(headers)
      if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error()
      for (const [key, entry] of Object.entries(value)) {
        if (typeof entry !== 'string') throw new Error()
        parsed = { ...parsed, [key]: entry }
      }
    } catch { setInvalid(true); return }
    setPending(true); setError(undefined)
    try {
      await replaceRPCSource(chain, { endpoint, headers: parsed }, { context })
      await retireContext()
      clear()
      if (isSelected(context)) await query.refetch()
    } catch (failure) { setError(failure) } finally { setPending(false) }
  }
  async function remove(chainGid: string) {
    setPending(true); setError(undefined)
    try {
      await deleteRPCSource(chainGid, { context })
      await retireContext()
      if (isSelected(context)) await query.refetch()
    }
    catch (failure) { setError(failure) } finally { setPending(false) }
  }
  const items = query.data ? successData(query.data).items : []
  return <section className="mt-6 space-y-4">
    <SectionTitle>{t('rpc.title')}</SectionTitle>
    <p className="text-muted-foreground text-sm">{t('rpc.description')}</p>
    <QueryState isPending={query.isPending} isError={query.isError} error={query.error} errorContext={t('rpc.loadFailed')} isEmpty={items.length === 0} emptyDescription={t('rpc.empty')} />
    {items.map(item => <div key={item.chain_gid} className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"><div className="break-all font-mono text-sm">{item.chain_gid}<br />{item.source_id}</div><div className="flex gap-2"><Button variant="outline" disabled={pending} onClick={() => { clear(); setChain(item.chain_gid); setEditing(true) }}>{t('rpc.replace')}</Button><Button variant="outline" disabled={pending} onClick={() => { void remove(item.chain_gid) }}>{t('rpc.delete')}</Button></div></div>)}
    {!editing ? <Button variant="outline" onClick={() => { clear(); setEditing(true) }}>{t('rpc.add')}</Button> : <form className="grid gap-3" onSubmit={event => { void save(event) }} autoComplete="off">
      <Label htmlFor="rpc-chain">{t('rpc.chain')}</Label><Input id="rpc-chain" value={chain} onChange={event => { setChain(event.target.value) }} required disabled={pending} />
      <Label htmlFor="rpc-endpoint">{t('rpc.endpoint')}</Label><Input id="rpc-endpoint" type="password" autoComplete="new-password" value={endpoint} onChange={event => { setEndpoint(event.target.value) }} required disabled={pending} />
      <Label htmlFor="rpc-headers">{t('rpc.headers')}</Label><Input id="rpc-headers" type="password" autoComplete="new-password" value={headers} onChange={event => { setHeaders(event.target.value) }} disabled={pending} />
      {invalid ? <p role="alert">{t('rpc.invalid')}</p> : null}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={pending} onClick={clear}>{t('rpc.cancel')}</Button><Button disabled={pending} type="submit">{t('rpc.save')}</Button></div>
    </form>}
    <MutationNotice context={t('rpc.saveFailed')} error={error} />
  </section>
}
