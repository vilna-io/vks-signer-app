import { normalizeBaseURL } from '@/auth/connectionStorage'

export function encodeNodeKey(baseURL: string): string {
  const bytes = new TextEncoder().encode(normalizeBaseURL(baseURL))
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replace(/\+/gu, '-').replace(/\//gu, '_').replace(/=+$/u, '')
}

export function decodeNodeKey(key: string): string {
  if (!/^[A-Za-z0-9_-]+$/u.test(key) || key.length % 4 === 1) throw new Error('Invalid node key')
  const binary = atob(key.replace(/-/gu, '+').replace(/_/gu, '/'))
  const baseURL = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)))
  const normalized = normalizeBaseURL(baseURL)
  if (encodeNodeKey(normalized) !== key) throw new Error('Noncanonical node key')
  return normalized
}

// Static segments follow the router's case-insensitive and trailing-slash
// matching; the portable key itself remains case-sensitive.
export function classifyNodePath(path: string):
  | { kind: 'connections' }
  | { kind: 'node'; nodeKey: string | undefined }
  | { kind: 'other' } {
  if (/^\/nodes\/*$/iu.test(path)) return { kind: 'connections' }
  if (/^\/nodes(?:\/|$)/iu.test(path)) {
    return { kind: 'node', nodeKey: /^\/nodes\/([^/]+)(?:\/|$)/iu.exec(path)?.[1] }
  }
  return { kind: 'other' }
}
