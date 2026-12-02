import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import type { Clock, ClockTone } from '@/app/clock'
import { cn } from '@/lib/utils'

const TEXT_TONE: Record<ClockTone, string> = {
  muted: 'text-muted-foreground',
  warning: 'text-warning',
  danger: 'text-destructive',
}

const FILL_TONE: Record<ClockTone, string> = {
  muted: 'bg-muted-foreground',
  warning: 'bg-warning',
  danger: 'bg-destructive',
}

function deadlineLabel(clock: Clock): string {
  if (clock.mode === 'none') return i18n.t('common:clock.noDeadlineLabel')
  if (clock.mode === 'over') return i18n.t('common:clock.closedLabel')
  return i18n.t('common:clock.remaining')
}

// The draining bar shared by the inline and card forms of the countdown.
function ProgressBar({ fraction, tone }: { fraction: number; tone: ClockTone }) {
  return (
    <span className="bg-border block h-1 overflow-hidden rounded-full">
      <span
        className={cn('block h-1 rounded-full transition-[width] duration-1000 ease-linear', FILL_TONE[tone])}
        style={{ width: `${(fraction * 100).toFixed(1)}%` }}
      />
    </span>
  )
}

// The compact form for a list row: label, time left and, for a short window,
// a draining bar underneath.
export function CountdownInline({ clock }: { clock: Clock }) {
  useTranslation('common')
  return (
    <span className="flex min-w-0 flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-muted-foreground text-xs tracking-wide uppercase">{deadlineLabel(clock)}</span>
        <span className={cn('text-sm font-semibold whitespace-nowrap', TEXT_TONE[clock.tone], clock.mode === 'bar' && 'font-mono')}>
          {clock.text}
        </span>
      </span>
      {clock.mode === 'bar' ? <ProgressBar fraction={clock.fraction} tone={clock.tone} /> : null}
    </span>
  )
}

interface ClockCardProps {
  clock: Clock
  note: string
  title: string
}

// The window card on a decision page: the time left in large type, tinted by
// urgency, with the bar for a short window and a note naming the timestamps.
export function ClockCard({ clock, note, title }: ClockCardProps) {
  useTranslation('common')
  const tinted = clock.mode === 'bar'
  return (
    <div
      className={cn(
        'mb-4 flex flex-col gap-2.5 rounded-xl px-5 py-4',
        tinted ? (clock.tone === 'danger' ? 'bg-danger-bg' : 'bg-warning-bg') : 'bg-secondary',
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-muted-foreground text-xs font-bold tracking-wide uppercase">{title}</span>
        <span
          className={cn(
            'font-bold',
            TEXT_TONE[clock.tone],
            clock.mode === 'bar' ? 'font-mono text-3xl' : clock.mode === 'text' ? 'text-2xl' : 'text-base font-medium',
          )}
        >
          {clock.text}
        </span>
      </div>
      {clock.mode === 'bar' ? <ProgressBar fraction={clock.fraction} tone={clock.tone} /> : null}
      <div className="text-muted-foreground text-sm">{note}</div>
    </div>
  )
}
