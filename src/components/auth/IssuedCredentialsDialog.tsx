import { useTranslation } from 'react-i18next'
import type { UserCredentialsIssuedResponse } from '@/api/generated/models'
import { IssuedCredentialsContent } from '@/components/auth/IssuedCredentialsContent'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function IssuedCredentialsDialog({ issued, onClose }: { issued: UserCredentialsIssuedResponse | undefined; onClose: () => void }) {
  const { t } = useTranslation('auth')
  return (
    <Dialog open={issued !== undefined} onOpenChange={(open) => { if (!open) onClose() }}>
      {issued ? (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('credentials.title')}</DialogTitle>
            <DialogDescription>{t('credentials.warning')}</DialogDescription>
          </DialogHeader>
          <IssuedCredentialsContent issued={issued} />
          <Button onClick={onClose}>{t('credentials.close')}</Button>
        </DialogContent>
      ) : null}
    </Dialog>
  )
}
