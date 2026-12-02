import { useTranslation } from 'react-i18next'
import { useEffect, useRef, useState } from 'react'
import { copyText, warnClipboardUnavailable } from '@/app/clipboard'
import { QRCodeSVG } from 'qrcode.react'

export function LocalTOTPQR({ otpauthURI }: { otpauthURI: string }) {
  const { t } = useTranslation('auth')
  const [copied, setCopied] = useState('')
  const generation = useRef(0)
  useEffect(() => {
    const captured = generation.current + 1
    generation.current = captured
    return () => { generation.current = captured + 1 }
  }, [otpauthURI])
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => { setCopied('') }, 1000)
    return () => { window.clearTimeout(timer) }
  }, [copied])
  const secret = new URL(otpauthURI).searchParams.get('secret')
  return (
    <div className="space-y-3">
      <div className="w-fit bg-white p-4"><QRCodeSVG value={otpauthURI} size={192} /></div>
      <p>{t('totp.qrHint')}</p>
      <button type="button" aria-label={t('totp.copySecret')} className="block max-w-full rounded-sm text-left focus-visible:ring-2 focus-visible:ring-ring" onClick={() => {
        if (!secret) return
        const captured = generation.current
        void copyText(secret).then((written) => {
          if (captured !== generation.current) return
          if (written) setCopied(otpauthURI)
          else warnClipboardUnavailable()
        })
      }}><code className="block break-all select-all">{secret}</code></button>
      <span role="status">{copied === otpauthURI ? t('totp.copied') : ''}</span>
    </div>
  )
}
