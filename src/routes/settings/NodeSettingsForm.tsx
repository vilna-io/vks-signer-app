import { useTranslation } from 'react-i18next'
import { isSelected } from '@/auth/sessionContext'
import { useSession } from '@/auth/SessionProvider'
import { useQueryClient } from '@tanstack/react-query'
import { type SyntheticEvent, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import type { UpdateSettingsRequest } from '@/api/generated/models'
import {
  getGetSettingsQueryKey,
  invalidateGetSettings,
  useUpdateSettings,
} from '@/api/generated/settings/settings'
import { invalidateGetStatus, useGetStatus } from '@/api/generated/status/status'
import { successData } from '@/app/apiResponse'
import { useNodeSettings } from '@/app/useNodeSettings'
import { MutationNotice } from '@/components/MutationNotice'
import { Notice } from '@/components/Notice'
import { QueryState } from '@/components/QueryState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function NodeSettingsForm({ onSaved }: { onSaved: () => void }) {
  const { t } = useTranslation('management')
  const { context } = useSession()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const queryClient = useQueryClient()
  const settingsQueryKey = getGetSettingsQueryKey()
  // Drafts are undefined until the manager edits, so the stored value keeps
  // showing and a background refetch cannot overwrite typing.
  const [draftName, setDraftName] = useState<string | undefined>(undefined)
  const [draftMaxAccounts, setDraftMaxAccounts] = useState<string | undefined>(undefined)

  const status = useGetStatus({ request: { context } })
  const { query: settings, stored, unavailable: settingsUnavailable } = useNodeSettings()
  const signerStatus = status.data ? successData(status.data).item : undefined

  const nameField = draftName ?? stored?.name ?? ''
  const trimmedName = nameField.trim()
  const maxField = draftMaxAccounts ?? (stored?.max_accounts === undefined ? '' : String(stored.max_accounts))
  const maxInput = maxField.trim()
  const parsedMax = /^\d+$/u.test(maxInput) ? Number.parseInt(maxInput, 10) : undefined
  const maxInRange = parsedMax !== undefined && parsedMax >= 1 && parsedMax <= 100000
  const maxValid = maxInput === '' || maxInRange
  const nameChanged = trimmedName !== '' && trimmedName !== stored?.name
  const maxChanged = maxInRange && parsedMax !== stored?.max_accounts

  // The PUT answer is the committed settings, so the cache is seeded from it;
  // the status read is refreshed alongside because Status carries the name
  // and its Hub-side echoes.
  const updateSettings = useUpdateSettings({
    request: { context },
    mutation: {
      retry: false,
      onSuccess: async (response) => {
        if (!isSelected(context)) return
        if (mounted.current) {
          setDraftName(undefined)
          setDraftMaxAccounts(undefined)
        }
        await queryClient.cancelQueries({ queryKey: settingsQueryKey })
        if (!isSelected(context)) return
        queryClient.setQueryData(settingsQueryKey, response)
        await Promise.all([invalidateGetSettings(queryClient), invalidateGetStatus(queryClient)])
        if (!isSelected(context)) return
        toast.success(<SettingsSavedToast />)
        if (mounted.current) onSaved()
      },
    },
  })

  // The PUT is partial: only the fields the manager actually changed are sent.
  function save(event: SyntheticEvent<HTMLFormElement, SubmitEvent>) {
    event.preventDefault()
    if (!maxValid || (!nameChanged && !maxChanged)) return
    const data: UpdateSettingsRequest = {}
    if (nameChanged) data.name = trimmedName
    if (maxChanged) data.max_accounts = parsedMax
    updateSettings.mutate({ data })
  }

  return (
    <div>
      {signerStatus?.hub_name_status === 'conflict' ? (
        <div className="mb-5">
          <Notice title={t('settings.nameConflict')} tone="warning">
            <p>{t('settings.nameConflictDescription')}</p>
          </Notice>
        </div>
      ) : null}

      <QueryState
        emptyDescription=""
        error={settings.error}
        errorContext={t('settings.unavailable')}
        isEmpty={false}
        isError={settingsUnavailable}
        isPending={settings.isPending}
      />

      {settings.isPending || settingsUnavailable ? null : (
        <>
          <form className="flex flex-col gap-5" onSubmit={save}>
            <div className="grid gap-2">
              <Label htmlFor="settings-node-name">{t('fields.nodeName')}</Label>
              <Input
                autoComplete="off"
                className="max-w-[360px]"
                id="settings-node-name"
                maxLength={64}
                onChange={(event) => {
                  setDraftName(event.currentTarget.value)
                }}
                placeholder="owner-node"
                spellCheck={false}
                value={nameField}
              />
              <p className="text-muted-foreground text-sm">{t('settings.nameDescription')}</p>
            </div>
            <div className="border-border grid gap-2 border-t pt-5">
              <Label htmlFor="settings-node-max-accounts">{t('settings.accountLimit')}</Label>
              <Input
                aria-invalid={!maxValid}
                autoComplete="off"
                className="w-44 font-mono"
                id="settings-node-max-accounts"
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => {
                  setDraftMaxAccounts(event.currentTarget.value)
                }}
                placeholder="1000"
                value={maxField}
              />
              <p className="text-muted-foreground text-sm">{t('settings.accountLimitDescription')}</p>
            </div>
            <div className="flex justify-end">
              <Button
                disabled={updateSettings.isPending || !maxValid || (!nameChanged && !maxChanged)}
                type="submit"
              >
                {updateSettings.isPending ? t('actions.saving') : t('actions.save')}
              </Button>
            </div>
          </form>
          <MutationNotice context={t('settings.saveFailed')} error={updateSettings.error} />
        </>
      )}
    </div>
  )
}

function SettingsSavedToast() {
  const { t } = useTranslation('management')
  return t('settings.saved')
}
