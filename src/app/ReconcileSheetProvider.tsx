import { useTranslation } from 'react-i18next'
import { type ReactNode, useMemo, useState } from 'react'

import { ReconcileSheetContext, type ReconcileSheetValue } from '@/app/reconcileSheet'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ReconcilePanel } from '@/routes/confirm/ReconcilePanel'

// The one drawer the app has: reachable from the accounts list without a context and
// from an account page with that account as context. The panel is remounted
// on every open so a previous claim never survives into the next check.
export function ReconcileSheetProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation('common')
  const [state, setState] = useState<{ accountId?: string; key: number; open: boolean }>({
    key: 0,
    open: false,
  })
  const value = useMemo<ReconcileSheetValue>(
    () => ({
      open: (accountId) => {
        setState((current) => ({ accountId, key: current.key + 1, open: true }))
      },
    }),
    [],
  )

  return (
    <ReconcileSheetContext value={value}>
      {children}
      <Sheet
        onOpenChange={(open) => {
          setState((current) => ({ ...current, open }))
        }}
        open={state.open}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-[560px]" side="right">
          <SheetHeader>
            <SheetTitle>{t('reconcile.title')}</SheetTitle>
            <SheetDescription className="sr-only">{t('reconcile.description')}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <ReconcilePanel contextAccountId={state.accountId} key={state.key} />
          </div>
        </SheetContent>
      </Sheet>
    </ReconcileSheetContext>
  )
}
