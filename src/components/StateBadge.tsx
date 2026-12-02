import type { BadgeTone } from '@/app/tone'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-secondary text-muted-foreground',
  positive: 'bg-success-bg text-success',
  negative: 'bg-danger-bg text-destructive',
  pending: 'bg-warning-bg text-warning',
  running: 'bg-accent text-brand',
}

// A dumb badge: the caller decides the label. State screens pass the
// glossary's Russian captions (see `format.ts`); the raw wire values stay on
// the monospace identifier fields.
export function StateBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  return (
    <Badge className={cn('border-transparent tracking-wide uppercase', TONE_CLASSES[tone])} variant="outline">
      {label}
    </Badge>
  )
}
