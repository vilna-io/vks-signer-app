import { encodeNodeKey } from '@/auth/nodeRoute'
import { TranslatedText } from '@/components/TranslatedText'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import { useOwnSignerId } from '@/app/ownSigner'
import { canAccessOwner } from '@/auth/roleAccess'
import { isSelected } from '@/auth/sessionContext'
import { useSession } from '@/auth/SessionProvider'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import {
  invalidateListInvitations,
  useAcceptInvitation,
  useRejectInvitation,
} from '@/api/generated/invitation/invitation'
import { getGetVaultQueryKey, invalidateListVaults, useGetVault } from '@/api/generated/vault/vault'
import { successData } from '@/app/apiResponse'
import { shortId } from '@/app/chains'
import { clockOf, useNow, windowTitle } from '@/app/clock'
import { formatTimestamp, vaultStateCaption } from '@/app/format'
import { problemHeadline, problemView, transportFailureMessage } from '@/app/problem'
import { vaultStateTone } from '@/app/tone'
import { ClockCard } from '@/components/Countdown'
import { CopyValue } from '@/components/CopyValue'
import { KeyValueList } from '@/components/KeyValueList'
import { MutationNotice } from '@/components/MutationNotice'
import { PageHeader } from '@/components/PageHeader'
import { QueryState } from '@/components/QueryState'
import { SectionTitle } from '@/components/SectionTitle'
import { StateBadge } from '@/components/StateBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

import { lettered, ownRole, type Participant, ruleText, ruleTokens } from './accessRule'

// The one-line failure summary a toast has room for. Mirrors
// `problemHeadline`, which `ProblemNotice` uses for the same error inside
// the page: the toast and the inline banner say the same thing, because a
// manager who sees only one of the two (they left the page, or they never
// left) should not learn less than the other would have told them.
function toastErrorDescription(error: unknown): string {
  const view = problemView(error)

  return view === undefined ? i18n.t(transportFailureMessage) : problemHeadline(view)
}

function ToastErrorDescription({ error }: { error: unknown }) {
  useTranslation('signing')
  return <>{toastErrorDescription(error)}</>
}

function ParticipantsTable({ participants }: { participants: Participant[] }) {
  const { t } = useTranslation('signing')
  return (
    <div className="border-border mt-3.5 overflow-hidden rounded-xl border">
      <div className="bg-secondary text-muted-foreground grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,9rem)] gap-x-3.5 px-4 py-2.5 text-xs font-bold tracking-wide uppercase">
        <span />
        <span>{t('node')}</span>
        <span>{t('identityFingerprint')}</span>
        <span>{t('encryptionFingerprint')}</span>
        <span>{t('roleInTheRule')}</span>
      </div>
      {participants.map((participant) => (
        <div
          className={cn(
            'border-border grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,9rem)] items-center gap-x-3.5 border-t px-4 py-2.5',
            participant.you && 'bg-accent',
          )}
          key={participant.signer_id}
        >
          <span
            className={cn(
              'justify-self-start rounded-md px-2 font-mono text-sm font-bold',
              participant.you ? 'bg-brand text-white' : 'bg-secondary',
            )}
          >
            {participant.letter}
          </span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-mono text-sm">{participant.signer_id}</span>
            {participant.you ? <Badge className="bg-brand border-transparent text-white">{t('you')}</Badge> : null}
          </span>
          <span className="text-muted-foreground truncate font-mono text-xs">{participant.identity_fingerprint}</span>
          <span className="text-muted-foreground truncate font-mono text-xs">{participant.encryption_fingerprint}</span>
          <span
            className="flex items-center gap-2 text-sm whitespace-nowrap"
            title={
              participant.neededForSigning
                ? t('theVaultCannotSignAnythingWithoutThisNodeS')
                : t('thisNodeCanBeBypassed')
            }
          >
            <span
              className={cn('size-2.5 rounded-full', participant.required ? 'bg-foreground' : 'border-muted-foreground border-2')}
            />
            {participant.required ? t('required') : t('optional')}
          </span>
        </div>
      ))}
      <div className="bg-secondary text-muted-foreground border-border border-t px-4 py-2.5 text-xs">
        {t('theRowOrderMatchesTheAccessRule')}
      </div>
    </div>
  )
}

