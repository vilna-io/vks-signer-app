import { useTranslation } from 'react-i18next'
import { useSession } from '@/auth/SessionProvider'
import { Link } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'

import { useListAccounts } from '@/api/generated/account/account'
import type { Account, AccountSortParameter } from '@/api/generated/models'
import { successData } from '@/app/apiResponse'
import { liveCollectionOptions } from '@/app/liveCollection'
import { shortId } from '@/app/chains'
import { useReconcileSheet } from '@/app/reconcileSheet'
import {
  accountStateCaption,
  addressFormatCaption,
  chainFamilyCaption,
  formatTimestamp,
} from '@/app/format'
import { accountStateTone } from '@/app/tone'
import { listLimitOptions, useListParameters } from '@/app/useListParameters'
import { CopyValue } from '@/components/CopyValue'
import { SortableTableHead } from '@/components/SortableTableHead'
import { PageHeader } from '@/components/PageHeader'
import { Pager } from '@/components/Pager'
import { QueryState } from '@/components/QueryState'
import { StateBadge } from '@/components/StateBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

function AccountRow({ account }: { account: Account }) {
  const { t } = useTranslation('signing')
  const family = chainFamilyCaption(account.chain_family)
  const format = addressFormatCaption(account.address_format)
  return (
    <TableRow>
      <TableCell>
        <span className="flex min-w-0 flex-col gap-0.5">
          {typeof account.address === 'string' ? (
            <span className="flex min-w-0 flex-wrap items-center gap-x-2">
              <Link className="font-mono text-[15px] font-semibold break-all hover:underline" params={{ accountId: account.account_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/accounts/$accountId">
                {account.address}
              </Link>
              <CopyValue hideValue value={account.address} />
            </span>
          ) : (
            <Link className="text-muted-foreground font-mono text-[15px] hover:underline" params={{ accountId: account.account_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/accounts/$accountId">
              {t('addressNotReadyYet')}
            </Link>
          )}
          <span className="text-muted-foreground text-xs">
            {t('accountVaultMetadata', { family, format: format === family ? '' : ` · ${format}`, vault: shortId(account.vault_id) })}
          </span>
        </span>
      </TableCell>
      <TableCell><StateBadge label={accountStateCaption(account.state)} tone={accountStateTone(account.state)} /></TableCell>
      <TableCell className="text-muted-foreground whitespace-nowrap">{formatTimestamp(account.created_at)}</TableCell>
    </TableRow>
  )
}

export function AccountsRoute() {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const sheet = useReconcileSheet()
  const parameters = useListParameters<AccountSortParameter>('-created_at')
  const query = useListAccounts({ limit: parameters.limit, page: parameters.page, sort: parameters.sort }, { request: { context }, query: liveCollectionOptions })
  const body = query.data ? successData(query.data) : undefined

  return (
    <section aria-labelledby="accounts-title" className="max-w-[1060px]">
      <PageHeader
        actions={(
          <Button onClick={() => { sheet.open() }} type="button" variant="outline">
            <ShieldCheck />
            {t('verifyAddress')}
          </Button>
        )}
        summary={t('theHubCreatesAccountsThisNodeShowsTheAccounts')}
        title={t('accounts')}
        titleId="accounts-title"
      />

      <QueryState
        emptyDescription={t('thereAreNoAccountsOnThisNode')}
        error={query.error}
        errorContext={t('accountListUnavailable')}
        isEmpty={body?.items.length === 0}
        isError={query.isError}
        isPending={query.isPending}
      />

      {body ? (
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('address')}</TableHead>
                <SortableTableHead<AccountSortParameter> ascending="state" descending="-state" sort={parameters.sort} onSortChange={parameters.setSort} label={t('state')} />
                <SortableTableHead<AccountSortParameter> ascending="created_at" descending="-created_at" sort={parameters.sort} onSortChange={parameters.setSort} label={t('created')} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {body.items.map((account) => (
                <AccountRow account={account} key={account.account_id} />
              ))}
            </TableBody>
          </Table>
          <Pager limit={parameters.limit} limitOptions={listLimitOptions} onLimitChange={parameters.setLimit} isBusy={query.isPending || query.isPlaceholderData} onPageChange={parameters.setPage} pager={body.pager} />
        </Card>
      ) : null}
    </section>
  )
}
