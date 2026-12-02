import { createContext, useContext } from 'react'

export interface ReconcileSheetValue {
  open: (accountId?: string) => void
}

// The context alone lives here, away from the provider's JSX: a module that
// exports both a component and a hook is not a valid hot-reload boundary.
export const ReconcileSheetContext = createContext<ReconcileSheetValue | undefined>(undefined)

export function useReconcileSheet(): ReconcileSheetValue {
  const value = useContext(ReconcileSheetContext)
  if (!value) throw new Error('useReconcileSheet must be used inside ReconcileSheetProvider')
  return value
}
