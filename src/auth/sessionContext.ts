import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Session, SessionIssuedResponse } from '@/api/generated/models'
import { initialSignerAPIURL } from '@/app/environment'
import { loadConnections, normalizeBaseURL, saveConnections } from '@/auth/connectionStorage'
import { createSessionClient, revokeSession } from '@/auth/sessionClient'

export type Connection = Readonly<{ id: string; baseURL: string }>
export type RequestContext = Readonly<{
  connectionId: string
  normalizedBaseURL: string
  sessionInstance: string
  token?: string
}>
export type SessionHandle = Readonly<{ context: RequestContext; session: Session; client: QueryClient }>

const handles = new Map<string, SessionHandle>()
const attempts = new Map<string, RequestContext>()
export type AccessAttempt = Readonly<{ target?: Connection; previousId?: string; inline: boolean; newTarget: boolean; fromConnections: boolean; message?: string }>
export type SelectionCheck = Readonly<{ context: RequestContext; previousId?: string; result: 'pending' | 'valid' | 'unauthorized' | 'unavailable' }>
let accessFormGeneration = 0
let accessAttempt: AccessAttempt | undefined
let selectionCheck: SelectionCheck | undefined
const listeners = new Set<() => void>()
let connections: readonly Connection[] = []
let selectedId: string | undefined
let initializationError: Error | undefined
try {
  connections = loadConnections(initialSignerAPIURL())
} catch (error) {
  initializationError = error instanceof Error ? error : new Error('auth:connections.loadFailed')
}

