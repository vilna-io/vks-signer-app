import { keepPreviousData } from '@tanstack/react-query'

// Native intervals pause in hidden tabs; only mounted collection observers opt in.
// Keep the current table mounted while its list parameters request a new page.
export const liveCollectionOptions = {
  refetchInterval: 1000,
  refetchIntervalInBackground: false,
  placeholderData: keepPreviousData,
} as const