function OwnerInvitationDecision({ vaultId }: { vaultId: string }) {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()
  // A decision settles every collection that shows the vault, and the detail
  // read is seeded from the answer so a stale cache cannot un-decide the screen.
  // Every key comes from the invitation the mutation carried, never from the
  // route: the answer for vault A can land after the manager opened vault B —
  // the route stays mounted across the id change — and the route's id would
  // then write A's projection into B's detail cache and redirect away from B.
  // The in-flight read of that same entity is cancelled before it is seeded.
  const decisionSettled = async (response: unknown, invitationId: string) => {
    if (!isSelected(context)) return
    const detailQueryKey = getGetVaultQueryKey(invitationId)
    await queryClient.cancelQueries({ queryKey: detailQueryKey })
    if (!isSelected(context)) return
    queryClient.setQueryData(detailQueryKey, response)
    await Promise.all([invalidateListInvitations(queryClient), invalidateListVaults(queryClient)])
    if (!isSelected(context)) return
    // A response for vault A may arrive after navigation to B. Consult the
    // live URL before redirecting, not the mutation's captured route parameter.
    const currentPath = router.history.location.pathname.replace(/\/+$/u, '')
    if (currentPath === `/nodes/${encodeNodeKey(context.normalizedBaseURL)}/vaults/${invitationId}`) await navigate({ to: '/nodes/$nodeKey/vaults', params: { nodeKey: encodeNodeKey(context.normalizedBaseURL) } })
  }
  // A refused decision (409: the vault left `invited` server-side, 422: the
  // window closed) still re-reads, so the screen shows what the signer holds.
  const decisionRefused = async (invitationId: string) => {
    if (!isSelected(context)) return
    await Promise.all([
      invalidateListInvitations(queryClient),
      invalidateListVaults(queryClient),
      queryClient.invalidateQueries({ queryKey: getGetVaultQueryKey(invitationId) }),
    ])
  }

  // Browser history can change vaults without unmounting this route while an
  // earlier decision is pending. Track state per invitation, not per mutation
  // observer, and clear pending markers on settlement, including refusals.
  // Mutation callbacks also send toasts when the route has already unmounted.
  const [deciding, setDeciding] = useState<ReadonlyMap<string, 'accept' | 'reject'>>(new Map())
  // Keep the failed decision alongside its invitation so accept/reject notices
  // cannot be displayed for another vault.
  const [refusals, setRefusals] = useState<ReadonlyMap<string, { decision: 'accept' | 'reject'; error: unknown }>>(
    new Map(),
  )

  const startDeciding = (invitationId: string, decision: 'accept' | 'reject') => {
    if (!isSelected(context)) return
    setDeciding((current) => new Map(current).set(invitationId, decision))
    setRefusals((current) => {
      if (!current.has(invitationId)) return current
      const next = new Map(current)
      next.delete(invitationId)

      return next
    })
  }
  const finishDeciding = (invitationId: string, decision: 'accept' | 'reject', error: unknown) => {
    if (!isSelected(context)) return
    setDeciding((current) => {
      const next = new Map(current)
      next.delete(invitationId)

      return next
    })
    setRefusals((current) => {
      if (error === null || error === undefined) {
        if (!current.has(invitationId)) return current
        const next = new Map(current)
        next.delete(invitationId)

        return next
      }
      const next = new Map(current)
      next.set(invitationId, { decision, error })

      return next
    })
  }

  // Discard an invitation's visible refusal when leaving it. Returning later
  // must not resurrect stale state; the mutation toast already reported it.
  useEffect(() => {
    return () => {
      setRefusals((current) => {
        if (!current.has(vaultId)) return current
        const next = new Map(current)
        next.delete(vaultId)

        return next
      })
    }
  }, [vaultId])

  const accept = useAcceptInvitation({
    request: { context },
    mutation: {
      retry: false,
      onMutate: (variables) => {
        if (!isSelected(context)) return
        startDeciding(variables.invitationId, 'accept')
      },
      onSettled: (_data, error, variables) => {
        if (!isSelected(context)) return
        finishDeciding(variables.invitationId, 'accept', error)
      },
      onError: async (error, variables) => {
        if (!isSelected(context)) return
        await decisionRefused(variables.invitationId)
        if (!isSelected(context)) return
        toast.error(<TranslatedText translationKey="signing:acceptVaultFailed" values={{ id: shortId(variables.invitationId) }} />, {
          description: <ToastErrorDescription error={error} />,
        })
      },
      onSuccess: async (response, variables) => {
        if (!isSelected(context)) return
        await decisionSettled(response, variables.invitationId)
        if (!isSelected(context)) return
        toast.success(<TranslatedText translationKey="signing:vaultJoined" values={{ id: shortId(variables.invitationId) }} />, {
          description: <TranslatedText translationKey="signing:theNodeCreatedAKeyShareThisVaultS" />,
        })
      },
    },
  })
  const reject = useRejectInvitation({
    request: { context },
    mutation: {
      retry: false,
      onMutate: (variables) => {
        if (!isSelected(context)) return
        startDeciding(variables.invitationId, 'reject')
      },
      onSettled: (_data, error, variables) => {
        if (!isSelected(context)) return
        finishDeciding(variables.invitationId, 'reject', error)
      },
      onError: async (error, variables) => {
        if (!isSelected(context)) return
        await decisionRefused(variables.invitationId)
        if (!isSelected(context)) return
        toast.error(<TranslatedText translationKey="signing:rejectVaultFailed" values={{ id: shortId(variables.invitationId) }} />, {
          description: <ToastErrorDescription error={error} />,
        })
      },
      onSuccess: async (response, variables) => {
        if (!isSelected(context)) return
        await decisionSettled(response, variables.invitationId)
        if (!isSelected(context)) return
        toast.warning(<TranslatedText translationKey="signing:vaultRejected" values={{ id: shortId(variables.invitationId) }} />, {
          description: <TranslatedText translationKey="signing:theVaultWillBeAssembledWithoutThisNode" />,
        })
      },
    },
  })
  // Only this invitation's decision affects the visible controls and notice.
  const isAccepting = deciding.get(vaultId) === 'accept'
  const isRejecting = deciding.get(vaultId) === 'reject'
  const isDeciding = isAccepting || isRejecting
  const refusal = refusals.get(vaultId)

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button
          className="text-destructive hover:bg-danger-bg"
          disabled={isDeciding}
          onClick={() => {
            reject.mutate({ invitationId: vaultId })
          }}
          type="button"
          variant="outline"
        >
          {isRejecting ? t('rejecting') : t('decline')}
        </Button>
        <span className="text-muted-foreground flex-1 text-sm">{t('theResponseIsIrreversibleAndWillBeRecordedIn')}</span>
        <Button
          disabled={isDeciding}
          onClick={() => {
            accept.mutate({ invitationId: vaultId })
          }}
          type="button"
        >
          {isAccepting ? t('joining') : t('joinVault')}
        </Button>
      </div>
      <MutationNotice
        context={refusal?.decision === 'reject' ? t('couldNotRejectTheVault') : t('couldNotAcceptTheVault')}
        error={refusal?.error}
      />
    </>
  )
}

