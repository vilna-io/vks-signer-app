import { TranslatedText } from '@/components/TranslatedText'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import { isSelected } from '@/auth/sessionContext'
import { retrySessionQuery } from '@/auth/sessionClient'
import { useSession } from '@/auth/SessionProvider'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { getGetAccountQueryOptions } from '@/api/generated/account/account'
import type { Account } from '@/api/generated/models'
import { successData } from '@/app/apiResponse'
import { shortId } from '@/app/chains'
import { parseClaim, type ClaimFields } from '@/app/claim'
import { chainFamilyCaption, formatText } from '@/app/format'
import { problemView } from '@/app/problem'
import { Notice, ProblemNotice } from '@/components/Notice'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

interface ComparisonRow {
  key: string
  label: string
  claim: string
  local: string | undefined
  match: boolean
}

// The claim carries the digest without its prefix, the account carries it with
// one; both are compared and shown as full `sha256:` values so the two read
// alike. An absent address or certificate cannot match a claim that has one.
// With a context account the first row is the account itself: the verdict can
// say the claim is about a different one, and the list has to show which.
function comparisonRows(claim: ClaimFields, account: Account, contextAccountId: string | undefined): ComparisonRow[] {
  const address = typeof account.address === 'string' ? account.address : undefined
  const certificate = typeof account.certificate_hash === 'string' ? account.certificate_hash : undefined
  // EVM hex addresses differ in checksum casing without differing in value.
  const addressMatch = account.address_format === 'evm'
    ? address?.toLowerCase() === claim.address.toLowerCase()
    : address === claim.address

  return [
    ...(contextAccountId === undefined
      ? []
      : [
          {
            key: 'account',
            label: i18n.t('signing:account'),
            claim: claim.accountId,
            local: contextAccountId,
            match: claim.accountId === contextAccountId,
          },
        ]),
    {
      key: 'format',
      label: i18n.t('signing:addressFormat'),
      claim: claim.format,
      local: account.address_format,
      match: claim.format === account.address_format,
    },
    { key: 'address', label: i18n.t('signing:address'), claim: claim.address, local: address, match: addressMatch },
    {
      key: 'certificate',
      label: i18n.t('signing:certificateHash'),
      claim: `sha256:${claim.certHash}`,
      local: certificate,
      match: claim.certHash === certificate?.replace(/^sha256:/u, ''),
    },
  ]
}

type Verdict = 'ok' | 'mismatch' | 'notfound' | 'context'

const VERDICTS: Record<Verdict, { title: string; note: string; className: string }> = {
  ok: {
    title: 'signing:addressMatches',
    note: 'signing:theHubSClaimDescribesTheSameAccountAnd',
    className: 'bg-success-bg text-success',
  },
  mismatch: {
    title: 'signing:addressDoesNotMatch',
    note: 'signing:doNotSendFundsGetTheClaimFromThe',
    className: 'bg-danger-bg text-destructive',
  },
  notfound: {
    title: 'signing:accountNotFoundOnThisNode',
    note: 'signing:theClaimDescribesAnAccountWhoseSharesThisNode',
    className: 'bg-warning-bg text-warning',
  },
  context: {
    title: 'signing:theClaimDescribesADifferentAccount',
    note: 'signing:verificationWasOpenedForOneAccountButTheClaim',
    className: 'bg-danger-bg text-destructive',
  },
}

