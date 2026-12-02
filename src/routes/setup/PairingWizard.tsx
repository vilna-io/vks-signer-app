import type { MouseEventHandler } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import { isSelected } from '@/auth/sessionContext'
import { useSession } from '@/auth/SessionProvider'
import { useQueryClient } from '@tanstack/react-query'
import { type SyntheticEvent, useRef, useState } from 'react'
import { toast } from 'sonner'

import {
  getGetHubPairingQueryKey,
  invalidateGetHubPairing,
  beginHubPairing,
  useCancelHubPairing,
  useConfirmHubPairing,
} from '@/api/generated/hub-pairing/hub-pairing'
import type { HubPairing, PendingHubPairing, Status } from '@/api/generated/models'
import {
  getGetSettingsQueryKey,
  invalidateGetSettings,
  useUpdateSettings,
} from '@/api/generated/settings/settings'
import { invalidateGetStatus } from '@/api/generated/status/status'
import { successData } from '@/app/apiResponse'
import { remainingText, useNow } from '@/app/clock'
import { absentValue, formatTimestamp, hasElapsed } from '@/app/format'
import { problemHeadline, problemView, transportFailureMessage } from '@/app/problem'
import { CopyValue } from '@/components/CopyValue'
import { Field } from '@/components/Field'
import { MutationNotice } from '@/components/MutationNotice'
import { Notice, ProblemNotice } from '@/components/Notice'
import { PageHeader } from '@/components/PageHeader'
import { SectionTitle } from '@/components/SectionTitle'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type Step = 1 | 2 | 3

const STEP_LABELS: Record<Step, string> = { 1: 'setup.steps.settings', 2: 'setup.steps.connection', 3: 'setup.steps.verification' }

function pendingProjection(pairing: HubPairing | undefined): PendingHubPairing | undefined {
  return pairing?.state === 'pending_confirmation' ? pairing : undefined
}

// The enrollment contract promises that every valid retry of one token returns
// the same Hub projection. Two projections of the same pending enrollment that
// disagree in any field are therefore a substitution signal, and confirmation is
// withheld until the manager begins again.
function divergentFields(begun: PendingHubPairing, current: PendingHubPairing): string[] {
  const comparisons: [string, string, string][] = [
    ['fields.hubId', begun.hub_id, current.hub_id],
    ['setup.divergent.identityPublicKey', begun.identity_public_key, current.identity_public_key],
    ['setup.divergent.identityFingerprint', begun.identity_fingerprint, current.identity_fingerprint],
    ['setup.divergent.endpoint', begun.endpoint, current.endpoint],
    ['setup.divergent.challenge', begun.challenge, current.challenge],
    ['setup.divergent.expiresAt', begun.expires_at, current.expires_at],
  ]
  return comparisons.filter(([, mine, theirs]) => mine !== theirs).map(([label]) => label)
}

function expiresLabel(pending: PendingHubPairing | undefined, isPendingExpired: boolean, now: number): string {
  if (!pending) return ''
  if (isPendingExpired) return i18n.t('management:setup.expiredAt', { time: formatTimestamp(pending.expires_at) })

  const expiresMs = Date.parse(pending.expires_at)
  if (Number.isNaN(expiresMs)) return formatTimestamp(pending.expires_at)
  return i18n.t('management:setup.expiresIn', { remaining: remainingText(expiresMs - now), time: formatTimestamp(pending.expires_at) })
}

function StepBar({ step }: { step: Step }) {
  const { t } = useTranslation('management')
  const steps: Step[] = [1, 2, 3]
  return (
    <div className="mb-6">
      <div className="grid grid-cols-3 gap-1.5">
        {steps.map((item) => (
          <span className={cn('h-1 rounded-full', item <= step ? 'bg-primary' : 'bg-border')} key={item} />
        ))}
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-xs">
        {steps.map((item) => (
          <span className={cn(item === step ? 'font-bold' : 'text-muted-foreground')} key={item}>
            {t(STEP_LABELS[item])}
          </span>
        ))}
      </div>
    </div>
  )
}

interface PairingWizardProps {
  // The one read that failed, if any, already ordered by what it costs the
  // manager: pairing first, then settings, then status.
  failure?: { context: string; error: unknown }
  // Re-reads pairing, settings and status. The wizard owns no read of its
  // own, so the only honest retry is the caller's.
  onSettings: MouseEventHandler<HTMLButtonElement>
  onRetry: () => void
  pairing: HubPairing | undefined
  pairingUpdatedAt: number
  refreshing: boolean
  status: Status | undefined
  storedName: string | undefined
}

