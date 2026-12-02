import { useTranslation } from 'react-i18next'
import { QueryClientProvider } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { attachActivity } from '@/auth/activity'
import {
  beginAccess, cancelAccess, disposeSession, enterConnections, finishSelectionCheck, getAccessAttempt,
  getAccessFormGeneration, getConnections, getInitializationError, getSelectedId, getSelectedSession, getSelectionCheck,
  getSession, getSessionRevision, getSessionHandles, logoutAllSessions, replaceConnections,
  startSelectionCheck, subscribeSessions,
} from '@/auth/sessionContext'
import type { Connection, SessionHandle } from '@/auth/sessionContext'
import { displayNodeAddress } from '@/auth/nodeAddress'
import { NodeIdentity } from '@/components/NodeIdentity'
import { Button } from '@/components/ui/button'
import { ProfileLink } from '@/components/ProfileLink'
import { ApplicationFrame } from '@/app/ApplicationFrame'
import { AuthPanel } from '@/components/auth/AuthPanel'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useRouter, useRouterState } from '@tanstack/react-router'
import { classifyNodePath, decodeNodeKey, encodeNodeKey } from '@/auth/nodeRoute'
import { logoutSession, reconcileSession } from '@/auth/sessionClient'
import { NodesRoute } from '@/routes/auth/NodesRoute'
import { LoginRoute } from '@/routes/auth/LoginRoute'
import { ActivationForm } from '@/routes/auth/ActivationForm'
import { TOTPLoginForm } from '@/routes/auth/TOTPLoginForm'
import { TOTPSetupForm } from '@/routes/auth/TOTPSetupForm'

const SessionContext = createContext<SessionHandle | undefined>(undefined)

// eslint-disable-next-line react-refresh/only-export-components -- Public session hooks share the provider context.
export function useSession(): SessionHandle {
  const handle = useContext(SessionContext)
  if (!handle) throw new Error('This screen requires a session')
  return handle
}

// eslint-disable-next-line react-refresh/only-export-components -- Public selection hook belongs to this provider API.
export function useConnectionSelection() {
  const connections = useSyncExternalStore(subscribeSessions, getConnections)
  const selectedId = useSyncExternalStore(subscribeSessions, getSelectedId)
  return { connections, selectedId }
}

function SessionMount({ handle, children }: { handle: SessionHandle; children: ReactNode }) {
  useEffect(() => attachActivity(handle.context), [handle.context])
  useEffect(() => {
    const idleExpiry = Date.parse(handle.session.idle_expires_at)
    if (idleExpiry >= Date.parse(handle.session.expires_at)) return
    const timer = window.setTimeout(() => { void reconcileSession(handle.context) }, Math.max(0, idleExpiry - Date.now()))
    return () => { window.clearTimeout(timer) }
  }, [handle.context, handle.session.expires_at, handle.session.idle_expires_at])
  return <SessionContext.Provider value={handle}><QueryClientProvider client={handle.client}>{children}</QueryClientProvider></SessionContext.Provider>
}

function AccessForm({ handle, target }: { handle?: SessionHandle; target?: Connection }) {
  const { t } = useTranslation('auth')
  const attempt = getAccessAttempt()
  if (!handle || handle.session.flow.state === 'authenticated') return <>{attempt?.message ? <p role="alert">{t(attempt.message)}</p> : null}<LoginRoute connection={attempt?.newTarget ? undefined : attempt?.target ?? target} /></>
  return <SessionMount key={handle.context.sessionInstance} handle={handle}>
    {handle.session.flow.state === 'activation_required' ? <ActivationForm /> : handle.session.flow.state === 'totp_required' ? <TOTPLoginForm /> : <TOTPSetupForm />}
    <p className="text-muted-foreground text-sm">{t('access.closeWarning')}</p>
  </SessionMount>
}

