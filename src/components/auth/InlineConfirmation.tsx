import { useTranslation } from 'react-i18next'
import type { Confirmation } from '@/api/generated/models'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function InlineConfirmation({ totpEnabled, value, onChange, disabled }: { totpEnabled: boolean; value: Confirmation | undefined; onChange: (value: Confirmation | undefined) => void; disabled?: boolean }) {
  const { t } = useTranslation('auth')
  return <Label className="grid gap-2">{totpEnabled ? t('fields.currentTotp') : t('fields.currentPassword')}<Input disabled={disabled} type={totpEnabled ? 'text' : 'password'} inputMode={totpEnabled ? 'numeric' : undefined} pattern={totpEnabled ? '[0-9]{6}' : undefined} autoComplete={totpEnabled ? 'one-time-code' : 'current-password'} required value={value?.kind === 'totp' ? value.code : value?.password ?? ''} onChange={(event) => { onChange(event.target.value === '' ? undefined : totpEnabled ? { kind: 'totp', code: event.target.value } : { kind: 'password', password: event.target.value }) }} /></Label>
}
