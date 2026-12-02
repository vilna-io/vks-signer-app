import { createContext, useContext } from 'react'

// Populated by AppShell from the authenticated owner/operator status request.
export const OwnSignerContext = createContext<string | undefined>(undefined)

export function useOwnSignerId(): string | undefined {
  return useContext(OwnSignerContext)
}
