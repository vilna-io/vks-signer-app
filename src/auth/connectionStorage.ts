import type { Connection } from '@/auth/sessionContext'

const storageKey = 'vks-signer-connections'

export class ConnectionStorageError extends Error {
  constructor() {
    super('auth:connections.corrupt')
    this.name = 'ConnectionStorageError'
  }
}

export function normalizeBaseURL(value: string): string {
  const url = new URL(value.trim())
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username !== '' || url.password !== '' ||
    url.href.includes('?') || url.href.includes('#')
  ) {
    throw new Error('auth:connections.invalidURL')
  }
  return url.href.replace(/\/+$/u, '')
}

function parseConnections(value: unknown): readonly Connection[] {
  if (
    typeof value !== 'object' || value === null ||
    !('version' in value) || (value.version !== 1 && value.version !== 2) ||
    !('connections' in value) || !Array.isArray(value.connections) ||
    Object.keys(value).length !== 2
  ) throw new ConnectionStorageError()
  const version = value.version
  const connections = value.connections.map((item: unknown): Connection => {
    if (
      typeof item !== 'object' || item === null ||
      !('baseURL' in item) || typeof item.baseURL !== 'string' ||
      (version === 1
        ? !('label' in item) || typeof item.label !== 'string' || Object.keys(item).length !== 2
        : Object.keys(item).length !== 1)
    ) throw new ConnectionStorageError()
    return { id: crypto.randomUUID(), baseURL: normalizeBaseURL(item.baseURL) }
  })
  if (new Set(connections.map((item) => item.baseURL)).size !== connections.length) throw new ConnectionStorageError()
  return connections
}

export function loadConnections(initialBaseURL?: string): readonly Connection[] {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === null) {
      return initialBaseURL === undefined ? [] : [{ id: crypto.randomUUID(), baseURL: normalizeBaseURL(initialBaseURL) }]
    }
    const parsed: unknown = JSON.parse(saved)
    const connections = parseConnections(parsed)
    if (typeof parsed === 'object' && parsed !== null && 'version' in parsed && parsed.version === 1) {
      try { saveConnections(connections) }
      catch { /* A failed migration must not hide valid saved addresses. */ }
    }
    return connections
  } catch {
    throw new ConnectionStorageError()
  }
}

export function saveConnections(connections: readonly Connection[]): void {
  const persisted = {
    version: 2,
    connections: connections.map(({ baseURL }) => ({ baseURL: normalizeBaseURL(baseURL) })),
  }
  parseConnections(persisted)
  localStorage.setItem(storageKey, JSON.stringify(persisted))
}