export function subscribeSessions(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
let revision = 0
export function getSessionRevision() { return revision }
let notificationContext: RequestContext | undefined
function emit() {
  const context = getSelectedSession()?.context
  if (context !== notificationContext) {
    // Sonner's global store survives route and session component unmounts.
    toast.dismiss()
    notificationContext = context
  }
  revision += 1
  for (const listener of listeners) listener()
}
export function getConnections() { return connections }
export function getSelectedId() { return selectedId }
export function getAccessFormGeneration() { return accessFormGeneration }
export function getAccessAttempt() { return accessAttempt }
export function getSelectionCheck() { return selectionCheck }
export function getSession(connectionId: string) { return handles.get(connectionId) }
export function getSessionHandles() { return [...handles.values()] }
export function getInitializationError() { return initializationError }
export function getSelectedSession() { return selectedId === undefined ? undefined : handles.get(selectedId) }

export function replaceConnections(next: readonly Connection[]): void {
  const normalized = next.map((connection) => ({ ...connection, baseURL: normalizeBaseURL(connection.baseURL) }))
  saveConnections(normalized)
  for (const connection of connections) {
    if (!normalized.some((item) => item.id === connection.id && item.baseURL === connection.baseURL)) {
      const handle = handles.get(connection.id)
      if (handle) { void revokeSession(handle.context); dropContext(handle.context) }
      attempts.delete(connection.id)
      if (selectionCheck?.context.connectionId === connection.id) selectionCheck = undefined
      if (accessAttempt?.target?.id === connection.id) abandonAccess()
    }
  }
  connections = normalized
  initializationError = undefined
  if (!connections.some((connection) => connection.id === selectedId)) selectedId = undefined
  emit()
}

export function createAnonymousContext(connection: Connection): RequestContext {
  if (accessAttempt?.target !== connection) throw new Error('Unknown access target')
  const context = Object.freeze({
    connectionId: connection.id,
    normalizedBaseURL: connection.baseURL,
    sessionInstance: crypto.randomUUID(),
  })
  attempts.clear()
  attempts.set(connection.id, context)
  return context
}

export function installSession(context: RequestContext, issued: SessionIssuedResponse): SessionHandle {
  if (!isSelected(context)) throw new Error('Obsolete login attempt')
  if (accessAttempt?.target?.id === context.connectionId && !connections.some((item) => item.id === context.connectionId)) {
    // Storage must succeed before accepting the bearer, without an async gap.
    saveConnections([...connections, accessAttempt.target])
    connections = [...connections, accessAttempt.target]
    initializationError = undefined
  }
  attempts.delete(context.connectionId)
  const previous = handles.get(context.connectionId)
  if (previous) dropContext(previous.context)
  const authenticated = Object.freeze({
    connectionId: context.connectionId,
    normalizedBaseURL: context.normalizedBaseURL,
    sessionInstance: crypto.randomUUID(),
    token: issued.item.token,
  })
  const handle = Object.freeze({
    context: authenticated,
    session: issued.item.session,
    client: createSessionClient(authenticated),
  })
  handles.set(context.connectionId, handle)
  selectionCheck = undefined
  if (issued.item.session.flow.state === 'authenticated') accessAttempt = undefined
  else if (accessAttempt) accessAttempt = Object.freeze({ ...accessAttempt, newTarget: false })
  emit()
  return handle
}

export function isLive(context: RequestContext): boolean {
  return handles.get(context.connectionId)?.context === context || attempts.get(context.connectionId) === context
}
export function isSelected(context: RequestContext): boolean { return isLive(context) && selectedId === context.connectionId }
function dropContext(context: RequestContext): void {
  const handle = handles.get(context.connectionId)
  if (handle?.context === context) {
    handles.delete(context.connectionId)
    void handle.client.cancelQueries()
    handle.client.clear()
  }
  if (attempts.get(context.connectionId) === context) attempts.delete(context.connectionId)
}
export function disposeSession(context: RequestContext): void {
  dropContext(context)
  emit()
}
export function updateSession(context: RequestContext, session: Session): void {
  const handle = handles.get(context.connectionId)
  if (handle?.context !== context) return
  handles.set(context.connectionId, Object.freeze({ ...handle, session }))
  emit()
}


export function beginAccess(target?: Connection, previousId?: string): void {
  abandonAccess()
  previousId ??= selectedId
  accessAttempt = Object.freeze({ target, previousId, inline: connections.length === 0, newTarget: !target, fromConnections: !target })
  selectionCheck = undefined
  selectedId = target?.id
  emit()
}
export function setAccessTarget(target: Connection): void {
  if (!accessAttempt) throw new Error('No access attempt')
  const previousTarget = accessAttempt.target
  if (previousTarget && connections.some((item) => item.id === previousTarget.id)) throw new Error('Access target already saved')
  attempts.clear()
  accessAttempt = Object.freeze({ ...accessAttempt, target })
  selectedId = target.id
  emit()
}
function abandonAccess(): string | undefined {
  const attempt = accessAttempt
  if (!attempt) return selectedId
  accessFormGeneration += 1
  const context = attempt.target ? handles.get(attempt.target.id)?.context : undefined
  // Start DELETE while the captured limited context is still live.
  if (context && handles.get(context.connectionId)?.session.flow.state !== 'authenticated') {
    void revokeSession(context)
    dropContext(context)
  }
  attempts.clear()
  accessAttempt = undefined
  selectionCheck = undefined
  selectedId = connections.some((item) => item.id === attempt.previousId) ? attempt.previousId : undefined
  return selectedId
}
export function enterConnections(): void {
  abandonAccess()
  selectedId = undefined
  selectionCheck = undefined
  emit()
}
export function logoutLocalSession(context: RequestContext): void {
  const ownsSelection = isSelected(context)
  if (selectionCheck?.context === context) selectionCheck = undefined
  if (ownsSelection) {
    selectedId = undefined
    if (accessAttempt?.target?.id === context.connectionId) {
      accessFormGeneration += 1
      accessAttempt = undefined
    }
  }
  dropContext(context)
  emit()
}
export function cancelAccess(): string | undefined {
  const previousId = abandonAccess()
  emit()
  return previousId
}
export function startSelectionCheck(context: RequestContext): SelectionCheck {
  const previousId = selectedId
  selectedId = context.connectionId
  const check = Object.freeze({ context, previousId, result: 'pending' as const })
  selectionCheck = check
  emit()
  return check
}
export function finishSelectionCheck(check: SelectionCheck, result: 'valid' | 'unauthorized' | 'unavailable' | 'obsolete'): boolean {
  if (selectionCheck !== check || selectedId !== check.context.connectionId || result === 'obsolete') return false
  selectionCheck = Object.freeze({ ...check, result })
  emit()
  return true
}
export function logoutAllSessions(): void {
  accessFormGeneration += 1
  for (const handle of [...handles.values()]) {
    void revokeSession(handle.context)
    dropContext(handle.context)
  }
  attempts.clear()
  accessAttempt = undefined
  selectionCheck = undefined
  selectedId = undefined
  emit()
}

export function requireAccessRelogin(context: RequestContext, message: string): void {
  if (!isSelected(context)) return
  dropContext(context)
  const target = connections.find((item) => item.id === context.connectionId)
  if (target) accessAttempt = Object.freeze({ target, previousId: accessAttempt?.previousId, inline: accessAttempt?.inline ?? false, newTarget: false, fromConnections: accessAttempt?.fromConnections ?? false, message })
  selectionCheck = undefined
  emit()
}

export function sessionIsUnexpired(handle: SessionHandle): boolean {
  return Date.parse(handle.session.expires_at) > Date.now()
}
