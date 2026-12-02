import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import type { Pager as PagerEnvelope } from '@/api/generated/models'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'

interface PagerProps {
  limit: number
  limitOptions: readonly number[]
  onLimitChange: (limit: number) => void
  isBusy: boolean
  onPageChange: (page: number) => void
  pager: PagerEnvelope
}

// The envelope's counters are contract int64s the signer's own paging bounds
// keep small — a page count past the safe-integer range is not a list this
// screen could walk anyway. The guard stays fail-closed all the same, and it
// covers the DERIVED values too: an envelope whose page×limit products leave
// the safe range, or whose limit/total/pages make no sense (a zero limit, a
// negative total), is shown verbatim with navigation disabled rather than
// navigating a guess. `JSON.parse` maps a number past 2^53 onto the nearest
// double, so `Number.isSafeInteger` is exactly the question worth asking.
function safePagerNumber(value: number): number | undefined {
  return Number.isSafeInteger(value) ? value : undefined
}

// Paging follows the server's own pager envelope rather than a locally guessed
// page count, so a page the server no longer has cannot be requested.
export function Pager({ isBusy, limit: selectedLimit, limitOptions, onLimitChange, onPageChange, pager }: PagerProps) {
  const { t } = useTranslation('common')
  const page = safePagerNumber(pager.page)
  const totalPages = safePagerNumber(pager.total_pages)
  const total = safePagerNumber(pager.total)
  const limit = safePagerNumber(pager.limit)
  const from = page !== undefined && limit !== undefined ? (page - 1) * limit + 1 : undefined
  const to =
    page !== undefined && limit !== undefined && total !== undefined
      ? Math.min(page * limit, total)
      : undefined
  const navigable =
    page !== undefined &&
    totalPages !== undefined &&
    total !== undefined &&
    limit !== undefined &&
    from !== undefined &&
    to !== undefined &&
    page >= 1 &&
    totalPages >= 1 &&
    page <= totalPages &&
    total >= 0 &&
    limit > 0 &&
    Number.isSafeInteger(from) &&
    Number.isSafeInteger(to)

  // Non-navigability lives HERE once: both buttons and the range fall back
  // to the verbatim digits through these two flags. `navigable` being true
  // implies page/totalPages are defined, so they need no second check here.
  const onFirstPage = !navigable || page <= 1
  const onLastPage = !navigable || page >= totalPages
  const range = !navigable
    ? t('pagination.raw', { page: String(pager.page), pages: String(pager.total_pages), total: String(pager.total) })
    : total === 0
      ? '0'
      : t('pagination.range', { from: String(from), to: String(to), total: String(total) })

  return (
    <nav
      aria-label={t('pagination.navigation')}
      className="bg-secondary text-muted-foreground flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-sm"
    >
      <span className="font-mono text-xs">{range}</span>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span>{t('list.perPage')}</span>
          <Select onValueChange={(value) => { onLimitChange(Number(value)) }} value={String(selectedLimit)}>
            <SelectTrigger aria-label={t('list.perPage')} className="w-20"><SelectValue /></SelectTrigger>
            <SelectContent>
              {limitOptions.map((option) => <SelectItem key={option} value={String(option)}>{String(option)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <span className="flex items-center gap-1.5">
          <Button
            aria-label={t('pagination.previous')}
            disabled={isBusy || onFirstPage}
            onClick={() => {
              if (page !== undefined) onPageChange(page - 1)
            }}
            size="icon-sm"
            type="button"
            variant="outline"
          >
            <ChevronLeft />
          </Button>
          <span aria-live="polite" className="px-1 text-xs">
            {String(pager.page)} / {String(pager.total_pages)}
          </span>
          <Button
            aria-label={t('pagination.next')}
            disabled={isBusy || onLastPage}
            onClick={() => {
              if (page !== undefined) onPageChange(page + 1)
            }}
            size="icon-sm"
            type="button"
            variant="outline"
          >
            <ChevronRight />
          </Button>
        </span>
      </div>
    </nav>
  )
}
