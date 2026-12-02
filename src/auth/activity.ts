import { getCurrentSession } from '@/api/generated/local-auth/local-auth'
import { isLive, isSelected, updateSession } from '@/auth/sessionContext'
import type { RequestContext } from '@/auth/sessionContext'

const marks = new WeakSet<RequestContext>()
export function takeActivity(context: RequestContext): boolean {
  if (!isLive(context) || !isSelected(context) || document.visibilityState !== 'visible') return false
  const marked = marks.has(context)
  marks.delete(context)
  return marked
}
export function attachActivity(context: RequestContext): () => void {
  const mark = (event: Event) => {
    if (event.isTrusted && isSelected(context) && document.visibilityState === 'visible') marks.add(context)
  }
  // Scroll notifications can come from focus/restoration or scrollTo, even
  // when trusted. Mark the causal input instead; capture also sees nested input.
  const events = ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel', 'touchstart', 'touchmove'] as const
  for (const event of events) document.addEventListener(event, mark, { passive: true, capture: true })
  const timer = window.setInterval(() => {
    if (!marks.has(context) || !isSelected(context) || document.visibilityState !== 'visible') return
    void getCurrentSession({ context }).then((response) => {
      if (response.status === 200 && isLive(context)) updateSession(context, response.data.item)
    }).catch(() => { /* The fetcher handles captured-session 401s. */ })
  }, 60_000)
  return () => {
    for (const event of events) document.removeEventListener(event, mark, { capture: true })
    window.clearInterval(timer)
    marks.delete(context)
  }
}
