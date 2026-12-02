import i18n from '@/i18n'
import type { RequestContext } from '@/auth/sessionContext'

// Survives route unmounts, but holds no inputs, responses or credentials.
const pending = new Map<string, Set<string>>()
const listeners = new Set<() => void>()
const createUserKey = 'create-user'

export function subscribeUserActions(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function isCreateUserPending(context: RequestContext): boolean {
  return pending.get(context.sessionInstance)?.has(createUserKey) ?? false
}

export function serializeCreateUserAction<T>(context: RequestContext, execute: () => Promise<T>): Promise<T> {
  return serializeUserAction(context, createUserKey, execute)
}

function emit() { for (const listener of listeners) listener() }

export async function serializeUserAction<T>(context: RequestContext, key: string, execute: () => Promise<T>): Promise<T> {
  const keys = pending.get(context.sessionInstance) ?? new Set<string>()
  if (keys.has(key)) throw new Error(i18n.t('management:users.actionPending'))
  keys.add(key)
  pending.set(context.sessionInstance, keys)
  emit()
  try {
    return await execute()
  } finally {
    keys.delete(key)
    if (keys.size === 0) pending.delete(context.sessionInstance)
    emit()
  }
}

export const uncertainUserAction = 'management:users.uncertain'
