import type { ReactNode } from 'react'
import { useGetStatus } from '@/api/generated/status/status'
import { successData } from '@/app/apiResponse'
import { displayNodeAddress } from '@/auth/nodeAddress'
import { getSession, sessionIsUnexpired } from '@/auth/sessionContext'
import type { Connection, SessionHandle } from '@/auth/sessionContext'

interface Identity { name?: string; address: string }
interface Props {
  connection: Connection
  handle?: SessionHandle
  loadStatus?: boolean
  children: (identity: Identity) => ReactNode
}

export function NodeIdentity({ connection, handle, loadStatus = false, children }: Props) {
  const address = displayNodeAddress(connection.baseURL)
  if (!handle || getSession(connection.id) !== handle ||
    handle.context.normalizedBaseURL !== connection.baseURL ||
    handle.session.flow.state !== 'authenticated' ||
    !sessionIsUnexpired(handle)) return children({ address })
  return <SessionIdentity key={handle.context.sessionInstance} handle={handle} address={address} loadStatus={loadStatus}>{children}</SessionIdentity>
}

function SessionIdentity({ handle, address, loadStatus, children }: {
  handle: SessionHandle
  address: string
  loadStatus: boolean
  children: Props['children']
}) {
  const status = useGetStatus({ query: { enabled: loadStatus }, request: { context: handle.context } }, handle.client)
  const name = status.isSuccess ? successData(status.data).item.name : undefined
  return children({ name: name?.trim() ? name : undefined, address })
}
