import { useTranslation } from 'react-i18next'
import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'

import { copyText, warnClipboardUnavailable } from '@/app/clipboard'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface CopyValueProps {
  className?: string
  hideValue?: boolean
  // The copy button's accessible name when the generic "Copy" is not specific enough.
  label?: string
  value: string
}

// A machine value with a copy button. The tick shows for a second after a
// copy; the clipboard is the only thing written to, never storage.
export function CopyValue({ className, hideValue, label, value }: CopyValueProps) {
  const { t } = useTranslation('common')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => {
      setCopied(false)
    }, 1_000)
    return () => {
      window.clearTimeout(timer)
    }
  }, [copied])

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1 font-mono text-sm break-all', className)}>
      <span className={hideValue ? 'sr-only' : undefined}>{value}</span>
      <Button
        aria-label={label ?? t('clipboard.copy')}
        className={cn('shrink-0', copied ? 'text-success' : 'text-muted-foreground')}
        onClick={() => {
          void copyText(value).then((written) => {
            if (!written) {
              warnClipboardUnavailable()
              return
            }
            setCopied(true)
          })
        }}
        size="icon-xs"
        type="button"
        variant="ghost"
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </span>
  )
}
