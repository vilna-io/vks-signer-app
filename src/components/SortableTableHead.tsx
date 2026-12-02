import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { TableHead } from '@/components/ui/table'

interface SortableTableHeadProps<TSort extends string> {
  ascending: TSort
  descending: TSort
  sort: TSort
  onSortChange: (sort: TSort) => void
  label: string
  className?: string
}

export function SortableTableHead<TSort extends string>({
  ascending, descending, sort, onSortChange, label, className,
}: SortableTableHeadProps<TSort>) {
  const { t } = useTranslation('common')
  const isAscending = sort === ascending
  const isDescending = sort === descending
  const nextSort = isAscending ? descending : ascending
  const Icon = isAscending ? ArrowUp : isDescending ? ArrowDown : ArrowUpDown

  return (
    <TableHead aria-sort={isAscending ? 'ascending' : isDescending ? 'descending' : 'none'} className={className}>
      <Button
        aria-label={t('list.sortBy', { field: label, direction: t(isAscending ? 'list.descending' : 'list.ascending') })}
        className="-ml-2"
        onClick={() => { onSortChange(nextSort) }}
        size="sm"
        type="button"
        variant="ghost"
      >
        {label}
        <Icon aria-hidden="true" className={isAscending || isDescending ? 'size-4' : 'text-muted-foreground size-4'} />
      </Button>
    </TableHead>
  )
}
