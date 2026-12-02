import { presentCoreView } from '@vilna/vks-actions/display'
import { TranslatedText } from '@/components/TranslatedText'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import { isSelected } from '@/auth/sessionContext'
import { useSession } from '@/auth/SessionProvider'
import { useMutationState, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'

import type { Transaction } from '@/api/generated/models'
import {
  getGetTransactionQueryKey,
  invalidateListTransactions,
  useApproveTransaction,
  useGetTransaction,
  useRejectTransaction,
} from '@/api/generated/transaction/transaction'
import { successData } from '@/app/apiResponse'
import { shortId } from '@/app/chains'
import { clockOf, useNow, windowTitle } from '@/app/clock'
import {
  absentValue,
  decisionCaption,
  formatText,
  formatTimestamp,
  resultFormCaption,
  transactionStateCaption,
} from '@/app/format'
import { problemView } from '@/app/problem'
import { decisionTone, transactionStateTone } from '@/app/tone'
import { CopyValue } from '@/components/CopyValue'
import { ClockCard } from '@/components/Countdown'
import { KeyValueList, type KeyValueEntry } from '@/components/KeyValueList'
import { MutationNotice } from '@/components/MutationNotice'
import { Notice } from '@/components/Notice'
import { PageHeader } from '@/components/PageHeader'
import { QueryState } from '@/components/QueryState'
import { SectionTitle } from '@/components/SectionTitle'
import { StateBadge } from '@/components/StateBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'

import { networkLabel } from './actionSummary'
import { PresentationView } from './views/PresentationView'
import { TransactionContext } from './views/TransactionContext'
import { displayAssets } from './views/evmTokens'
import { ViewErrorBoundary } from './views/ViewErrorBoundary'

function failureEntries(transaction: Transaction): KeyValueEntry[] {
  return [
    { label: i18n.t('signing:errorCode'), monospace: true, value: formatText(transaction.failure_code) },
    { label: i18n.t('signing:errorDescription'), value: formatText(transaction.failure_detail) },
  ]
}


// One transaction AND one intent of it. A re-announce replaces the intent
// under the same id, so the id alone never names the thing the manager read,
// consented to, or decided.
interface IntentRef {
  intentHash: string
  transactionId: string
}

function intentRefOf(transaction: Transaction): IntentRef {
  return { intentHash: transaction.intent_hash, transactionId: transaction.transaction_id }
}

// Two absent intents are the same screen — no data yet — so the reset block
// below stays dormant on a cold open instead of re-firing every render.
function sameIntent(a: IntentRef | undefined, b: IntentRef | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  return a.transactionId === b.transactionId && a.intentHash === b.intentHash
}

// The mutation state's variables are untyped at the read below; this is the
// one place the decision mutations' `{ transactionId }` shape is decoded.
function readTransactionId(variables: unknown): string | undefined {
  if (typeof variables !== 'object' || variables === null) return undefined
  const id = (variables as { transactionId?: unknown }).transactionId
  return typeof id === 'string' ? id : undefined
}

// One decision action's cache entries, narrowed to what the per-entity
// reads ask: each call's status and the transaction it carried.
function useDecisionFlight(action: 'approveTransaction' | 'rejectTransaction') {
  return useMutationState({
    filters: { mutationKey: [action] },
    select: (mutation) => ({
      status: mutation.state.status,
      transactionId: readTransactionId(mutation.state.variables),
    }),
  })
}

export function TransactionRoute() {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const { transactionId } = useParams({ from: '/nodes/$nodeKey/transactions/$transactionId' })
  const queryClient = useQueryClient()
  const query = useGetTransaction(transactionId, {
    query: { refetchInterval: 1000, refetchIntervalInBackground: false },
    request: { context },
  })
  // Whether the family renderer threw for the transaction on screen. Gates
  // the approve control only: an action never shown must never be approvable.
  const [viewRenderFailed, setViewRenderFailed] = useState(false)
  // What this screen's last recorded decision decided. Keyed on the intent,
  // not the id alone, because a re-announce replaces the intent under the
  // same id and the node expects a fresh decision for the new intent — an
  // id-only record would keep the controls disabled for a row that is
  // decidable again.
  const [decidedIntent, setDecidedIntent] = useState<IntentRef | undefined>(undefined)
  // The ids whose 409-triggered re-read is still running. One lock per
  // entity: overlapping conflicts on two transactions each freeze their own
  // row, and a conflict on A never freezes B's controls. Entries remove
  // themselves when their re-read settles, wherever the manager is by then.
  const [conflictLockedIds, setConflictLockedIds] = useState<ReadonlySet<string>>(() => new Set())
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  // What the open dialog was opened for. Consent is given for one transaction
  // and one intent, and it is checked against both before the signature.
  const [confirmFor, setConfirmFor] = useState<IntentRef | undefined>(undefined)

  function closeConfirm() {
    setConfirmOpen(false)
    setAcknowledged(false)
    setConfirmFor(undefined)
  }

  // Cancel stale detail reads before caching the decision. Use the answered
  // transaction's key: this route stays mounted when its transaction ID changes.
  const decisionSettled = async (response: unknown, answeredId: string) => {
    if (!isSelected(context)) return
    const answeredQueryKey = getGetTransactionQueryKey(answeredId)
    await queryClient.cancelQueries({ queryKey: answeredQueryKey })
    if (!isSelected(context)) return
    queryClient.setQueryData(answeredQueryKey, response)
    await invalidateListTransactions(queryClient)
  }
  // A 409 means the decision was made against a state the signer no longer
  // holds. The answered transaction is read again either way, and while that
  // read runs its id is locked — per entity, so a conflict on A never
  // freezes B's controls and two overlapping conflicts each guard their own
  // row.
  const decisionFailed = async (error: unknown, answeredId: string) => {
    if (!isSelected(context)) return
    if (problemView(error)?.status !== 409) return
    setConflictLockedIds((locked) => new Set(locked).add(answeredId))
    try {
      await queryClient.refetchQueries({ queryKey: getGetTransactionQueryKey(answeredId) })
    } finally {
      if (isSelected(context)) setConflictLockedIds((locked) => {
        const next = new Set(locked)
        next.delete(answeredId)
        return next
      })
    }
  }

  const approve = useApproveTransaction({
    request: { context },
    mutation: {
      // A refused signature closes the dialog: the reason is a problem document
      // rendered on the page behind it, and a modal with a disabled button and
      // no explanation is where a manager gets stuck. The dialog belongs to the
      // screen, so only the transaction on it closes one: an answer for A must
      // not discard a consent read and ticked for B.
      onError: async (error, variables) => {
        if (!isSelected(context)) return
        if (variables.transactionId === transactionId) closeConfirm()
        await decisionFailed(error, variables.transactionId)
      },
      retry: false,
      onSuccess: async (response, variables) => {
        if (!isSelected(context)) return
        // Recorded before anything is awaited: from the moment the node has
        // accepted the decision until the refreshed projection reaches the
        // screen there is no frame in which the controls read as decidable
        // again.
        setDecidedIntent({
          intentHash: successData(response).item.intent_hash,
          transactionId: variables.transactionId,
        })
        await decisionSettled(response, variables.transactionId)
        if (!isSelected(context)) return
        if (variables.transactionId === transactionId) closeConfirm()
        toast.success(<TranslatedText translationKey="signing:decisionRecorded" />, {
          description: <TranslatedText translationKey="signing:theNodeSShareHasBeenSentToThe" />,
        })
      },
    },
  })
  const reject = useRejectTransaction({
    request: { context },
    mutation: {
      onError: async (error, variables) => {
        if (!isSelected(context)) return
        await decisionFailed(error, variables.transactionId)
      },
      retry: false,
      onSuccess: async (response, variables) => {
        if (!isSelected(context)) return
        // Recorded before anything is awaited, for the same reason as the
        // approve path above.
        setDecidedIntent({
          intentHash: successData(response).item.intent_hash,
          transactionId: variables.transactionId,
        })
        await decisionSettled(response, variables.transactionId)
        if (!isSelected(context)) return
        toast.warning(<TranslatedText translationKey="signing:requestRejected" />, {
          description: <TranslatedText translationKey="signing:theRejectionIsRecordedInTheNodeLogAnd" />,
        })
      },
    },
  })

  const transaction = query.data ? successData(query.data).item : undefined
  const now = useNow(transaction?.state === 'pending_decision')
  const presentationResult = presentCoreView(
    { kind: transaction?.kind ?? '', view: transaction?.view },
    { chainGid: transaction?.chain_gid ?? '', assets: displayAssets },
  )
  const presentation = presentationResult.ok ? presentationResult.presentation : undefined
  const facts = {
    amount: presentation?.confirmation.amount ? { ...presentation.confirmation.amount, label: t(presentation.confirmation.amount.label) } : undefined,
    recipient: presentation?.confirmation.recipient ? { ...presentation.confirmation.recipient, label: t(presentation.confirmation.recipient.label) } : undefined,
  }
  // The screen is bound to one transaction AND one intent of it. The route
  // stays mounted while the id changes (opening `/transactions/B` from
  // `/transactions/A`) and while a re-announce replaces the intent under the
  // same id, and a dialog read and acknowledged for the previous data must
  // not survive either: consent covers exactly what is on screen, so it ends
  // the moment that data does — not silently at the next click of the sign
  // button.
  //
  // The render-failure flag, the reported warnings and the recorded decision
  // go with it. Reset during render so no frame paints stale state against
  // the newly loaded transaction. The conflict locks do NOT go: each guards
  // the re-read a 409 started for that very entity, which keeps running
  // wherever the manager navigates.
  const [screenedFor, setScreenedFor] = useState<IntentRef | undefined>(undefined)
  const screenIntent = transaction === undefined ? undefined : intentRefOf(transaction)
  if (!sameIntent(screenedFor, screenIntent)) {
    setScreenedFor(screenIntent)
    if (viewRenderFailed) setViewRenderFailed(false)
    setDecidedIntent(undefined)
    if (confirmOpen || acknowledged || confirmFor) closeConfirm()
  }

  // Read all in-flight decisions from the mutation cache, not just each hook's
  // latest call. Keep operation filters static and scope by transaction on every
  // render: changing routes does not itself trigger a mutation-cache update.
  const approveFlight = useDecisionFlight('approveTransaction')
  const rejectFlight = useDecisionFlight('rejectTransaction')
  // A response for another transaction must not change this screen's decision.
  const approvingThis = approve.variables?.transactionId === transactionId
  const rejectingThis = reject.variables?.transactionId === transactionId
  const isApproving = approveFlight.some(
    (entry) => entry.transactionId === transactionId && entry.status === 'pending',
  )
  const isRejecting = rejectFlight.some(
    (entry) => entry.transactionId === transactionId && entry.status === 'pending',
  )
  const isDeciding = isApproving || isRejecting
  const isDecided = sameIntent(decidedIntent, screenIntent)
  const hasConflict =
    (approvingThis && problemView(approve.error)?.status === 409) ||
    (rejectingThis && problemView(reject.error)?.status === 409)
  // Background polling keeps the last successful projection usable. Only the
  // explicit conflict re-read locks decisions while refreshing that projection.
  const canDecide =
    query.isSuccess &&
    !conflictLockedIds.has(transactionId) &&
    !isDeciding &&
    !isDecided &&
    transaction?.state === 'pending_decision'
  // Rejecting an unreadable announcement is always the safe action. Approving
  // requires a view that actually rendered on screen.
  const canReject = canDecide
  const canApprove = canDecide && transaction.transaction_id === transactionId && presentationResult.ok && !viewRenderFailed
  const pending = transaction?.state === 'pending_decision'
  const clock = transaction ? clockOf(transaction.received_at, transaction.expires_at, now) : undefined
  const shownWarnings = viewRenderFailed ? [] : (presentation?.warnings ?? []).map(warning => t(warning.key, warning.values))

  function signClick() {
    if (!transaction || !canApprove) return
    if (shownWarnings.length === 0) {
      approve.mutate({ transactionId })
      return
    }
    setAcknowledged(false)
    setConfirmFor(intentRefOf(transaction))
    setConfirmOpen(true)
  }

  // The boundary reports the render failure that gates approve. A failure
  // also voids the open consent: the dialog restates warnings for a view
  // that no longer renders, so it closes rather than sits emptied.
  function handleViewRenderFailure(failed: boolean) {
    setViewRenderFailed(failed)
    if (failed) closeConfirm()
  }

  return (
    <section aria-labelledby="transaction-title" className="max-w-[820px]">
      <QueryState emptyDescription="" error={query.error} errorContext={t('transactionUnavailable')} isEmpty={false} isError={query.isError} isPending={query.isPending} />

      {transaction && clock ? (
        <>
          <PageHeader
            back={{ label: t('transactions'), to: '/transactions' }}
            badge={<StateBadge label={transactionStateCaption(transaction.state)} tone={transactionStateTone(transaction.state)} />}
            summary={
              <>
                {networkLabel(transaction.chain_gid)}  {t('accountAlt')}{' '}
                <Link className="text-brand font-mono hover:underline" params={{ accountId: transaction.account_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/accounts/$accountId">
                  {shortId(transaction.account_id)}
                </Link>
              </>
            }
            title={t('signatureRequest')}
            titleId="transaction-title"
          />

          {pending ? (
            <ClockCard
              clock={clock}
              note={
                clock.mode === 'none'
                  ? t('thisRequestHasNoDecisionWindow')
                  : t('receivedExpires', { received: formatTimestamp(transaction.received_at), expires: formatTimestamp(transaction.expires_at) })
              }
              title={windowTitle(clock, t('decisionWindow'))}
            />
          ) : null}

          {transaction.state === 'participation_completed' ? (
            <Card className="mb-4">
              <CardContent>
                <p className="text-sm">{t('theNodeSuccessfullyCompletedItsPartOfSigningAnother')}</p>
              </CardContent>
            </Card>
          ) : null}

          <div className="bg-secondary mb-4 rounded-xl px-5 py-4">
            <span className="text-muted-foreground text-xs font-bold tracking-wide uppercase">{t('transactionContents')}</span>
            <p className="mt-1 text-lg font-semibold">{presentation ? t(presentation.summaryKey) : t(presentationResult.ok || presentationResult.error.code !== 'unsupported-action' ? 'invalidActionData' : 'unsupportedAction')}</p>
            <p className="text-muted-foreground text-sm">{t('theNodeDoesNotInterpretTheCallTheExact')}</p>
          </div>

          {shownWarnings.length > 0 ? (
            <div className="mb-4">
              <Notice title={t('nodeWarningCount', { count: shownWarnings.length })} tone="warning">
                <ul>
                  {shownWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </Notice>
            </div>
          ) : null}

          <Card>
            <CardContent className="flex flex-col gap-5">
              {transaction.view === null ? (
                <div>
                  <SectionTitle>{t('viewNotComputed')}</SectionTitle>
                  <p className="text-muted-foreground mb-2 text-sm">
                    {t('theNodePublishedThisTransactionWithoutAViewSo')}
                  </p>
                  <KeyValueList entries={failureEntries(transaction)} />
                </div>
              ) : (
                <div>
                  <SectionTitle>{t('transactionBreakdown')}</SectionTitle>
                  <p className="text-muted-foreground mb-2 text-sm">{t('theNodeSuppliesTheseRowsTheyDifferAcrossNetworks')}</p>
                  <ViewErrorBoundary
                    key={`${transaction.transaction_id}:${transaction.intent_hash}`}
                    onRenderFailure={handleViewRenderFailure}
                  >
                    {presentation ? <PresentationView presentation={presentation} /> : <p role="alert">{t('invalidActionData')}</p>}
                  </ViewErrorBoundary>
                </div>
              )}
              <TransactionContext key={`${transaction.transaction_id}:${transaction.intent_hash}`} transaction={transaction} />

              <div>
                <SectionTitle>{t('digests')}</SectionTitle>
                {transaction.digests.length === 0 ? (
                  <p className="text-muted-foreground text-sm">{t('thereAreNoDigestsNoSigningPlanWasBuilt')}</p>
                ) : (
                  <ol className="list-decimal pl-5 font-mono text-sm break-all">
                    {transaction.digests.map((digest, index) => (
                      <li key={`${String(index)}:${digest}`}>{digest}</li>
                    ))}
                  </ol>
                )}
              </div>

              <KeyValueList
                entries={[
                  { label: t('intentHash'), value: <CopyValue value={transaction.intent_hash} /> },
                  {
                    label: t('account'),
                    value: (
                      <Link className="text-brand font-mono text-sm hover:underline" params={{ accountId: transaction.account_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/accounts/$accountId">
                        {transaction.account_id}
                      </Link>
                    ),
                  },
                  { label: t('network'), monospace: true, value: transaction.chain_gid },
                  { label: t('transactionId'), monospace: true, value: transaction.transaction_id },
                  { label: t('receivedAlt'), value: formatTimestamp(transaction.received_at) },
                  { label: t('expires'), value: formatTimestamp(transaction.expires_at) },
                ]}
              />

              {pending ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    className="text-destructive hover:bg-danger-bg"
                    disabled={!canReject}
                    onClick={() => {
                      reject.mutate({ transactionId })
                    }}
                    type="button"
                    variant="outline"
                  >
                    {isRejecting ? t('rejecting') : t('reject')}
                  </Button>
                  <span className="text-muted-foreground flex-1 text-sm">{t('theResponseIsIrreversibleAndWillBeRecordedIn')}</span>
                  <Button disabled={!canApprove} onClick={signClick} type="button">
                    {isApproving ? t('signing') : t('signRequest')}
                  </Button>
                </div>
              ) : null}
              {canDecide && !canApprove ? (
                <p className="text-muted-foreground text-sm">{t('signingUnavailableTheTransactionViewIsNotDisplayed')}</p>
              ) : null}
            </CardContent>
          </Card>

          {hasConflict ? (
            <div className="mt-4">
              <Notice title={t('transactionStateChanged')} tone="warning">
                <p>
                  {t('theNodeRejectedTheDecisionWithAConflictThe')}
                  {conflictLockedIds.has(transactionId)
                    ? t('reloadingTheTransactionActionsAreBlockedUntilReadingFinishes')
                    : t('theTransactionHasBeenReloadedCheckItsStateAbove')}
                </p>
              </Notice>
            </div>
          ) : null}
          <MutationNotice context={t('couldNotSignTheRequest')} error={approvingThis ? approve.error : undefined} />
          <MutationNotice
            context={t('couldNotRejectTheTransaction')}
            error={rejectingThis ? reject.error : undefined}
          />

          {transaction.decision ? (
            <Card className="mt-4">
              <CardContent>
                <SectionTitle>{t('signingProgress')}</SectionTitle>
                <KeyValueList
                  entries={[
                    { label: t('decision'), value: <StateBadge label={decisionCaption(transaction.decision)} tone={decisionTone(transaction.decision)} /> },
                    { label: t('decisionSource'), value: formatText(transaction.decision_source) },
                    { label: t('decidedAlt'), value: formatTimestamp(transaction.decided_at) },
                    { label: t('decisionArtifactHash'), monospace: true, value: formatText(transaction.decision_artifact_hash) },
                    { label: t('signingAttempt'), monospace: true, value: formatText(transaction.signing_attempt_id) },
                    { label: t('transactionHash'), monospace: true, value: formatText(transaction.transaction_hash) },
                    { label: t('resultHash'), monospace: true, value: formatText(transaction.result_payload_hash) },
                    { label: t('resultForm'), value: transaction.result_form === null ? absentValue : resultFormCaption(transaction.result_form) },
                    ...failureEntries(transaction),
                    { label: t('updatedAlt'), value: formatTimestamp(transaction.updated_at) },
                  ]}
                />
              </CardContent>
            </Card>
          ) : null}

          <Dialog
            onOpenChange={(open) => {
              if (!open) closeConfirm()
            }}
            open={confirmOpen}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{shownWarnings.length === 1 ? t('signDespiteAWarning') : t('signDespiteWarnings')}</DialogTitle>
                <DialogDescription>
                  {/* The warnings carry no terminal punctuation of their own, so
                      the dialog adds it: two of them run together otherwise, and
                      the sentence that follows reads as part of the last one. */}
                  {shownWarnings.map((warning) => `${warning}. `).join('')}
                  {t('theSignatureIsIrreversibleItCannotBeRecalledHere')}
                </DialogDescription>
              </DialogHeader>
              {facts.recipient === undefined && facts.amount === undefined ? null : (
                <div className="bg-secondary grid gap-x-4 gap-y-1.5 rounded-xl px-4 py-3.5 text-sm sm:grid-cols-[minmax(0,7rem)_minmax(0,1fr)]">
                  {facts.recipient === undefined ? null : (
                    <>
                      <span className="text-muted-foreground">{facts.recipient.label}</span>
                      <span className="font-mono break-all">{facts.recipient.value}</span>
                    </>
                  )}
                  {facts.amount === undefined ? null : (
                    <>
                      <span className="text-muted-foreground">{facts.amount.label}</span>
                      <span className="font-mono break-all">{facts.amount.value}</span>
                    </>
                  )}
                </div>
              )}
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={acknowledged}
                  id="acknowledge-risk"
                  onCheckedChange={(checked) => {
                    setAcknowledged(checked === true)
                  }}
                />
                <Label className="text-sm leading-snug" htmlFor="acknowledge-risk">
                  {t('iUnderstandTheRiskTheSignatureWillReachThe')}
                </Label>
              </div>
              <DialogFooter>
                <Button
                  onClick={closeConfirm}
                  type="button"
                  variant="outline"
                >
                  {t('cancel')}
                </Button>
                <Button
                  disabled={!acknowledged || !canApprove}
                  onClick={() => {
                    // The signature goes out for the transaction the manager
                    // acknowledged, or not at all: if the screen has moved on to
                    // another record — or the same one re-announced under a new
                    // intent — the consent no longer covers what is on it.
                    if (!canApprove || confirmFor === undefined || !sameIntent(confirmFor, intentRefOf(transaction))) {
                      closeConfirm()
                      return
                    }
                    approve.mutate({ transactionId: confirmFor.transactionId })
                  }}
                  type="button"
                >
                  {isApproving ? t('signing') : t('sign')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : null}
    </section>
  )
}
