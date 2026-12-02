import { useTranslation } from 'react-i18next'
import { useSession } from '@/auth/SessionProvider'
import { isSelected } from '@/auth/sessionContext'
import { Link, useParams } from '@tanstack/react-router'
import { Check, Copy, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useGetAccount } from '@/api/generated/account/account'
import { successData } from '@/app/apiResponse'
import { copyText, warnClipboardUnavailable } from '@/app/clipboard'
import {
  accountStateCaption,
  addressFormatCaption,
  chainFamilyCaption,
  formatNumber,
  formatText,
  formatTimestamp,
} from '@/app/format'
import { useReconcileSheet } from '@/app/reconcileSheet'
import { accountStateTone } from '@/app/tone'
import { KeyValueList } from '@/components/KeyValueList'
import { Notice } from '@/components/Notice'
import { PageHeader } from '@/components/PageHeader'
import { QueryState } from '@/components/QueryState'
import { StateBadge } from '@/components/StateBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

export function AccountRoute() {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const { accountId } = useParams({ from: '/nodes/$nodeKey/accounts/$accountId' })
  const sheet = useReconcileSheet()
  const [technicalOpen, setTechnicalOpen] = useState(false)
  const query = useGetAccount(accountId, { request: { context } })
  const account = query.data ? successData(query.data).item : undefined
  const address = typeof account?.address === 'string' ? account.address : undefined

  return (
    <section aria-labelledby="account-title" className="max-w-[820px]">
      {account ? null : (
        <PageHeader back={{ label: t('accounts'), to: '/accounts' }} title={t('account')} titleId="account-title" />
      )}
      <QueryState emptyDescription="" error={query.error} errorContext={t('accountUnavailable')} isEmpty={false} isError={query.isError} isPending={query.isPending} />

      {account ? (
        <>
          <div className="mb-5">
            <Link className="text-muted-foreground hover:text-foreground text-sm" from="/nodes/$nodeKey" to="/nodes/$nodeKey/accounts">
              {t('accountsAlt')}
            </Link>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <span className="text-muted-foreground text-xs font-bold tracking-wide uppercase">
                {chainFamilyCaption(account.chain_family)} · {addressFormatCaption(account.address_format)}
              </span>
              {account.state === 'active' ? null : (
                <StateBadge label={accountStateCaption(account.state)} tone={accountStateTone(account.state)} />
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap items-start justify-between gap-3">
              <h1
                className={cn('min-w-0 font-mono text-2xl leading-9 font-semibold break-all', address === undefined && 'text-muted-foreground')}
                id="account-title"
              >
                {address === undefined ? t('addressNotReadyYet') : <AccountAddress key={`${context.sessionInstance}:${account.account_id}:${address}`} address={address} />}
              </h1>
              {address === undefined ? null : (
                <Button onClick={() => { sheet.open(account.account_id) }} type="button" variant="outline">
                  <ShieldCheck />
                  {t('verifyAddress')}
                </Button>
              )}
            </div>
            {address === undefined ? (
              <p className="text-muted-foreground mt-2.5 text-sm">{t('theAccountIsStillBeingPreparedItsAddressWill')}</p>
            ) : (
              <p className="text-muted-foreground mt-2.5 max-w-[64ch] text-sm">
                {t('beforeSendingFundsForTheFirstTimeVerifyThe')}
              </p>
            )}
          </div>

          <Card>
            <CardContent>
              <KeyValueList
                entries={[
                  { label: t('addressFamily'), value: t('addressFamilyDescription', { family: chainFamilyCaption(account.chain_family) }) },
                  { label: t('addressFormat'), value: addressFormatCaption(account.address_format) },
                  {
                    label: t('vault'),
                    value: (
                      <Link className="text-brand font-mono text-sm hover:underline" params={{ vaultId: account.vault_id }} from="/nodes/$nodeKey" to="/nodes/$nodeKey/vaults/$vaultId">
                        {account.vault_id}
                      </Link>
                    ),
                  },
                  { label: t('created'), value: formatTimestamp(account.created_at) },
                  { label: t('updated'), value: formatTimestamp(account.updated_at) },
                ]}
              />
              <Collapsible className="mt-4" onOpenChange={setTechnicalOpen} open={technicalOpen}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-muted-foreground max-w-[56ch] text-sm">
                    {t('technicalAccountDetailsHelpTheOperatorOrSupportInvestigate')}
                  </span>
                  <CollapsibleTrigger asChild>
                    <Button size="sm" type="button" variant="outline">
                      {t(technicalOpen ? 'hideTechnicalDetails' : 'showTechnicalDetails')}
                    </Button>
                  </CollapsibleTrigger>
                </div>
                <CollapsibleContent className="mt-2">
                  <KeyValueList
                    entries={[
                      { label: t('protocol'), monospace: true, value: account.suite },
                      { label: t('keyEpoch'), monospace: true, value: formatNumber(account.key_epoch) },
                      { label: t('accountId'), monospace: true, value: account.account_id },
                      { label: t('vaultId'), monospace: true, value: account.vault_id },
                      { label: t('publicKey'), monospace: true, value: formatText(account.public_key) },
                      { label: t('certificateHash'), monospace: true, value: formatText(account.certificate_hash) },
                    ]}
                  />
                </CollapsibleContent>
              </Collapsible>
            </CardContent>
          </Card>

          {account.state === 'failed' ? (
            <div className="mt-4">
              <Notice title={t('accountPreparationFailed')} tone="error">
                <p>
                  {formatText(account.failure_code)}: {formatText(account.failure_detail)}
                </p>
                <p>{t('recoveryIsUnavailableTheOperatorCreatesAnotherAccountTo')}</p>
              </Notice>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  )
}

function AccountAddress({ address }: { address: string }) {
  const { t } = useTranslation('signing')
  const { context } = useSession()
  const [copied, setCopied] = useState(false)
  const mounted = useRef(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      window.clearTimeout(timer.current)
    }
  }, [])

  return (
    <button
      className="hover:text-brand focus-visible:ring-ring/50 inline max-w-full rounded-md text-left outline-none focus-visible:ring-[3px]"
      aria-label={`${t('copyAddress')}: ${address}`}
      type="button"
      onClick={() => {
        void copyText(address).then((written) => {
          if (!mounted.current || !isSelected(context)) return
          if (!written) {
            warnClipboardUnavailable()
            return
          }
          window.clearTimeout(timer.current)
          setCopied(true)
          timer.current = window.setTimeout(() => { setCopied(false) }, 1_000)
        })
      }}
    >
      {address}{' '}
      {copied ? <Check aria-hidden="true" className="text-success inline size-5 align-middle" /> : <Copy aria-hidden="true" className="text-muted-foreground inline size-5 align-middle" />}
    </button>
  )
}
