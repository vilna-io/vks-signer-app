import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import { useOwnSignerId } from '@/app/ownSigner'
import { canAccessOwner } from '@/auth/roleAccess'
import { useSession } from '@/auth/SessionProvider'
import { Link } from '@tanstack/react-router'

import { useListInvitations } from '@/api/generated/invitation/invitation'
import type { Vault, VaultSortParameter } from '@/api/generated/models'
import { useListVaults } from '@/api/generated/vault/vault'
import { successData } from '@/app/apiResponse'
import { liveCollectionOptions } from '@/app/liveCollection'
import { shortHash, shortId } from '@/app/chains'
import { clockOf, useNow } from '@/app/clock'
import { formatTimestamp, vaultStateCaption } from '@/app/format'
import { vaultStateTone } from '@/app/tone'
import { listLimitOptions, useListParameters } from '@/app/useListParameters'
import { CountdownInline } from '@/components/Countdown'
import { SortableTableHead } from '@/components/SortableTableHead'
import { PageHeader } from '@/components/PageHeader'
import { Pager } from '@/components/Pager'
import { QueryState } from '@/components/QueryState'
import { StateBadge } from '@/components/StateBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

import { lettered, ownRole, type Participant, ruleText } from './accessRule'

function invitationsSummary(count: number): string {
  return i18n.t('signing:pendingInvitations', { count })
}

function roleText(participants: Participant[]): string {
  const role = ownRole(participants)
  if (role === 'required') return i18n.t('signing:youAreARequiredParticipant')
  if (role === 'additional') return i18n.t('signing:youCanBeBypassed')
  return ''
}

function InvitationRow({ now, ownSignerId, vault }: { now: number; ownSignerId: string | undefined; vault: Vault }) {
  const { t } = useTranslation('signing')
  const participants = lettered(vault, ownSignerId)
  const clock = clockOf(vault.received_at, vault.expires_at, now)
  return (
    <div className="border-border grid items-center gap-5 border-t px-5 py-3.5 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
      <span className="min-w-0">
        <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span className="font-bold">{t('vaultWithId', { id: shortId(vault.vault_id) })}</span>
          <span className="text-muted-foreground font-mono text-xs">{shortHash(vault.vault_hash)}</span>
        </span>
        <span className="text-muted-foreground block truncate text-sm">
          {t('participantsRule', { count: participants.length, rule: ruleText(participants, vault.access_rule.threshold_k) })}
        </span>
      </span>
      <CountdownInline clock={clock} />
      <Button asChild size="sm">
        <Link params={{ vaultId: vault.vault_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/vaults/$vaultId">
          {t('review')}
        </Link>
      </Button>
    </div>
  )
}

// Owns the per-second clock tick so it alone re-renders once a second; the
// decided-vaults table below stays untouched by it.
function InvitationsCard({ items, ownSignerId, total }: { items: Vault[]; ownSignerId: string | undefined; total: number }) {
  const { t } = useTranslation('signing')
  const now = useNow()
  return (
    <Card className="mb-6 gap-0 overflow-hidden py-0">
      <div className="bg-warning-bg text-warning flex items-center gap-3 px-5 py-2.5 text-sm font-bold">
        <span className="bg-warning size-2 rounded-full" />
        {t('invitationsAwaitingAResponse')}
      </div>
      {items.map((vault) => (
        <InvitationRow key={vault.vault_id} now={now} ownSignerId={ownSignerId} vault={vault} />
      ))}
      {total > items.length ? (
        <p className="text-muted-foreground border-border border-t px-5 py-2.5 text-sm">
          {t('shownInvitations', { shown: items.length, total })}
        </p>
      ) : null}
    </Card>
  )
}

function OwnerVaultsOverview() {
  const { t } = useTranslation('signing')
  const ownSignerId = useOwnSignerId()
  const { context } = useSession()
  const invitations = useListInvitations({ limit: 100, sort: 'expires_at' }, { request: { context }, query: liveCollectionOptions })
  const body = invitations.data ? successData(invitations.data) : undefined
  return (
    <>
      <PageHeader title={t('vaults')} titleId="vaults-title" summary={body ? invitationsSummary(body.pager.total) : undefined} />
      <QueryState emptyDescription="" error={invitations.error} errorContext={t('invitationListUnavailable')} isEmpty={false} isError={invitations.isError} isPending={invitations.isPending} />
      {body && body.items.length > 0 ? <InvitationsCard items={body.items} ownSignerId={ownSignerId} total={body.pager.total} /> : null}
    </>
  )
}

export function VaultsRoute() {
  const { t } = useTranslation('signing')
  const { context, session } = useSession()
  const ownSignerId = useOwnSignerId()
  const parameters = useListParameters<VaultSortParameter>('-received_at')
  const vaults = useListVaults({ limit: parameters.limit, page: parameters.page, sort: parameters.sort }, { request: { context }, query: liveCollectionOptions })
  const vaultsBody = vaults.data ? successData(vaults.data) : undefined

  return (
    <section aria-labelledby="vaults-title" className="max-w-[1060px]">
      {canAccessOwner(session) ? <OwnerVaultsOverview /> : <PageHeader title={t('vaults')} titleId="vaults-title" />}

      <QueryState
        emptyDescription={t('noVaultsHaveBeenReceivedByThisNode')}
        error={vaults.error}
        errorContext={t('vaultListUnavailable')}
        isEmpty={vaultsBody?.items.length === 0}
        isError={vaults.isError}
        isPending={vaults.isPending}
      />

      {vaultsBody ? (
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader className="bg-secondary">
              <TableRow>
                <SortableTableHead<VaultSortParameter> ascending="state" descending="-state" sort={parameters.sort} onSortChange={parameters.setSort} label={t('state')} className="w-40" />
                <TableHead>{t('vault')}</TableHead>
                <SortableTableHead<VaultSortParameter> ascending="received_at" descending="-received_at" sort={parameters.sort} onSortChange={parameters.setSort} label={t('received')} className="w-44" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {vaultsBody.items.map((vault) => {
                const participants = lettered(vault, ownSignerId)
                const role = roleText(participants)
                const rule = ruleText(participants, vault.access_rule.threshold_k)
                return (
                  <TableRow key={vault.vault_id}>
                    <TableCell>
                      <StateBadge label={vaultStateCaption(vault.state)} tone={vaultStateTone(vault.state)} />
                    </TableCell>
                    <TableCell className="min-w-0">
                      <Link className="flex flex-wrap items-baseline gap-x-2.5 font-semibold hover:underline" params={{ vaultId: vault.vault_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/vaults/$vaultId">
                        {t('vaultWithId', { id: shortId(vault.vault_id) })}
                        <span className="text-muted-foreground font-mono text-xs font-normal">{shortHash(vault.vault_hash)}</span>
                      </Link>
                      <span className="text-muted-foreground block truncate text-xs">{role === '' ? rule : `${rule} · ${role}`}</span>
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs whitespace-nowrap">
                      {formatTimestamp(vault.received_at)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <Pager limit={parameters.limit} limitOptions={listLimitOptions} onLimitChange={parameters.setLimit} isBusy={vaults.isPending || vaults.isPlaceholderData} onPageChange={parameters.setPage} pager={vaultsBody.pager} />
        </Card>
      ) : null}
    </section>
  )
}
