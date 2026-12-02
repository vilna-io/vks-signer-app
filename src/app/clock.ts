import i18n from '@/i18n'
import { useEffect, useState } from 'react'

export type ClockTone = 'muted' | 'warning' | 'danger'

export interface Clock {
  mode: 'none' | 'over' | 'bar' | 'text'
  text: string
  tone: ClockTone
  // Share of the window still open, 0..1; 0 outside `bar` mode.
  fraction: number
}

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000

// Wall-clock time read from an effect, ticking once a second, so rendering
// stays pure and the very first render already carries the real time.
export function useNow(enabled = true): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled) return
    const refresh = window.setTimeout(() => { setNow(Date.now()) }, 0)
    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 1_000)
    return () => {
      window.clearTimeout(refresh)
      window.clearInterval(timer)
    }
  }, [enabled])
  return now
}

// The window's own title for a decision page's `ClockCard`: no window, a
// closed one, or the label naming what this screen is waiting for.
export function windowTitle(clock: Clock, activeLabel: string): string {
  if (clock.mode === 'none') return i18n.t('common:clock.noDeadlineTitle')
  if (clock.mode === 'over') return i18n.t('common:clock.closedTitle')
  return activeLabel
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0')
}

export function remainingText(milliseconds: number): string {
  const totalSeconds = Math.max(Math.floor(milliseconds / 1000), 0)
  if (totalSeconds < 3600) return `${twoDigits(Math.floor(totalSeconds / 60))}:${twoDigits(totalSeconds % 60)}`
  const hours = Math.floor(totalSeconds / 3600)
  if (hours < 24) return i18n.t('common:clock.hoursMinutes', { hours: String(hours), minutes: String(Math.floor((totalSeconds % 3600) / 60)) })
  const days = Math.round(hours / 24)
  return i18n.t('common:clock.days', { count: days })
}

// The window's start is the local `received_at`: the earliest moment this node
// could have acted, and the only one it can vouch for. A window of two hours
// or less shows a bar; a longer one shows text. An unparsable expiry reads as
// no window at all, which is the safe direction: the signer decides regardless.
export function clockOf(receivedAt: string, expiresAt: string | undefined, now: number): Clock {
  const expiresMs = expiresAt === undefined ? Number.NaN : Date.parse(expiresAt)
  if (Number.isNaN(expiresMs)) return { mode: 'none', text: i18n.t('common:clock.noDeadline'), tone: 'muted', fraction: 0 }

  const left = expiresMs - now
  if (left <= 0) return { mode: 'over', text: i18n.t('common:clock.expired'), tone: 'muted', fraction: 0 }

  const receivedMs = Date.parse(receivedAt)
  const spanMs = Number.isNaN(receivedMs) ? 0 : Math.max(expiresMs - receivedMs, 1000)
  const tone: ClockTone = left < 15 * MINUTE_MS ? 'danger' : left < 2 * HOUR_MS ? 'warning' : 'muted'
  const bar = spanMs > 0 && spanMs <= 2 * HOUR_MS
  return {
    mode: bar ? 'bar' : 'text',
    text: remainingText(left),
    tone,
    fraction: bar ? Math.min(Math.max(left / spanMs, 0), 1) : 0,
  }
}