export function VaultRoute() {
  const { t } = useTranslation('signing')
  const { context, session } = useSession()
  const { vaultId } = useParams({ from: '/nodes/$nodeKey/vaults/$vaultId' })
  const ownSignerId = useOwnSignerId()
  const query = useGetVault(vaultId, { request: { context } })
  const vault = query.data ? successData(query.data).item : undefined
  const now = useNow(vault?.state === 'invited')

  // Participant identities remain stable across the per-second clock tick.
  // Work routes deliberately omit the privileged signer identity read.
  const participants = useMemo(() => (vault ? lettered(vault, ownSignerId) : []), [vault, ownSignerId])
  const tokens = vault ? ruleTokens(participants, vault.access_rule.threshold_k) : []
  const rule = vault ? ruleText(participants, vault.access_rule.threshold_k) : ''
  const role = ownRole(participants)
  const invited = vault?.state === 'invited'
  const clock = vault ? clockOf(vault.received_at, vault.expires_at, now) : undefined

  return (
    <section aria-labelledby="vault-title" className="max-w-[900px]">
      <PageHeader
        back={{ label: t('vaults'), to: '/vaults' }}
        badge={vault && !invited ? <StateBadge label={vaultStateCaption(vault.state)} tone={vaultStateTone(vault.state)} /> : undefined}
        summary={
          role === 'required'
            ? t('youAreARequiredParticipantTheVaultCannotSign')
            : role === 'additional'
              ? t('youCanBeBypassedSigningCanFinishWithoutThis')
              : undefined
        }
        title={invited ? t('vaultInvitation') : t('vault')}
        titleId="vault-title"
      />

      <QueryState emptyDescription="" error={query.error} errorContext={t('vaultUnavailable')} isEmpty={false} isError={query.isError} isPending={query.isPending} />

      {vault && clock ? (
        <>
          {invited ? (
            <ClockCard
              clock={clock}
              note={t('receivedExpires', { received: formatTimestamp(vault.received_at), expires: formatTimestamp(vault.expires_at) })}
              title={windowTitle(clock, t('responseWindow'))}
            />
          ) : null}

          <Card>
            <CardContent>
              <KeyValueList
                entries={[
                  { label: t('manifestHash'), value: <CopyValue value={vault.vault_hash} /> },
                  { label: t('vaultId'), value: <CopyValue value={vault.vault_id} /> },
                  {
                    label: t('accessRule'),
                    value: (
                      <>
                        <span className="flex flex-wrap items-center gap-2 font-mono text-lg">
                          {tokens.map((token, index) => (
                            <span
                              className={cn(
                                token.kind === 'operator' ? 'text-muted-foreground' : 'font-bold',
                                token.you && 'text-brand',
                              )}
                              key={`${token.text}-${String(index)}`}
                            >
                              {token.text}
                            </span>
                          ))}
                        </span>
                        <span className="text-muted-foreground mt-1 block text-sm">{rule}</span>
                      </>
                    ),
                  },
                  ...(invited
                    ? []
                    : [
                        { label: t('received'), value: formatTimestamp(vault.received_at) },
                        { label: t('decided'), value: formatTimestamp(vault.decided_at) },
                      ]),
                ]}
              />

              <div className="border-border mt-5 border-t pt-5">
                <SectionTitle>{t('participants')}</SectionTitle>
                <ParticipantsTable participants={participants} />
              </div>

              {invited && canAccessOwner(session) ? <OwnerInvitationDecision vaultId={vaultId} /> : null}
            </CardContent>
          </Card>
        </>
      ) : null}
    </section>
  )
}