// The check object, rather than only a node ID, fences A → B → A responses.
function verifySelection(connection: Connection) {
  const handle = getSession(connection.id)
  if (!handle || Date.parse(handle.session.expires_at) <= Date.now()) {
    if (handle) disposeSession(handle.context)
    beginAccess(connection)
    return
  }
  const check = startSelectionCheck(handle.context)
  void reconcileSession(handle.context).then((result) => {
    if (!finishSelectionCheck(check, result)) return
    if (result === 'unauthorized') beginAccess(connection, check.previousId)
    else if (result === 'valid') {
      if (getSession(connection.id)?.session.flow.state !== 'authenticated') beginAccess(connection, check.previousId)
    }
  })
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation('auth')
  const router = useRouter()
  useSyncExternalStore(subscribeSessions, getSessionRevision)
  const { connections, selectedId } = useConnectionSelection()
  const handle = getSelectedSession()
  const attempt = getAccessAttempt()
  const check = getSelectionCheck()
  const flowState = handle?.session.flow.state
  const sessionInstance = handle?.context.sessionInstance
  const hasAttempt = !!attempt
  const path = useRouterState({ select: (state) => state.location.pathname })
  const route = classifyNodePath(path)
  const isConnections = route.kind === 'connections'
  const nodeKey = route.kind === 'node' ? route.nodeKey : undefined
  let baseURL: string | undefined
  try { if (nodeKey) baseURL = decodeNodeKey(nodeKey) } catch { /* Invalid links never resolve a target. */ }
  const ephemeral = useMemo<Connection | undefined>(() => baseURL ? { id: crypto.randomUUID(), baseURL } : undefined, [baseURL])
  const target = baseURL ? connections.find((item) => item.baseURL === baseURL) ?? ephemeral : undefined
  const connection = connections.find((item) => item.id === selectedId)
  const [recoveryError, setRecoveryError] = useState('')
  const reconciledTarget = useRef<string | undefined | null>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const focusTitle = useRef<HTMLDivElement>(null)

  function closeAccess() {
    cancelAccess()
    void router.navigate({ to: '/nodes' })
  }
  useEffect(() => {
    if (!target) {
      const destination = isConnections ? undefined : null
      if (reconciledTarget.current !== destination) {
        reconciledTarget.current = destination
        enterConnections()
      }
      return
    }
    const changed = reconciledTarget.current !== target.baseURL
    if (changed) {
      enterConnections()
      reconciledTarget.current = target.baseURL
      verifySelection(target)
    } else if (!getSelectedSession() && !getAccessAttempt()) beginAccess(target)
  }, [target, path, isConnections, sessionInstance, hasAttempt])
  useEffect(() => {
    if (!flowState || flowState === 'authenticated' || !hasAttempt) return
    focusTitle.current?.focus()
  }, [sessionInstance, flowState, hasAttempt])
  useEffect(() => {
    // Background handles remain usable until their absolute deadline, even
    // while the list is visible. No network polling is needed for this clock.
    const expiry = Math.min(...getSessionHandles().map((item) => Date.parse(item.session.expires_at)))
    if (!Number.isFinite(expiry)) return
    const timer = window.setTimeout(() => {
      for (const item of getSessionHandles()) if (Date.parse(item.session.expires_at) <= Date.now()) disposeSession(item.context)
    }, Math.max(0, expiry - Date.now()))
    return () => { window.clearTimeout(timer) }
  })
  function openConnections() {
    enterConnections()
    void router.navigate({ to: '/nodes' })
  }
  const working = !!target && !!handle && handle.context.normalizedBaseURL === baseURL && selectedId === target.id && handle.session.flow.state === 'authenticated' && !attempt && (!check || check.result === 'valid')
  const invalidLink = route.kind === 'node' && !baseURL
  const firstForm = !invalidLink && (!!target && attempt?.target?.id === target.id && !working && check?.result !== 'pending' && check?.result !== 'unavailable' || isConnections && (!connections.length || attempt?.inline))
  const sheetOpen = isConnections && !!attempt && !attempt.inline
  const accessTitle = attempt?.newTarget || !attempt ? t('connections.connectTitle') : t('connections.loginTitle')

  return <ApplicationFrame onLogout={working ? () => {
    void logoutSession(handle.context)
    void router.navigate({ to: '/nodes' })
  } : undefined} onHome={openConnections} controls={<>
    {working && connection ? <NodeIdentity connection={connection} handle={handle} loadStatus>{({ name, address }) => (
      <Button variant="ghost" className="w-full min-w-0 justify-start lg:max-w-56 lg:w-auto" onClick={openConnections} title={address}>
        <span className="bg-success size-2 shrink-0 rounded-full" />
        <span className="truncate">{name ?? address}</span><span className="sr-only">{`: ${t('status.authenticated')}`}</span>
      </Button>
    )}</NodeIdentity> : <Button variant="ghost" className="w-full min-w-0 justify-start lg:max-w-56 lg:w-auto" onClick={openConnections}>{t('connections.title')}</Button>}
  </>} userControl={working ? <ProfileLink login={handle.session.user.login} profileHref={`/nodes/${nodeKey ?? ''}/profile`} onProfileClick={(event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    void router.navigate({ to: '/nodes/$nodeKey/profile', params: { nodeKey: nodeKey ?? '' } })
  }} /> : null}>
    {route.kind === 'other' ? children : invalidLink ? <AuthPanel><p role="alert">{t('connections.invalidLink')}</p><Button onClick={openConnections}>{t('connections.title')}</Button></AuthPanel> : firstForm ? <AuthPanel><h1 className="text-2xl font-semibold">{accessTitle}</h1>{getInitializationError() ? <><p role="alert">{t(getInitializationError()?.message ?? '')}</p><p>{t('connections.corruptHelp')}</p>{recoveryError ? <p role="alert">{t(recoveryError)}</p> : null}<Button onClick={() => { try { replaceConnections([]); setRecoveryError('') } catch { setRecoveryError('auth:connections.saveListFailed') } }}>{t('connections.replaceList')}</Button></> : <AccessForm key={getAccessFormGeneration()} handle={target && handle?.context.normalizedBaseURL !== target.baseURL ? undefined : handle} target={target} />}</AuthPanel> : working ? <SessionMount key={handle.context.sessionInstance} handle={handle}>{children}</SessionMount> : <>
      {connection && !handle && !attempt ? <p role="status" className="mx-auto max-w-4xl px-4 pt-6 break-words">{t('connections.loginToContinue', { node: displayNodeAddress(connection.baseURL) })}</p> : null}
      {target && !attempt && !check ? <p role="status" className="mx-auto max-w-4xl px-4 pt-6">{t('status.checkingProgress')}</p> : null}
      {check?.result === 'pending' ? <p role="status" className="mx-auto max-w-4xl px-4 pt-6">{t('status.checkingProgress')}</p> : check?.result === 'unavailable' ? <div role="status" className="mx-auto max-w-4xl space-y-2 px-4 pt-6"><p>{t('status.offlineSession')}</p><Button variant="outline" onClick={() => { if (connection) verifySelection(connection) }}>{t('actions.retry')}</Button></div> : null}
      {isConnections ? <NodesRoute onLogout={getSessionHandles().length ? () => { logoutAllSessions(); void router.navigate({ to: '/nodes' }) } : undefined} onSelect={(target) => { trigger.current = document.activeElement as HTMLElement; void router.navigate({ to: '/nodes/$nodeKey/transactions', params: { nodeKey: encodeNodeKey(target.baseURL) } }) }} onAdd={() => { trigger.current = document.activeElement as HTMLElement; beginAccess() }} /> : null}
    </>}
    <Sheet open={sheetOpen} onOpenChange={(open) => { if (!open && getAccessAttempt()) closeAccess() }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md" onCloseAutoFocus={(event) => { event.preventDefault(); if (trigger.current?.isConnected) trigger.current.focus(); else document.getElementById('new-node-button')?.focus() }}>
        <SheetHeader><SheetTitle>{accessTitle}</SheetTitle><SheetDescription>{t('access.description')}</SheetDescription></SheetHeader>
        <div ref={focusTitle} tabIndex={-1} className="space-y-4 px-4 pb-6 outline-none"><AccessForm key={getAccessFormGeneration()} handle={target && handle?.context.normalizedBaseURL !== target.baseURL ? undefined : handle} target={target} /></div>
      </SheetContent>
    </Sheet>
  </ApplicationFrame>
}
