import { canAccessOwner } from '@/auth/roleAccess'
import { retrySessionQuery } from '@/auth/sessionClient'
import { useSession } from '@/auth/SessionProvider'
import { useGetSettings } from '@/api/generated/settings/settings'
import { successData } from '@/app/apiResponse'
import { problemView } from '@/app/problem'

// A 404 from GET /settings lasts until a name has been written once: a steady
// state, not a transient failure, so it is neither retried nor shown.
export function useNodeSettings() {
  const { context, session } = useSession()
  const query = useGetSettings({ request: { context },
    query: {
      enabled: canAccessOwner(session),
      retry: (failureCount, error) => problemView(error)?.status !== 404 && retrySessionQuery(failureCount, error),
    },
  })
  const stored = query.data ? successData(query.data).item : undefined
  const unavailable = query.isError && problemView(query.error)?.status !== 404

  return { query, stored, unavailable }
}
