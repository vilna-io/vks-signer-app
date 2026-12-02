import { useTranslation } from 'react-i18next'
import { useSession } from '@/auth/SessionProvider'
import type { Transaction } from '@/api/generated/models'
import { useGetTransactionContext } from '@/api/generated/transaction/transaction'
import { successData } from '@/app/apiResponse'
import { formatTimestamp } from '@/app/format'
import { SectionTitle } from '@/components/SectionTitle'
import { KeyValueList } from '@/components/KeyValueList'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'

// Observations never enter the View, presentation or approval state.
export function TransactionContext({ transaction }: { transaction: Transaction }) {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const query = useGetTransactionContext(transaction.transaction_id, {
    request: { context },
    query: {
      queryKey: ['getTransactionContext', context.connectionId, context.sessionInstance, transaction.transaction_id, transaction.intent_hash],
      retry: false, refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false, refetchOnMount: false,
    },
  })
  const observation = query.data ? successData(query.data) : undefined
  const items = observation?.intent_hash === transaction.intent_hash ? observation.items : []
  const action = transaction.view?.family === 'bitcoin' ? transaction.view.action : undefined
  return <section className="space-y-4">
    <div className="flex items-center justify-between gap-3"><SectionTitle>{t('context.title')}</SectionTitle><Button variant="outline" disabled={query.isFetching} onClick={() => { void query.refetch() }}>{t('context.refresh')}</Button></div>
    <p className="text-muted-foreground text-sm">{t('context.description')}</p>
    <QueryState isPending={query.isPending} isError={query.isError} error={query.error} errorContext={t('context.loadFailed')} isEmpty={!query.isPending && items.length === 0} emptyDescription={t('context.empty')} />
    {items.map(item => {
      const declared = action?.inputs[item.input_index]
      const result = item.result
      return <div key={item.input_index} className="space-y-3 border-b pb-4"><h3>{t('context.input', { index: item.input_index })}</h3><KeyValueList entries={[
        { label: t('context.declaredAmount'), value: declared?.amount ?? '—', monospace: true },
        { label: t('context.declaredScript'), value: declared?.script_pubkey ?? '—', monospace: true },
        { label: t('context.status'), value: t(`context.statuses.${result.status}`) },
        { label: t('context.source'), value: item.source_id ?? '—', monospace: true },
        { label: t('context.time'), value: formatTimestamp(item.observed_at) },
        ...(result.status === 'available' ? [
          { label: t('context.observedAmount'), value: result.amount, monospace: true },
          { label: t('context.observedScript'), value: result.script_pubkey, monospace: true },
          { label: t('context.bestBlock'), value: result.best_block_hash, monospace: true },
        ] : result.status === 'unavailable' ? [{ label: t('context.reason'), value: t(`context.reasons.${result.reason}`) }] : []),
      ]} /></div>
    })}
  </section>
}
