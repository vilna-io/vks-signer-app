import { useTranslation } from 'react-i18next'

import { useGetHubSupport } from '@/api/generated/status/status'
import type { HubSupport, HubSupportPolicy } from '@/api/generated/models'
import { successData } from '@/app/apiResponse'
import { clockOf, useNow } from '@/app/clock'
import { formatTimestamp, hasElapsed } from '@/app/format'
import {
  hubSupportCardId,
  hubSupportQueryOptions,
  hubSupportState,
  knownHubSupportReason,
  minorLine,
  shellNoticeKind,
  signerAndUIUpdateCommand,
  signerUpdateCommand,
  uiLineBehind,
  updateInstructionsURL,
  updateTarget,
} from '@/app/hubSupport'
import { appRelease } from '@/app/release'
import { hubSupportStateTone } from '@/app/tone'
import { useSession } from '@/auth/SessionProvider'
import { CopyValue } from '@/components/CopyValue'
import { CountdownInline } from '@/components/Countdown'
import { KeyValueList, type KeyValueEntry } from '@/components/KeyValueList'
import { Notice, ProblemNotice } from '@/components/Notice'
import { QueryState } from '@/components/QueryState'
import { SectionTitle } from '@/components/SectionTitle'
import { StateBadge } from '@/components/StateBadge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

// Text the Hub supplies (`detail`, policy notes) is rendered as a React text
// node only: never as markup or links, and wrapped anywhere so a long word
// cannot widen the card.
const HUB_TEXT = 'min-w-0 break-words [overflow-wrap:anywhere]'

// A command breaks only between its words, never inside a flag or a version.
const COMMAND = '[word-break:normal] break-words whitespace-pre-wrap'

// How the coordination Hub supports this node's release and, when it asks for
// an update, the command the operator runs in the node's deploy directory. The
// app never runs or schedules the update itself.
export function HubSupportCard() {
  const { t } = useTranslation('management')
  const { context } = useSession()
  const query = useGetHubSupport({ request: { context }, query: hubSupportQueryOptions })
  const support = query.data ? successData(query.data).item : undefined

  return (
    <Card aria-labelledby="hub-support-title" className="mt-4 scroll-mt-24 gap-0 overflow-hidden py-0" id={hubSupportCardId} role="region">
      <CardHeader className="bg-secondary border-border flex flex-row flex-wrap items-center gap-x-4 gap-y-2 border-b py-4">
        <CardTitle className="text-base" id="hub-support-title">{t('hubSupport.title')}</CardTitle>
        {support ? <StateBadge label={t(stateLabelKey(support))} tone={hubSupportStateTone(support.state)} /> : null}
      </CardHeader>
      <CardContent className="min-w-0 space-y-5 py-5">
        {support ? (
          <>
            {/* A failed refresh keeps the last answer on screen, marked as such. */}
            {query.isError ? <ProblemNotice context={t('hubSupport.refreshFailed')} error={query.error} /> : null}
            <HubSupportDetails support={support} />
          </>
        ) : (
          <QueryState emptyDescription="" error={query.error} errorContext={t('hubSupport.unavailable')} isEmpty={false} isError={query.isError} isPending={query.isPending} />
        )}
      </CardContent>
    </Card>
  )
}

// A node the Hub never answered and a state this app does not recognise are
// both `unknown`; `observed_at` tells them apart.
function stateLabelKey(support: HubSupport): string {
  const state = hubSupportState(support.state)
  if (state === 'unknown') return support.observed_at === undefined ? 'hubSupport.states.noAnswer' : 'hubSupport.states.unknown'
  return `hubSupport.states.${state}`
}

