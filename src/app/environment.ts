import { normalizeBaseURL } from '@/auth/connectionStorage'

export function initialSignerAPIURL(): string | undefined {
  const value: unknown = import.meta.env.DEV
    ? import.meta.env.VITE_SIGNER_API_URL
    : window.__VKS_SIGNER_CONFIG__?.signerAPIURL
  if (value === undefined) return undefined
  if (typeof value !== 'string') throw new Error('SIGNER_API_URL must be a complete HTTP(S) base URL')
  return normalizeBaseURL(value)
}
