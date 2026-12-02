import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export interface KeyValueEntry {
  label: string
  monospace?: boolean
  value: ReactNode
}

export function KeyValueList({ entries }: { entries: KeyValueEntry[] }) {
  return (
    <dl className="divide-border divide-y">
      {entries.map((entry) => (
        <div
          className="grid gap-1 py-2.5 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:gap-5"
          key={entry.label}
        >
          <dt className="text-muted-foreground text-sm">{entry.label}</dt>
          <dd className={cn('min-w-0 break-all', entry.monospace ? 'font-mono text-sm' : 'text-base')}>
            {entry.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