function HubSupportDetails({ support }: { support: HubSupport }) {
  const { t } = useTranslation('management')
  const state = hubSupportState(support.state)
  const app = appRelease()
  const appLine = minorLine(app)
  const nodeLine = minorLine(support.release_version)
  const lineDiffers = appLine !== undefined && nodeLine !== undefined && appLine !== nodeLine
  const absent = t('hubSupport.notAnnounced')

  const entries: KeyValueEntry[] = [
    { label: t('hubSupport.nodeRelease'), monospace: support.release_version !== undefined, value: support.release_version ?? absent },
    { label: t('hubSupport.appRelease'), monospace: app !== '0.0.0', value: app === '0.0.0' ? t('hubSupport.developmentBuild', { release: app }) : app },
  ]
  if (state === 'unknown' && support.state !== 'unknown') {
    entries.push({ label: t('hubSupport.reportedState'), monospace: true, value: support.state })
  }
  if (support.latest_release !== undefined) entries.push({ label: t('hubSupport.latestRelease'), monospace: true, value: support.latest_release })
  if (support.minimum_release !== undefined) entries.push({ label: t('hubSupport.minimumRelease'), monospace: true, value: support.minimum_release })
  if (support.supported_until !== undefined) {
    entries.push({ label: t('hubSupport.supportedUntil'), value: <Deadline observedAt={support.observed_at} value={support.supported_until} /> })
  }
  if (support.reason !== undefined && support.reason !== '') entries.push({ label: t('hubSupport.reason'), value: <Reason reason={support.reason} /> })
  if (support.detail !== undefined && support.detail !== '') {
    entries.push({ label: t('hubSupport.detail'), value: <span className={HUB_TEXT}>{support.detail}</span> })
  }
  entries.push({ label: t('hubSupport.observedAt'), value: support.observed_at === undefined ? t('hubSupport.noAnswer') : formatTimestamp(support.observed_at) })

  return (
    <>
      <StateNotice support={support} />
      {lineDiffers ? (
        <Notice title={t('hubSupport.lineDiffersTitle')} tone="warning">
          <p>{t('hubSupport.lineDiffers', { app: appLine, node: nodeLine })}</p>
        </Notice>
      ) : null}
      <KeyValueList entries={entries} />
      {state === 'update_available' || state === 'update_required' ? <UpdateCommand support={support} /> : null}
      {support.policy ? <PolicyTable policy={support.policy} currentLine={nodeLine} /> : null}
    </>
  )
}

function StateNotice({ support }: { support: HubSupport }) {
  const { t } = useTranslation('management')
  const state = hubSupportState(support.state)
  const now = useNow(support.supported_until !== undefined)
  const deadline = support.supported_until
  const passed = hasElapsed(deadline, now)
  if (state === 'update_required') {
    return (
      <Notice title={t('hubSupport.notice.refusedTitle')} tone="error">
        <p>{support.minimum_release === undefined ? t('hubSupport.notice.refused') : t('hubSupport.notice.refusedMinimum', { release: support.minimum_release })}</p>
      </Notice>
    )
  }
  if (state === 'update_available') {
    if (support.update_required) {
      return (
        <Notice title={t('hubSupport.notice.mandatoryTitle')} tone="warning">
          <p>{deadline === undefined ? t('hubSupport.notice.mandatory') : t(passed ? 'hubSupport.notice.mandatoryPassed' : 'hubSupport.notice.mandatoryUntil', { time: formatTimestamp(deadline) })}</p>
        </Notice>
      )
    }
    // The same condition that raises the shell notice turns this one to a warning.
    return (
      <Notice title={t('hubSupport.notice.availableTitle')} tone={shellNoticeKind(support, now) === 'deadline' ? 'warning' : 'info'}>
        <p>{deadline === undefined ? t('hubSupport.notice.available') : t(passed ? 'hubSupport.notice.availablePassed' : 'hubSupport.notice.availableUntil', { time: formatTimestamp(deadline) })}</p>
      </Notice>
    )
  }
  if (state === 'unknown') {
    return support.observed_at === undefined ? (
      <Notice title={t('hubSupport.notice.noAnswerTitle')} tone="warning">
        <p>{t('hubSupport.notice.noAnswer')}</p>
      </Notice>
    ) : (
      <Notice title={t('hubSupport.notice.unknownTitle')} tone="warning">
        <p>{t('hubSupport.notice.unknown')}</p>
      </Notice>
    )
  }
  return null
}

function Reason({ reason }: { reason: string }) {
  const { t } = useTranslation('management')
  const known = knownHubSupportReason(reason)
  return known === undefined ? <code className={`font-mono text-sm ${HUB_TEXT}`}>{reason}</code> : <>{t(`hubSupport.reasons.${known}`)}</>
}

