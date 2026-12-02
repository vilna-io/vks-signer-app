import type { ReactNode } from 'react'

export function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="text-muted-foreground text-sm">{label}</span>
      <span className="min-w-0 text-base">{value}</span>
    </span>
  )
}
