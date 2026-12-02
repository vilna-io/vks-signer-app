import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'
import { useListAuditEvents } from '@/api/generated/audit-event/audit-event'
import type { AuditActor, AuditEventSortParameter } from '@/api/generated/models'
import { successData } from '@/app/apiResponse'
import { liveCollectionOptions } from '@/app/liveCollection'
import { formatTimestamp } from '@/app/format'
import { listLimitOptions, useListParameters } from '@/app/useListParameters'
import { useSession } from '@/auth/SessionProvider'
import { SortableTableHead } from '@/components/SortableTableHead'
import { PageHeader } from '@/components/PageHeader'
import { Pager } from '@/components/Pager'
import { QueryState } from '@/components/QueryState'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

function Actor({ actor }: { actor: AuditActor }) {
  const { t } = useTranslation('management')
  if (actor.kind === 'human') {
    return <Link className="font-semibold hover:underline" from="/nodes/$nodeKey" to="/nodes/$nodeKey/users/$userId" params={{ userId: actor.user_id }}>{actor.login_snapshot}</Link>
  }
  return <span>{actor.kind === 'system' ? t('audit.system') : t('audit.unknownActor')}</span>
}

export function AuditLogRoute() {
  const { t } = useTranslation('management')
  const { context } = useSession()
  const parameters = useListParameters<AuditEventSortParameter>('-created_at')
  const query = useListAuditEvents({ limit: parameters.limit, page: parameters.page, sort: parameters.sort }, { request: { context }, query: liveCollectionOptions })
  const body = query.data ? successData(query.data) : undefined
  return (
    <section className="max-w-[1060px]">
      <PageHeader title={t('audit.title')} titleId="audit-title" summary={t('audit.summary')} />
      <div className="space-y-6">
        <QueryState emptyDescription={t('audit.empty')} error={query.error} errorContext={t('audit.unavailable')} isEmpty={body?.items.length === 0} isError={query.isError} isPending={query.isPending} />
        {body ? (
          <Card className="overflow-hidden py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('fields.actor')}</TableHead>
                  <TableHead>{t('fields.event')}</TableHead>
                  <SortableTableHead<AuditEventSortParameter> ascending="created_at" descending="-created_at" sort={parameters.sort} onSortChange={parameters.setSort} label={t('fields.time')} />
                </TableRow>
              </TableHeader>
              <TableBody>
                {body.items.map((event) => (
                  <TableRow key={event.audit_event_id}>
                    <TableCell><Actor actor={event.actor} /></TableCell>
                    <TableCell>
                      {event.event_type}
                      <span className="text-muted-foreground block text-xs">{event.explanation}</span>
                      {event.account_id ? (
                        <Link className="block break-all text-xs hover:underline" from="/nodes/$nodeKey" to="/nodes/$nodeKey/accounts/$accountId" params={{ accountId: event.account_id }}>{t('audit.accountReference', { id: event.account_id })}</Link>
                      ) : null}
                      {event.vault_id ? (
                        <Link className="block break-all text-xs hover:underline" from="/nodes/$nodeKey" to="/nodes/$nodeKey/vaults/$vaultId" params={{ vaultId: event.vault_id }}>{t('audit.vaultReference', { id: event.vault_id })}</Link>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{formatTimestamp(event.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager limit={parameters.limit} limitOptions={listLimitOptions} onLimitChange={parameters.setLimit} isBusy={query.isPending || query.isPlaceholderData} onPageChange={parameters.setPage} pager={body.pager} />
          </Card>
        ) : null}
      </div>
    </section>
  )
}
