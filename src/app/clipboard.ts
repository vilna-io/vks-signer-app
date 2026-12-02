import { createElement } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

// A clipboard write fails in two different ways, and the DOM types admit only
// one of them: they promise `navigator.clipboard` is always there, while off a
// secure context the property is missing entirely. It is read here through a
// type that says what actually happens, and a missing `writeText` throws inside
// the `try` like any other failure. The caller gets one boolean and never a
// rejected promise.
export async function copyText(text: string): Promise<boolean> {
  const clipboard = (navigator as { clipboard?: Clipboard }).clipboard
  if (!clipboard) return false

  try {
    await clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function ClipboardToastText({ messageKey }: { messageKey: 'clipboard.unavailable' | 'clipboard.manual' }) {
  const { t } = useTranslation('common')
  return t(messageKey)
}

// The one thing to say when the write could not happen: the value is on screen
// and can be copied by hand, so this is a warning and not an error.
export function warnClipboardUnavailable(): void {
  toast.warning(createElement(ClipboardToastText, { messageKey: 'clipboard.unavailable' }), {
    description: createElement(ClipboardToastText, { messageKey: 'clipboard.manual' }),
  })
}
