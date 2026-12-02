import { isLive } from '@/auth/sessionContext'
import type { RequestContext } from '@/auth/sessionContext'
import { handleUnauthorized } from '@/auth/sessionClient'
import { takeActivity } from '@/auth/activity'
import { isJSONMediaType } from '@/api/jsonMediaType'

export type SignerRequestInit = RequestInit & {
  context?: RequestContext
  probe?: boolean
  secret?: boolean
}

export class SignerAPIError extends Error {
  readonly status: number
  readonly responseBody: unknown

  constructor(status: number, responseBody: unknown) {
    super(`Signer API request failed with status ${String(status)}`)
    this.name = 'SignerAPIError'
    this.status = status
    this.responseBody = responseBody
  }
}

async function parseResponse(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205 || response.status === 304) return undefined

  const raw = await response.text()
  if (raw === '') return undefined
  if (isJSONMediaType(response.headers.get('content-type'))) {
    try {
      return JSON.parse(raw) as unknown
    } catch (error) {
      if (!response.ok) return raw
      throw error
    }
  }
  return raw
}

export const signerFetch = async <T>(url: string, options: SignerRequestInit): Promise<T> => {
  const { body, headers, context, probe = false, secret = false, ...requestOptions } = options
  if (!context || !isLive(context)) throw new Error('A live captured request context is required')
  if (!url.startsWith('/') || url.startsWith('//') || url.includes('://') || /[#\\]/u.test(url)) throw new Error('Expected a relative signer API path')
  const target = new URL(`${context.normalizedBaseURL}${url}`)
  const base = new URL(context.normalizedBaseURL)
  if (target.origin !== base.origin || !target.pathname.startsWith(`${base.pathname.replace(/\/+$/u, '')}/`)) throw new Error('Request escaped the captured API base URL')

  const requestHeaders = new Headers(headers)
  if (requestHeaders.has('Authorization')) throw new Error('Caller Authorization is forbidden')
  if (context.token !== undefined) requestHeaders.set('Authorization', `Bearer ${context.token}`)
  requestHeaders.delete('X-Signer-Activity')
  if (!probe && context.token !== undefined && takeActivity(context)) requestHeaders.set('X-Signer-Activity', 'active')
  const response = await fetch(target, {
    ...requestOptions,
    body,
    credentials: 'omit',
    redirect: 'error',
    cache: secret ? 'no-store' : requestOptions.cache,
    headers: requestHeaders,
  })
  if (response.status === 401 && !probe && context.token !== undefined) void handleUnauthorized(context)
  const data = await parseResponse(response)

  if (!response.ok) {
    throw new SignerAPIError(response.status, data)
  }
  if (!isLive(context)) throw new Error('Obsolete request context')

  return { data, status: response.status, headers: response.headers } as T
}
