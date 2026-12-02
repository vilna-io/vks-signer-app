import { useTranslation } from 'react-i18next'
import { useSession } from '@/auth/SessionProvider'
import { Link } from '@tanstack/react-router'

import type { Transaction, TransactionSortParameter } from '@/api/generated/models'
import { TransactionState } from '@/api/generated/models'
import { useListTransactions } from '@/api/generated/transaction/transaction'
import { successData } from '@/app/apiResponse'
import { liveCollectionOptions } from '@/app/liveCollection'
import { chainDisplayName, shortId } from '@/app/chains'
import { clockOf, useNow } from '@/app/clock'
import { formatTimestamp, transactionStateCaption } from '@/app/format'
import { transactionStateTone } from '@/app/tone'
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

import { actionSummary } from './actionSummary'

const nonPendingTransactionStates = Object.values(TransactionState).filter(
  (state) => state !== TransactionState.pending_decision,
)

function TransactionRow({ transaction }: { transaction: Transaction }) {
  const { t } = useTranslation('signing')
  const meta = t('accountReference', { account: shortId(transaction.account_id) })
  return (
    <TableRow>
      <TableCell>
        <StateBadge label={transactionStateCaption(transaction.state)} tone={transactionStateTone(transaction.state)} />
      </TableCell>
      <TableCell className="min-w-0">
        <Link className="font-semibold hover:underline" params={{ transactionId: transaction.transaction_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/transactions/$transactionId">
          {actionSummary(transaction.view, transaction.kind, transaction.chain_gid)}
        </Link>
        <span className="text-muted-foreground block truncate text-xs">{meta}</span>
      </TableCell>
      <TableCell>{chainDisplayName(transaction.chain_gid)}</TableCell>
      <TableCell className="w-48">
        <span className="text-muted-foreground block font-mono text-xs whitespace-nowrap">
          {formatTimestamp(transaction.received_at)}
        </span>
      </TableCell>
    </TableRow>
  )
}

function PendingTransactions() {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const query = useListTransactions({ state: ['pending_decision'], sort: 'expires_at', limit: 100 }, { request: { context }, query: liveCollectionOptions })
  const body = query.data ? successData(query.data) : undefined
  return (
    <>
      <QueryState emptyDescription="" error={query.error} errorContext={t('transactionListUnavailable')} isEmpty={false} isError={query.isError} isPending={query.isPending} />
      {body && body.items.length > 0 ? <PendingTransactionsCard items={body.items} total={body.pager.total} /> : null}
    </>
  )
}

function PendingTransactionsCard({ items, total }: { items: Transaction[]; total: number }) {
  const { t } = useTranslation('signing')
  const now = useNow()
  return (
    <Card className="mb-6 gap-0 overflow-hidden py-0">
      <div className="bg-warning-bg text-warning flex items-center gap-3 px-5 py-2.5 text-sm font-bold">
        <span className="bg-warning size-2 rounded-full" />
        {t('transactionsAwaitingAResponse')}
      </div>
      {items.map((transaction) => (
        <div key={transaction.transaction_id} className="border-border grid items-center gap-5 border-t px-5 py-3.5 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
          <span className="min-w-0">
            <Link className="font-semibold hover:underline" params={{ transactionId: transaction.transaction_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/transactions/$transactionId">
              {actionSummary(transaction.view, transaction.kind, transaction.chain_gid)}
            </Link>
            <span className="text-muted-foreground block truncate text-xs">{t('networkAccount', { network: chainDisplayName(transaction.chain_gid), account: shortId(transaction.account_id) })}</span>
          </span>
          <CountdownInline clock={clockOf(transaction.received_at, transaction.expires_at, now)} />
          <Button asChild size="sm">
            <Link params={{ transactionId: transaction.transaction_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/transactions/$transactionId">{t('decide')}</Link>
          </Button>
        </div>
      ))}
      {total > items.length ? <p className="text-muted-foreground border-border border-t px-5 py-2.5 text-sm">{t('shownTransactions', { shown: items.length, total })}</p> : null}
    </Card>
  )
}

export function TransactionsRoute() {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const parameters = useListParameters<TransactionSortParameter>('-received_at')
  const query = useListTransactions({ state: nonPendingTransactionStates, limit: parameters.limit, page: parameters.page, sort: parameters.sort }, { request: { context }, query: liveCollectionOptions })
  const body = query.data ? successData(query.data) : undefined

  return (
    <section aria-labelledby="transactions-title" className="max-w-[1060px]">
      <PageHeader
        summary={body ? t('recordCount', { count: body.pager.total }) : undefined}
        title={t('transactions')}
        titleId="transactions-title"
      />

      <PendingTransactions />

      <QueryState
        emptyDescription={t('noTransactionsHaveBeenReceivedByThisNode')}
        error={query.error}
        errorContext={t('transactionListUnavailable')}
        isEmpty={body?.items.length === 0}
        isError={query.isError}
        isPending={query.isPending}
      />

      {body ? (
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader className="bg-secondary">
              <TableRow>
                <SortableTableHead<TransactionSortParameter> ascending="state" descending="-state" sort={parameters.sort} onSortChange={parameters.setSort} label={t('state')} className="w-40" />
                <TableHead>{t('record')}</TableHead>
                <TableHead>{t('network')}</TableHead>
                <SortableTableHead<TransactionSortParameter> ascending="received_at" descending="-received_at" sort={parameters.sort} onSortChange={parameters.setSort} label={t('received')} className="w-48" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {body.items.map((transaction) => (
                <TransactionRow
                  key={transaction.transaction_id}
                  transaction={transaction}
                />
              ))}
            </TableBody>
          </Table>
          <Pager limit={parameters.limit} limitOptions={listLimitOptions} onLimitChange={parameters.setLimit} isBusy={query.isPending || query.isPlaceholderData} onPageChange={parameters.setPage} pager={body.pager} />
        </Card>
      ) : null}
    </section>
  )
}
