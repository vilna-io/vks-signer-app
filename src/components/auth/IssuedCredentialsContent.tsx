import { useTranslation } from 'react-i18next'
import type { UserCredentialsIssuedResponse } from '@/api/generated/models'
import { formatTimestamp } from '@/app/format'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function IssuedCredentialsContent({ issued }: { issued: UserCredentialsIssuedResponse }) {
  const { t } = useTranslation('auth')
  return (
    <>
      <p>{t('credentials.user', { login: issued.item.user.login })}</p>
      <Label className="grid gap-2">
        {t('credentials.temporaryPassword')}
        <Input readOnly autoComplete="off" value={issued.item.credentials.temporary_password} />
      </Label>
      <p>{t('credentials.expires', { date: formatTimestamp(issued.item.credentials.expires_at) })}</p>
      <p className="text-muted-foreground">{t('credentials.nextCode')}</p>
    </>
  )
}
