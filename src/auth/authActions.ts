import type { SignerRequestInit } from '@/api/fetcher'
import { isSelected } from '@/auth/sessionContext'
import type { RequestContext } from '@/auth/sessionContext'

export async function runAuthAction<T>(context: RequestContext, action: (options: SignerRequestInit) => Promise<T>): Promise<T> {
  if (!isSelected(context)) throw new Error('Obsolete action')
  const result = await action({ context, secret: true })
  if (!isSelected(context)) throw new Error('Obsolete action')
  return result
}
