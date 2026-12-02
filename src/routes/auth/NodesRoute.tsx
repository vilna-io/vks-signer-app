import { useTranslation } from 'react-i18next'
import { logoutSession } from '@/auth/sessionClient'
import { useRef, useState } from 'react'
import { LogOut, Pencil, Trash2 } from 'lucide-react'
import { useConnectionSelection } from '@/auth/SessionProvider'
import { getInitializationError, getSession, replaceConnections, sessionIsUnexpired } from '@/auth/sessionContext'
import type { Connection } from '@/auth/sessionContext'
import { displayNodeAddress, parseNodeAddress } from '@/auth/nodeAddress'
import { NodeIdentity } from '@/components/NodeIdentity'
import { PageHeader } from '@/components/PageHeader'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function NodesRoute({ onSelect, onAdd, onLogout }: { onSelect: (connection: Connection) => void; onAdd: () => void; onLogout?: () => void }) {
  const { t } = useTranslation('auth')
  const { connections } = useConnectionSelection()
  const [editing, setEditing] = useState<Connection>()
  const [removing, setRemoving] = useState<Connection>()
  const [address, setAddress] = useState('')
  const [error, setError] = useState('')
  const trigger = useRef<HTMLElement | null>(null)
  const initializationError = getInitializationError()
  function restoreFocus(event: Event) {
    event.preventDefault()
    if (trigger.current?.isConnected) trigger.current.focus()
    else document.getElementById('new-node-button')?.focus()
  }

  return <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-8">
    <PageHeader title={t('connections.title')} titleId="connections-title" summary={t('connections.summary')} actions={<><Button id="new-node-button" onClick={onAdd}>{t('connections.add')}</Button>{onLogout ? <Button variant="outline" className="h-auto min-h-9 whitespace-normal" onClick={onLogout}>{t('connections.logoutAll')}</Button> : null}</>} />
    {initializationError ? <p role="alert" className="mb-4">{t(initializationError.message)}</p> : null}
    {error && !editing && !removing ? <p role="alert" className="mb-4">{t(error)}</p> : null}
    <Card className="gap-0 overflow-hidden py-0">
      {connections.map((connection) => {
        const address = displayNodeAddress(connection.baseURL)
        const handle = getSession(connection.id)
        const valid = handle && sessionIsUnexpired(handle)
        const status = valid ? handle.session.flow.state === 'authenticated' ? t('status.authenticated') : t('status.completeLogin') : t('status.loginRequired')
        return <div key={connection.id} className="flex items-center gap-1 border-b p-3 last:border-b-0 sm:gap-3">
          <button type="button" className="hover:bg-accent focus-visible:ring-ring min-w-0 flex-1 rounded-md p-2 text-left focus-visible:ring-2 focus-visible:outline-none" onClick={() => { onSelect(connection) }}>
            <NodeIdentity connection={connection} handle={handle}>{({ name, address }) => <>
              <span className="block font-semibold break-words">{name ?? address}</span>
              {name ? <span className="text-muted-foreground mt-1 block text-sm break-all">{address}</span> : null}
            </>}</NodeIdentity>
            <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"><span className="inline-flex items-center gap-2">{valid && handle.session.flow.state === 'authenticated' ? <span className="bg-success size-2 shrink-0 rounded-full" /> : null}{status}</span></span>
          </button>
          <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
            {valid ? <Button size="icon" variant="ghost" aria-label={t('connections.logoutNamed', { node: address })} title={t('connections.logoutNamed', { node: address })} onClick={() => { void logoutSession(handle.context) }}><LogOut /></Button> : null}
            <Button size="icon" variant="ghost" aria-label={t('connections.editNamed', { node: address })} title={t('connections.edit')} onClick={(event) => { trigger.current = event.currentTarget; setEditing(connection); setAddress(address); setError('') }}><Pencil /></Button>
            <Button size="icon" variant="ghost" aria-label={t('connections.removeNamed', { node: address })} title={t('connections.remove')} onClick={(event) => { trigger.current = event.currentTarget; setRemoving(connection); setError('') }}><Trash2 /></Button>
          </div>
        </div>
      })}
    </Card>
    <Sheet open={!!editing} onOpenChange={(open) => { if (!open) setEditing(undefined) }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md" onCloseAutoFocus={restoreFocus}>
        <SheetHeader><SheetTitle>{t('connections.edit')}</SheetTitle><SheetDescription>{t('connections.editHelp')}</SheetDescription></SheetHeader>
        <form className="space-y-4 px-4 pb-6" onSubmit={(event) => {
          event.preventDefault()
          if (!editing) return
          try {
            const baseURL = address === displayNodeAddress(editing.baseURL) ? editing.baseURL : parseNodeAddress(address)
            const next = { ...editing, baseURL }
            replaceConnections(connections.map((item) => item.id === editing.id ? next : item))
            setEditing(undefined)
          } catch (caught) { setError(caught instanceof Error ? caught.message : 'auth:connections.saveFailed') }
        }}>
          <Label className="grid gap-2">{t('fields.nodeAddress')}<Input type="text" inputMode="url" value={address} onChange={(event) => { setAddress(event.target.value) }} required /></Label>
          {error ? <p role="alert">{t(error)}</p> : null}
          <div className="flex justify-end"><Button type="submit">{t('actions.save')}</Button></div>
        </form>
      </SheetContent>
    </Sheet>
    <Dialog open={!!removing} onOpenChange={(open) => { if (!open) setRemoving(undefined) }}>
      <DialogContent onCloseAutoFocus={restoreFocus}>
        <DialogHeader><DialogTitle>{t('connections.removeTitle')}</DialogTitle><DialogDescription className="break-words">{t('connections.removeDescription', { node: removing ? displayNodeAddress(removing.baseURL) : '' })}</DialogDescription></DialogHeader>
        {error ? <p role="alert">{t(error)}</p> : null}
        <div className="flex flex-wrap gap-2"><Button variant="destructive" onClick={() => {
          try { replaceConnections(connections.filter((item) => item.id !== removing?.id)); setRemoving(undefined) }
          catch { setError('auth:connections.removeFailed') }
        }}>{t('connections.remove')}</Button><Button variant="outline" onClick={() => { setRemoving(undefined) }}>{t('actions.cancel')}</Button></div>
      </DialogContent>
    </Dialog>
  </main>
}
