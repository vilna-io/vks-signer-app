import { useTranslation } from 'react-i18next'
import { canAccessOwner } from '@/auth/roleAccess'
import { useSession } from '@/auth/SessionProvider'
import { type MouseEvent, useRef, useState } from 'react'

import { useGetHubPairing } from '@/api/generated/hub-pairing/hub-pairing'
import { useGetStatus } from '@/api/generated/status/status'
import { successData } from '@/app/apiResponse'
import { useNodeSettings } from '@/app/useNodeSettings'
import { QueryState } from '@/components/QueryState'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { NodeSettingsForm } from '@/routes/settings/NodeSettingsForm'
import { RPCSources } from './RPCSources'

import { NodeStatus } from '@/routes/setup/NodeStatus'
import { PairingWizard } from '@/routes/setup/PairingWizard'

// The settings screen waits for the FIRST answer of all three reads — pairing,
// settings and status — before choosing a screen: it is the wizard until a
// pairing is committed, and the node's status page afterwards. The pairing read
// decides which; the wizard's own step is derived from the same server state
// inside it. Everything that happens to the three reads AFTERWARDS travels into
// the chosen screen as props, because swapping the screen out again would drop
// its state.
export function SettingsRoute() {
  const { t } = useTranslation('management')
  const { session } = useSession()
  return canAccessOwner(session) ? <OwnerSettingsRoute /> : <p role="alert">{t('ownerOnly')}</p>
}

function OwnerSettingsRoute() {
  const { t } = useTranslation('management')
  const { context } = useSession()
  const status = useGetStatus({ request: { context } })
  const pairing = useGetHubPairing({ request: { context } })
  const { query: settings, stored, unavailable } = useNodeSettings()
  // Latched the first time all three reads have answered, and never lowered.
  const [settled, setSettled] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsTrigger = useRef<HTMLButtonElement | null>(null)

  const signerStatus = status.data ? successData(status.data).item : undefined
  const currentPairing = pairing.data ? successData(pairing.data).item : undefined
  const storedName = stored?.name
  const loading = pairing.isPending || settings.isPending || status.isPending

  if (!settled && !loading) setSettled(true)

  // Do not unmount the wizard during a later pending read: that would discard
  // the original enrollment projection needed to detect identity substitution.
  if (!settled && loading) {
    return (
      <QueryState emptyDescription="" error={undefined} errorContext="" isEmpty={false} isError={false} isPending />
    )
  }

  const failure = pairing.isError
    ? { context: t('setup.pairingUnavailable'), error: pairing.error }
    : unavailable
      ? { context: t('settings.unavailable'), error: settings.error }
      : status.isError
        ? { context: t('setup.statusUnavailable'), error: status.error }
        : undefined
  // Whether any read is in flight right now, so a mounted screen can show that
  // a retry is running instead of offering it twice.
  const refreshing = pairing.isFetching || settings.isFetching || status.isFetching

  function openSettings(event: MouseEvent<HTMLButtonElement>) {
    settingsTrigger.current = event.currentTarget
    setSettingsOpen(true)
  }

  function retryReads() {
    void pairing.refetch()
    void settings.refetch()
    void status.refetch()
  }

  return (
    <>
      {currentPairing?.state === 'paired' && signerStatus ? (
        <NodeStatus failure={failure} paired={currentPairing} status={signerStatus} maxAccounts={stored?.max_accounts} onSettings={openSettings} />
      ) : (
        <PairingWizard
          failure={failure}
          onRetry={retryReads}
          onSettings={openSettings}
          pairing={currentPairing}
          pairingUpdatedAt={pairing.dataUpdatedAt}
          refreshing={refreshing}
          status={signerStatus}
          storedName={storedName}
        />
      )}
      <RPCSources />
      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent
          className="w-full overflow-y-auto sm:max-w-lg"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (settingsTrigger.current?.isConnected) settingsTrigger.current.focus()
          }}
        >
          <SheetHeader>
            <SheetTitle>{t('settings.title')}</SheetTitle>
            <SheetDescription>{t('settings.description')}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            {settingsOpen ? <NodeSettingsForm onSaved={() => { setSettingsOpen(false) }} /> : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