function ComparisonList({ rows }: { rows: ComparisonRow[] }) {
  const { t } = useTranslation('signing')
  return (
    <div className="divide-border mt-2 flex flex-col divide-y">
      {rows.map((row) => (
        <div className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-3 py-3" key={row.key}>
          <span
            className={cn(
              'flex size-6 items-center justify-center rounded-full text-xs font-bold',
              row.match ? 'bg-success-bg text-success' : 'bg-danger-bg text-destructive',
            )}
          >
            {row.match ? <Check aria-hidden className="size-3.5" /> : <X aria-hidden className="size-3.5" />}
            <span className="sr-only">{row.match ? t('matches') : t('doesNotMatch')}</span>
          </span>
          <span className="min-w-0">
            <span className="text-muted-foreground block text-sm">{row.label}</span>
            <span className="block font-mono text-sm break-all">{row.claim}</span>
            {row.match ? null : (
              <span className="text-destructive block font-mono text-xs break-all">
                {t('onTheNode')} {formatText(row.local)}
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  )
}

interface ReconcilePanelProps {
  // The account the manager opened the check from, if any: the verdict then
  // also says whether the claim is about that account at all.
  contextAccountId?: string
}

export function ReconcilePanel({ contextAccountId }: ReconcilePanelProps) {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const [claimInput, setClaimInput] = useState('')
  const [parseError, setParseError] = useState<string | undefined>(undefined)
  // A verdict is kept together with the exact string it was computed for and
  // is bound to it below, so a result can never be shown beside, or read
  // against, a claim the manager has since replaced.
  const [submitted, setSubmitted] = useState<{ raw: string; fields: ClaimFields } | undefined>(undefined)

  const contextAccount = useQuery({
    ...getGetAccountQueryOptions(contextAccountId ?? '', { request: { context } }),
    enabled: contextAccountId !== undefined,
  })
  const contextItem = contextAccount.data ? successData(contextAccount.data).item : undefined

  // The account is read only after a well-formed claim is submitted, and a 404
  // is the answer this screen interprets, not a failure to retry away.
  const account = useQuery({
    ...getGetAccountQueryOptions(submitted?.fields.accountId ?? '', { request: { context } }),
    enabled: submitted !== undefined,
    retry: (failureCount, error) => problemView(error)?.status !== 404 && retrySessionQuery(failureCount, error),
  })
  const item = account.data ? successData(account.data).item : undefined
  const fields = submitted?.raw === claimInput ? submitted.fields : undefined
  const rows = fields && item ? comparisonRows(fields, item, contextAccountId) : []
  const unknown = account.isError && problemView(account.error)?.status === 404
  const foreignContext = fields !== undefined && contextAccountId !== undefined && fields.accountId !== contextAccountId

  function check(raw: string) {
    setClaimInput(raw)
    const parsed = parseClaim(raw)
    if ('error' in parsed) {
      setParseError(parsed.error)
      setSubmitted(undefined)
      return
    }
    setParseError(undefined)
    setSubmitted({ raw, fields: parsed.fields })
  }

  function updateClaimInput(next: string) {
    setClaimInput(next)
    setSubmitted(undefined)
    setParseError(undefined)
  }

  async function pasteAndCheck() {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!isSelected(context)) return
      if (text === '') {
        toast.warning(<TranslatedText translationKey="signing:clipboardIsEmpty" />, {
          description: <TranslatedText translationKey="signing:copyTheClaimFromTheHubOperatorAndTry" />,
        })
        return
      }
      check(text)
    } catch {
      if (!isSelected(context)) return
      toast.warning(<TranslatedText translationKey="signing:theBrowserDeniedClipboardAccess" />, {
        description: <TranslatedText translationKey="signing:pasteTheClaimIntoTheFieldManuallyAndSelect" />,
      })
    }
  }

  let verdict: Verdict | undefined
  if (fields && unknown) verdict = 'notfound'
  else if (fields && item && !account.isError) {
    verdict = foreignContext ? 'context' : rows.every((row) => row.match) ? 'ok' : 'mismatch'
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        {t('theHubOperatorProvidesAnAccountClaimPasteIt')}
      </p>

      {contextItem ? (
        <div className="bg-secondary flex flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-xl px-3.5 py-2.5">
          <span className="text-muted-foreground text-xs font-bold tracking-wide uppercase">{t('checkingAccount')}</span>
          <span className="font-mono text-sm break-all">{formatText(contextItem.address)}</span>
          <span className="text-muted-foreground text-sm">{chainFamilyCaption(contextItem.chain_family)}</span>
        </div>
      ) : null}

      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          check(claimInput)
        }}
      >
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              void pasteAndCheck()
            }}
            type="button"
          >
            {t('pasteAndCheck')}
          </Button>
          <Button disabled={claimInput.trim() === ''} type="submit" variant="outline">
            {account.isFetching ? t('checking') : t('check')}
          </Button>
          {claimInput === '' ? null : (
            <Button
              onClick={() => {
                updateClaimInput('')
              }}
              type="button"
              variant="ghost"
            >
              {t('clear')}
            </Button>
          )}
        </div>
        <Label className="sr-only" htmlFor="claim-input">
          {t('accountClaim')}
        </Label>
        <Textarea
          autoComplete="off"
          className="font-mono text-sm"
          id="claim-input"
          onChange={(event) => {
            updateClaimInput(event.currentTarget.value)
          }}
          placeholder={t('orPasteTheClaimHereManually')}
          rows={4}
          spellCheck={false}
          value={claimInput}
        />
        <p className="text-muted-foreground text-xs">
          {t('claimFormatVilnaVksV1AccountAccountFormatAddr')}
        </p>
      </form>

      {parseError ? (
        <Notice title={t('couldNotParseTheClaim')} tone="warning">
          <p>{t(parseError)}</p>
        </Notice>
      ) : null}

      {fields && account.isPending ? (
        <p aria-live="polite" className="text-muted-foreground text-sm">
          {t('readingTheAccountOnThisNode')}
        </p>
      ) : null}

      {fields && account.isError && !unknown ? (
        <ProblemNotice context={t('couldNotReadTheAccountOnThisNode')} error={account.error} />
      ) : null}

      {verdict ? (
        <div
          aria-live="polite"
          className={cn('flex flex-col gap-1.5 rounded-xl px-5 py-4', VERDICTS[verdict].className)}
          role="status"
        >
          <span className="text-xl font-bold">{t(VERDICTS[verdict].title)}</span>
          <span className="text-sm">{t(VERDICTS[verdict].note)}</span>
        </div>
      ) : null}

      {fields && item && !account.isError ? (
        <>
          <ComparisonList rows={rows} />
          <p className="text-muted-foreground text-sm">
            {t('accountOnThisNode')}{' '}
            <Link className="text-brand" params={{ accountId: fields.accountId }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/accounts/$accountId">
              {shortId(fields.accountId)}
            </Link>{' '}
            {t('vaultAlt')}{' '}
            <Link className="text-brand" params={{ vaultId: item.vault_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/vaults/$vaultId">
              {shortId(item.vault_id)}
            </Link>
          </p>
        </>
      ) : null}
    </div>
  )
}