export function PairingWizard({
  failure,
  onRetry,
  onSettings,
  pairing,
  pairingUpdatedAt,
  refreshing,
  status,
  storedName,
}: PairingWizardProps) {
  const { t } = useTranslation('management')
  const { context } = useSession()
  const queryClient = useQueryClient()
  const pairingQueryKey = getGetHubPairingQueryKey()
  const settingsQueryKey = getGetSettingsQueryKey()
  const now = useNow()
  const [draftName, setDraftName] = useState<string | undefined>(undefined)
  // Back from step 2 reopens the name form even when a name already exists.
  const [editingName, setEditingName] = useState(false)
  const [enrollmentToken, setEnrollmentToken] = useState('')
  const [begunPairing, setBegunPairing] = useState<PendingHubPairing | undefined>(undefined)
  const [protocolOpen, setProtocolOpen] = useState(false)

  const settlePairingCaches = async () => {
    if (!isSelected(context)) return
    await queryClient.cancelQueries({ queryKey: pairingQueryKey })
    if (!isSelected(context)) return
    await Promise.all([invalidateGetHubPairing(queryClient), invalidateGetStatus(queryClient)])
  }

  const updateSettings = useUpdateSettings({
    request: { context },
    mutation: {
      retry: false,
      onSuccess: async (response) => {
        if (!isSelected(context)) return
        setDraftName(undefined)
        setEditingName(false)
        await queryClient.cancelQueries({ queryKey: settingsQueryKey })
        if (!isSelected(context)) return
        queryClient.setQueryData(settingsQueryKey, response)
        await Promise.all([invalidateGetSettings(queryClient), invalidateGetStatus(queryClient)])
      },
    },
  })
  const [beginPairing, setBeginPairing] = useState({ isPending: false, submittedAt: 0 })
  const beginning = useRef(false)
  async function beginEnrollment(enrollment: string) {
    if (beginning.current || !isSelected(context)) return
    beginning.current = true
    setBeginPairing({ isPending: true, submittedAt: Date.now() })
    try {
      const response = await beginHubPairing({ enrollment_token: enrollment }, { context, secret: true })
      if (!isSelected(context)) return
      setBegunPairing(successData(response).item)
      await settlePairingCaches()
      if (!isSelected(context)) return
      toast.success(<PairingToastText textKey="setup.hubReceived" />, { description: <PairingToastText textKey="setup.verifyThenFinish" /> })
    } catch (error) {
      if (!isSelected(context)) return
      const view = problemView(error)
      if (view) {
        toast.error(<PairingToastText textKey="setup.tokenRejected" />, {
          closeButton: true,
          description: `${problemHeadline(view)}${view.detail === '' ? '' : `. ${view.detail}`}`,
          duration: Infinity,
        })
      } else {
        toast.warning(<PairingToastText textKey="setup.hubUnavailable" />, { description: <PairingToastText textKey={transportFailureMessage} /> })
      }
    } finally {
      beginning.current = false
      if (isSelected(context)) setBeginPairing((current) => ({ ...current, isPending: false }))
    }
  }
  const confirmPairing = useConfirmHubPairing({
    request: { context },
    mutation: {
      retry: false,
      onSuccess: async (response) => {
        if (!isSelected(context)) return
        setBegunPairing(undefined)
        await queryClient.cancelQueries({ queryKey: pairingQueryKey })
        if (!isSelected(context)) return
        queryClient.setQueryData(pairingQueryKey, response)
        await Promise.all([invalidateGetHubPairing(queryClient), invalidateGetStatus(queryClient)])
        if (!isSelected(context)) return
        toast.success(<PairingToastText textKey="setup.connected" />)
      },
    },
  })
  const cancelPairing = useCancelHubPairing({
    request: { context },
    mutation: {
      retry: false,
      onSuccess: async () => {
        if (!isSelected(context)) return
        setBegunPairing(undefined)
        await settlePairingCaches()
      },
    },
  })

  const serverPending = pendingProjection(pairing)
  // The projection this browser received from `begin` is authoritative the
  // moment it arrives; a pending attempt the API holds without a begin in this
  // session is equally confirmable.
  const pending = begunPairing ?? serverPending
  const divergent = begunPairing && serverPending ? divergentFields(begunPairing, serverPending) : []
  const isPendingExpired = hasElapsed(pending?.expires_at, now)
  const isBegunAttemptGone =
    begunPairing !== undefined && pairing?.state === 'unpaired' && pairingUpdatedAt > beginPairing.submittedAt
  const isActionPending = beginPairing.isPending || confirmPairing.isPending || cancelPairing.isPending

  const step: Step = pending ? 3 : storedName === undefined || editingName ? 1 : 2
  // The token form acts on the node's pairing state, so it is withheld unless
  // that state is known and still open. A read that never landed says nothing
  // about it; a projection that already reads `paired` says the opposite, which
  // is reachable here only when the status read failed and the node's own page
  // could not be shown in place of this wizard. An attempt begun in this tab is
  // its own evidence and keeps step 3 alive across either failure.
  const canBeginPairing = begunPairing !== undefined || (pairing !== undefined && pairing.state !== 'paired')
  const nameField = draftName ?? storedName ?? ''
  const trimmedName = nameField.trim()
  const nameLength = Array.from(trimmedName).length

  function saveName(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault()
    if (trimmedName === '') return
    if (trimmedName === storedName) {
      setEditingName(false)
      return
    }
    updateSettings.mutate({ data: { name: trimmedName } })
  }

  function submitToken(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault()
    if (enrollmentToken === '') return
    void beginEnrollment(enrollmentToken)
    // The token leaves the field the moment it is submitted: this application
    // holds it for exactly one request and never writes it anywhere else.
    setEnrollmentToken('')
  }

  const expiresText = expiresLabel(pending, isPendingExpired, now)

  return (
    <section aria-labelledby="setup-title" className="max-w-[1060px]">
      <PageHeader title={t('setup.title')} titleId="setup-title" actions={<Button variant="outline" onClick={onSettings}>{t('settings.title')}</Button>} />
      <StepBar step={step} />

      {failure ? (
        <div className="mb-4">
          <ProblemNotice context={failure.context} error={failure.error} />
        </div>
      ) : null}

      {step === 1 ? (
        <Card>
          <CardContent>
            <form className="flex flex-col gap-2" onSubmit={saveName}>
              <Label htmlFor="node-name">{t('fields.nodeName')}</Label>
              <Input
                autoComplete="off"
                className="max-w-[360px]"
                id="node-name"
                maxLength={64}
                onChange={(event) => {
                  setDraftName(event.currentTarget.value)
                }}
                placeholder="owner-node"
                spellCheck={false}
                value={nameField}
              />
              {nameLength >= 48 ? (
                <p className="text-muted-foreground max-w-[360px] text-right font-mono text-xs">{String(nameLength)}/64</p>
              ) : null}
              <p className="text-muted-foreground max-w-[64ch] text-sm">{t('setup.nameDescription')}</p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <span className="text-muted-foreground flex-1 text-sm">
                  {trimmedName === ''
                    ? t('setup.nameRequired')
                    : t('setup.nameEditable')}
                </span>
                <Button disabled={trimmedName === '' || updateSettings.isPending} type="submit">
                  {updateSettings.isPending ? t('actions.saving') : t('setup.saveContinue')}
                </Button>
              </div>
            </form>
            <MutationNotice context={t('setup.saveNameFailed')} error={updateSettings.error} />
          </CardContent>
        </Card>
      ) : null}

      {step === 2 && canBeginPairing ? (
        <Card>
          <CardContent>
            <SectionTitle>{t('setup.operatorToken')}</SectionTitle>
            <p className="text-muted-foreground max-w-[60ch] text-sm">{t('setup.tokenWarning')}</p>
            <form className="mt-5 flex flex-col gap-2" onSubmit={submitToken}>
              <Label htmlFor="enrollment-token">{t('setup.enrollmentToken')}</Label>
              <Input
                autoComplete="off"
                className="max-w-[520px] font-mono"
                id="enrollment-token"
                onChange={(event) => {
                  setEnrollmentToken(event.currentTarget.value.trim())
                }}
                placeholder="vksenroll:v1:…"
                spellCheck={false}
                type="password"
                value={enrollmentToken}
              />
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => {
                    setEditingName(true)
                  }}
                  type="button"
                  variant="outline"
                >{t('actions.back')}</Button>
                <span className="text-muted-foreground flex-1 text-sm">
                  {enrollmentToken === ''
                    ? t('setup.tokenDescription')
                    : t('setup.tokenSingleUse')}
                </span>
                <Button disabled={enrollmentToken === '' || isActionPending} type="submit">
                  {beginPairing.isPending ? t('setup.contacting') : t('setup.getHub')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Keep recovery controls visible when pairing is missing or unreadable. */}
      {step === 2 && !canBeginPairing ? (
        <Card>
          <CardContent>
            <p className="text-muted-foreground max-w-[60ch] text-sm">
              {pairing?.state === 'paired'
                ? t('setup.pairedReadFailed')
                : t('setup.pairingUnread')}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                onClick={() => {
                  setEditingName(true)
                }}
                type="button"
                variant="outline"
              >{t('actions.back')}</Button>
              <Button disabled={refreshing} onClick={onRetry} type="button">{t('actions.retry')}</Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === 3 && pending ? (
        <div className="flex flex-col gap-4">
          {divergent.length > 0 ? (
            <Notice title={t('setup.divergentTitle')} tone="error">
              <p>{t('setup.divergentDescription', { fields: divergent.map((key) => t(key)).join(', ') })}</p>
            </Notice>
          ) : null}
          {begunPairing ? null : (
            <Notice title={t('setup.existingTitle')} tone="info">
              <p>{t('setup.existingDescription')}</p>
            </Notice>
          )}
          {isBegunAttemptGone ? (
            <Notice title={t('setup.goneTitle')} tone="warning">
              <p>{t('setup.goneDescription')}</p>
            </Notice>
          ) : null}
          {isPendingExpired ? (
            <Notice title={t('setup.expiredTitle')} tone="warning">
              <p>{t('setup.expiredDescription')}</p>
            </Notice>
          ) : null}

          <Card>
            <CardContent>
              <SectionTitle>{t('setup.verifyHub')}</SectionTitle>
              <p className="text-muted-foreground max-w-[64ch] text-sm">{t('setup.fingerprintDescription')}</p>
              <div className="mt-5 grid gap-x-10 gap-y-5 sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-3.5">
                  <span className="text-muted-foreground text-xs font-bold tracking-wide uppercase">{t('setup.hub')}</span>
                  <Field label={t('fields.fingerprint')} value={<CopyValue className="text-base font-semibold" value={pending.identity_fingerprint} />} />
                  <Field label={t('fields.hubId')} value={<CopyValue value={pending.hub_id} />} />
                  <Field label={t('fields.address')} value={<CopyValue value={pending.endpoint} />} />
                  <Field
                    label={t('setup.attemptExpiry')}
                    value={<span className={isPendingExpired ? 'text-warning' : undefined}>{expiresText}</span>}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-3.5">
                  <span className="text-muted-foreground text-xs font-bold tracking-wide uppercase">{t('setup.thisNode')}</span>
                  <Field label={t('fields.name')} value={<span className="font-semibold">{storedName ?? absentValue}</span>} />
                  {status ? (
                    <>
                      <Field label={t('fields.identifier')} value={<CopyValue value={status.signer_id} />} />
                      <Field label={t('fields.identityFingerprint')} value={<CopyValue value={status.identity_fingerprint} />} />
                      <Field label={t('fields.encryptionFingerprint')} value={<CopyValue value={status.encryption_fingerprint} />} />
                    </>
                  ) : null}
                </div>
              </div>
              <Collapsible className="mt-4" onOpenChange={setProtocolOpen} open={protocolOpen}>
                <CollapsibleTrigger asChild>
                  <Button className="text-brand px-0" size="sm" type="button" variant="link">{t('setup.protocolDetails')}</Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="bg-secondary mt-2 grid gap-x-5 gap-y-2 rounded-xl px-3.5 py-3 text-xs sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                    <span className="text-muted-foreground">{t('fields.identityPublicKey')}</span>
                    <span className="font-mono break-all">{pending.identity_public_key}</span>
                    <span className="text-muted-foreground">{t('setup.challenge')}</span>
                    <span className="font-mono break-all">{pending.challenge}</span>
                  </div>
                </CollapsibleContent>
              </Collapsible>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button
                  disabled={isActionPending}
                  onClick={() => {
                    cancelPairing.mutate()
                  }}
                  type="button"
                  variant="outline"
                >
                  {cancelPairing.isPending ? t('setup.cancelling') : t('setup.cancelAttempt')}
                </Button>
                <span className="text-muted-foreground flex-1 text-sm">{t('setup.confirmationDescription')}</span>
                <Button
                  disabled={isActionPending || divergent.length > 0}
                  onClick={() => {
                    confirmPairing.mutate()
                  }}
                  type="button"
                >
                  {confirmPairing.isPending ? t('setup.confirming') : t('setup.finish')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <MutationNotice context={t('setup.confirmFailed')} error={confirmPairing.error} />
      <MutationNotice context={t('setup.cancelFailed')} error={cancelPairing.error} />
    </section>
  )
}

function PairingToastText({ textKey }: { textKey: string }) {
  const { t } = useTranslation('management')
  return t(textKey)
}
