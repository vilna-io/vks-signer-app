import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'

import { problemHeadline, problemView, transportFailureMessage } from '@/app/problem'
import { cn } from '@/lib/utils'

export type NoticeTone = 'info' | 'warning' | 'error'

const TONE_CLASSES: Record<NoticeTone, string> = {
  info: 'bg-accent text-foreground',
  warning: 'bg-warning-bg text-warning',
  error: 'bg-danger-bg text-destructive',
}

interface NoticeProps {
  children?: ReactNode
  title: string
  tone: NoticeTone
}

export function Notice({ children, title, tone }: NoticeProps) {
  return (
    <div
      aria-live={tone === 'error' ? undefined : 'polite'}
      className={cn(
        'space-y-1 rounded-xl px-5 py-4 text-base leading-relaxed [&_ul]:list-disc [&_ul]:pl-5',
        TONE_CLASSES[tone],
      )}
      role={tone === 'error' ? 'alert' : undefined}
    >
      <p className="font-bold">{title}</p>
      {children}
    </div>
  )
}

interface ProblemNoticeProps {
  context: string
  error: unknown
}

// Renders the API's own problem document, status, code, title, detail and any
// field reasons, instead of a generic failure sentence, because the manager's
// next action differs per code (a 409 means refresh, a 422 means the local
// precondition is not met, a 404 means the resource is gone).
export function ProblemNotice({ context, error }: ProblemNoticeProps) {
  const { t } = useTranslation('common')
  const view = problemView(error)

  if (!view) {
    return (
      <Notice title={context} tone="error">
        <p>{t(transportFailureMessage)}</p>
      </Notice>
    )
  }

  return (
    <Notice title={context} tone="error">
      <p className="font-mono text-sm">{problemHeadline(view)}</p>
      {view.detail === '' ? null : <p>{view.detail}</p>}
      {view.fields.length === 0 ? null : (
        <ul>
          {view.fields.map((field) => (
            <li key={`${field.name}:${field.reason}`}>
              <code className="font-mono">{field.name}</code> {field.reason}
            </li>
          ))}
        </ul>
      )}
    </Notice>
  )
}