// The absolute time, and while it is still ahead, the shared countdown.
function Deadline({ observedAt, value }: { observedAt: string | undefined; value: string }) {
  const { t } = useTranslation('management')
  const now = useNow()
  const time = formatTimestamp(value)
  const deadline = Date.parse(value)
  if (Number.isNaN(deadline)) return <>{time}</>
  if (deadline <= now) return <>{t('hubSupport.deadlinePassed', { time })}</>
  return (
    <span className="flex w-fit flex-col gap-1.5">
      <span>{time}</span>
      <CountdownInline clock={clockOf(observedAt ?? '', value, now)} />
    </span>
  )
}

function UpdateCommand({ support }: { support: HubSupport }) {
  const { t } = useTranslation('management')
  const target = updateTarget(support)
  const app = appRelease()
  const withUI = target !== undefined && uiLineBehind(app, target)
  const instructions = (
    <a className="text-brand font-medium underline-offset-4 hover:underline" href={updateInstructionsURL} rel="noopener noreferrer" target="_blank">
      {t('hubSupport.command.instructions')}
    </a>
  )

  return (
    <div className="space-y-3">
      <SectionTitle>{t('hubSupport.command.title')}</SectionTitle>
      {target === undefined ? (
        <p>{t('hubSupport.command.noTarget')}</p>
      ) : (
        <>
          <p>{t('hubSupport.command.run', { release: target })}</p>
          <div className="bg-secondary rounded-lg px-4 py-3">
            <CopyValue className={COMMAND} label={t('hubSupport.command.copy')} value={signerUpdateCommand(target)} />
          </div>
          {withUI ? (
            <>
              <p>{t('hubSupport.command.withUI', { app: minorLine(app), target: minorLine(target) })}</p>
              <div className="bg-secondary rounded-lg px-4 py-3">
                <CopyValue className={COMMAND} label={t('hubSupport.command.copyWithUI')} value={signerAndUIUpdateCommand(target)} />
              </div>
            </>
          ) : null}
          <p className="text-muted-foreground text-sm">{t('hubSupport.command.safety')}</p>
        </>
      )}
      <p className="text-sm">{instructions}</p>
    </div>
  )
}

function PolicyTable({ currentLine, policy }: { currentLine: string | undefined; policy: HubSupportPolicy }) {
  const { t } = useTranslation('management')
  if (policy.lines.length === 0) return null
  return (
    <div className="min-w-0 space-y-2">
      <SectionTitle>{t('hubSupport.policy.title')}</SectionTitle>
      <p className="text-muted-foreground text-sm">{t('hubSupport.policy.issuedAt', { time: formatTimestamp(policy.issued_at) })}</p>
      <div className="border-border overflow-hidden rounded-lg border">
        <Table className="min-w-[44rem]">
          <TableHeader className="bg-secondary">
            <TableRow>
              <TableHead>{t('hubSupport.policy.line')}</TableHead>
              <TableHead>{t('hubSupport.policy.releasedAt')}</TableHead>
              <TableHead>{t('hubSupport.policy.supportedUntil')}</TableHead>
              <TableHead>{t('hubSupport.policy.latestPatch')}</TableHead>
              <TableHead>{t('hubSupport.policy.minimumPatch')}</TableHead>
              <TableHead>{t('hubSupport.policy.note')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {policy.lines.map((line) => (
              <TableRow key={line.line}>
                <TableCell className="font-mono">
                  {line.line}
                  {line.line === currentLine ? <span className="text-muted-foreground ml-2 font-sans text-xs">{t('hubSupport.policy.current')}</span> : null}
                </TableCell>
                <TableCell>{formatTimestamp(line.released_at)}</TableCell>
                <TableCell>{line.supported_until === undefined ? t('hubSupport.policy.noEnd') : formatTimestamp(line.supported_until)}</TableCell>
                <TableCell className="font-mono">{`${line.line}.${String(line.latest_patch)}`}</TableCell>
                <TableCell>
                  {line.minimum_patch === undefined ? '—' : (
                    <>
                      <span className="font-mono">{`${line.line}.${String(line.minimum_patch)}`}</span>
                      {line.minimum_patch_from === undefined ? null : (
                        <span className="text-muted-foreground block text-xs">{t('hubSupport.policy.from', { time: formatTimestamp(line.minimum_patch_from) })}</span>
                      )}
                    </>
                  )}
                </TableCell>
                <TableCell className="max-w-64 min-w-40 whitespace-normal">
                  {line.detail === undefined || line.detail === '' ? '—' : <span className={HUB_TEXT}>{line.detail}</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
