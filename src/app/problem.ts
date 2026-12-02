import { SignerAPIError } from '@/api/fetcher'
import type { ProblemFieldsItem } from '@/api/generated/models'

// The signer API answers every failure with an RFC 9457 problem document. The
// networking boundary turns those documents into a thrown SignerAPIError, so
// screens read them back through this module instead of guessing at shapes.
export interface ProblemView {
  status: number
  code: string
  title: string
  detail: string
  fields: ProblemFieldsItem[]
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function fields(value: unknown): ProblemFieldsItem[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return []
    const record = entry as Record<string, unknown>
    const name = text(record.name)
    const reason = text(record.reason)
    if (name === '' && reason === '') return []
    return [{ name, reason }]
  })
}

export function problemView(error: unknown): ProblemView | undefined {
  if (!(error instanceof SignerAPIError)) return undefined

  const body = error.responseBody
  const record = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}

  return {
    status: error.status,
    code: text(record.code),
    title: text(record.title),
    detail: text(record.detail),
    fields: fields(record.fields),
  }
}

// A transport failure — an unreachable API, a refused connection, a CORS
// rejection — never carries a problem document, so it gets one honest sentence
// rather than a fabricated code.
export const transportFailureMessage =
  'common:api.transportFailure'

export function problemHeadline(view: ProblemView): string {
  const title = view.title === '' ? `HTTP ${String(view.status)}` : view.title
  return view.code === '' ? title : `${title} (${view.code})`
}
