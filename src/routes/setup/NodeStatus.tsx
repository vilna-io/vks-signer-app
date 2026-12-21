import type { MouseEventHandler } from 'react'
import { useTranslation } from 'react-i18next'

import type { PairedHubPairing, Status } from '@/api/generated/models'
import { formatText, formatTimestamp } from '@/app/format'
import { CopyValue } from '@/components/CopyValue'
import { Field } from '@/components/Field'
import { ProblemNotice } from '@/components/Notice'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import { HubSupportCard } from './HubSupportCard'
import { hubNameStatusText } from './hubNameStatus'

// Keep later read failures visible after this status screen has been selected.
export function NodeStatus({
  failure,
  onSettings,
  maxAccounts,
  paired,
  status,
}: {
  failure?: { context: string; error: unknown }
  onSettings: MouseEventHandler<HTMLButtonElement>
  maxAccounts: number | undefined
  paired: PairedHubPairing
  status: Status
}) {
  const { t } = useTranslation('management')
  return (
    <section aria-labelledby="status-title" className="max-w-[1060px]">
      <PageHeader title={t('status.title')} titleId="status-title" actions={<Button variant="outline" onClick={onSettings}>{t('settings.title')}</Button>} />

      {failure ? (
        <div className="mb-4">
          <ProblemNotice context={failure.context} error={failure.error} />
        </div>
      ) : null}

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="bg-secondary border-border flex flex-row flex-wrap items-center gap-x-4 gap-y-2 border-b py-4">
          <span className="bg-muted-foreground size-2 rounded-full" />
          <CardTitle className="text-base">{t('status.connected')}</CardTitle>
          <span className="text-muted-foreground text-sm">{t('status.connectedSince', { time: formatTimestamp(paired.paired_at) })}</span>
        </CardHeader>
        <CardContent className="grid gap-x-10 gap-y-4 py-5 sm:grid-cols-2">
          <Field label={t('fields.hubId')} value={<CopyValue value={paired.hub_id} />} />
          <Field label={t('fields.fingerprint')} value={<CopyValue value={paired.identity_fingerprint} />} />
          <Field label={t('fields.identityPublicKey')} value={<CopyValue value={paired.identity_public_key} />} />
          <Field label={t('fields.address')} value={<CopyValue value={paired.endpoint} />} />
        </CardContent>
      </Card>

      <Card className="mt-4 gap-0 overflow-hidden py-0">
        <CardHeader className="bg-secondary border-border border-b py-4">
          <CardTitle className="text-base">{t('status.node')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-x-10 gap-y-4 py-5 sm:grid-cols-2">
          <Field label={t('fields.name')} value={<span className="font-mono text-sm">{formatText(status.name)}</span>} />
          <Field label={t('settings.accountLimit')} value={maxAccounts === undefined ? '—' : String(maxAccounts)} />
          <Field label={t('fields.identifier')} value={<CopyValue value={status.signer_id} />} />
          <Field label={t('fields.identityFingerprint')} value={<CopyValue value={status.identity_fingerprint} />} />
          <Field label={t('fields.encryptionFingerprint')} value={<CopyValue value={status.encryption_fingerprint} />} />
          <Field label={t('status.hubName')} value={formatText(status.hub_name)} />
          <Field label={t('status.nameStatus')} value={t(hubNameStatusText[status.hub_name_status])} />
        </CardContent>

      </Card>

      <HubSupportCard />
    </section>
  )
}
