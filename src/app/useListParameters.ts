import { useState } from 'react'

export const listLimitOptions = [10, 20, 50] as const

export interface ListParameters<TSort extends string> {
  limit: number
  page: number
  setLimit: (limit: number) => void
  setPage: (page: number) => void
  setSort: (sort: TSort) => void
  sort: TSort
}

// Changing the ordering or the page size restarts at page one: keeping the old
// page number would ask the server for a page that no longer means the same
// thing, and the pager it answers with would disagree with the screen.
export function useListParameters<TSort extends string>(
  initialSort: TSort,
  initialLimit = 20,
): ListParameters<TSort> {
  const [limit, setLimitValue] = useState(initialLimit)
  const [page, setPage] = useState(1)
  const [sort, setSortValue] = useState<TSort>(initialSort)

  return {
    limit,
    page,
    setLimit: (value: number) => {
      setLimitValue(value)
      setPage(1)
    },
    setPage,
    setSort: (value: TSort) => {
      setSortValue(value)
      setPage(1)
    },
    sort,
  }
}
