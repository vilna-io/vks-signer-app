import { useTranslation } from 'react-i18next'
import { OwnSignerContext } from '@/app/ownSigner'
import { canAccessOwner, canAccessRoute } from '@/auth/roleAccess'
import { useSession } from '@/auth/SessionProvider'
import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import { useState } from 'react'
import { Menu } from 'lucide-react'

import { useListInvitations } from '@/api/generated/invitation/invitation'
import { useGetStatus } from '@/api/generated/status/status'
import { successData } from '@/app/apiResponse'
import { liveCollectionOptions } from '@/app/liveCollection'
import { ReconcileSheetProvider } from '@/app/ReconcileSheetProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Separator } from '@/components/ui/separator'

const NAV_LINK = 'flex w-full items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-base hover:bg-accent/60'
const NAV_ACTIVE = 'bg-accent font-semibold'
// The active row is announced, not only tinted: the tint is the only cue a
// screen reader would otherwise never receive.
const NAV_ACTIVE_PROPS = { 'aria-current': 'page', className: NAV_ACTIVE } as const

function InvitationBadge() {
  const { context } = useSession()
  const invitations = useListInvitations({ limit: 1 }, { request: { context }, query: liveCollectionOptions })
  const invited = invitations.data ? successData(invitations.data).pager.total : 0
  return invited > 0 ? <Badge className="bg-destructive border-transparent font-mono text-white">{String(invited)}</Badge> : null
}

function SideNav({ owner, paired, onNavigate }: { owner: boolean; paired: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation('common')

  return (
    <aside className="border-border h-full border-r px-5 py-7">
      <nav onClick={(event) => { if ((event.target as HTMLElement).closest('a')) onNavigate?.() }} aria-label={t('navigation.main')} className="flex flex-col gap-0.5">
        <Link activeProps={NAV_ACTIVE_PROPS} className={NAV_LINK} from="/nodes/$nodeKey" to="/nodes/$nodeKey/transactions">
          <span>{t('navigation.transactions')}</span>
        </Link>
        <Link activeProps={NAV_ACTIVE_PROPS} className={NAV_LINK} from="/nodes/$nodeKey" to="/nodes/$nodeKey/vaults">
          <span>{t('navigation.vaults')}</span>
          {owner && paired ? <InvitationBadge /> : null}
        </Link>
        <Separator className="my-2.5" />
        <Link activeProps={NAV_ACTIVE_PROPS} className={NAV_LINK} from="/nodes/$nodeKey" to="/nodes/$nodeKey/accounts">
          <span>{t('navigation.accounts')}</span>
        </Link>
        <Separator className="my-2.5" />
        {owner ? (
          <>
            <Link activeProps={NAV_ACTIVE_PROPS} className={NAV_LINK} from="/nodes/$nodeKey" to="/nodes/$nodeKey/users">{t('navigation.users')}</Link>
            <Link activeProps={NAV_ACTIVE_PROPS} className={NAV_LINK} from="/nodes/$nodeKey" to="/nodes/$nodeKey/access-policy">{t('navigation.accessPolicy')}</Link>
            <Link activeProps={NAV_ACTIVE_PROPS} className={NAV_LINK} from="/nodes/$nodeKey" to="/nodes/$nodeKey/audit-log">{t('navigation.audit')}</Link>
            <Link activeOptions={{ exact: true }} activeProps={NAV_ACTIVE_PROPS} className={NAV_LINK} from="/nodes/$nodeKey" to="/nodes/$nodeKey/settings">{t('navigation.settings')}</Link>
          </>
        ) : null}
      </nav>
    </aside>
  )
}

export function AppShell() {
  const { session, context } = useSession()
  const owner = canAccessOwner(session)
  const status = useGetStatus({ request: { context } })
  const item = status.data ? successData(status.data).item : undefined
  const paired = item?.pairing_state === 'paired'

  return (
    <OwnSignerContext.Provider value={item?.signer_id}>
      <ShellFrame owner={owner} paired={owner ? paired : true} draining={item?.state === 'draining'} />
    </OwnSignerContext.Provider>
  )
}

function ShellFrame({ owner, paired, draining = false }: { owner: boolean; paired: boolean; draining?: boolean }) {
  const { t } = useTranslation('common')
  const { session } = useSession()
  // Route IDs come from the router's resolved matches, so its case, decoding
  // and slash rules cannot disagree with this boundary. Recheck the current
  // session on every render, including a node switch on an already open route.
  const matchedRouteIds = useRouterState({ select: (state) => state.matches.map((match) => match.routeId) })
  const routeAllowed = matchedRouteIds.every((routeId) => canAccessRoute(session, routeId))
  const [navigationOpen, setNavigationOpen] = useState(false)
  return (
    <ReconcileSheetProvider>
      <div>
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2 px-6 pt-4 md:hidden">
          <Sheet open={navigationOpen} onOpenChange={setNavigationOpen}>
            <SheetTrigger asChild><Button variant="outline" className="md:hidden"><Menu />{t('navigation.menu')}</Button></SheetTrigger>
            <SheetContent side="left" className="overflow-y-auto">
              <SheetHeader><SheetTitle>{t('navigation.title')}</SheetTitle></SheetHeader>
              <SideNav owner={owner} paired={paired} onNavigate={() => { setNavigationOpen(false) }} />
            </SheetContent>
          </Sheet>
        </div>

        <div className="mx-auto grid max-w-[1400px] md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
          <div className="hidden md:sticky md:top-[var(--application-header-height)] md:block md:max-h-[calc(100dvh-var(--application-header-height))] md:self-start md:overflow-y-auto"><SideNav owner={owner} paired={paired} /></div>
          <main className="min-w-0 px-6 pt-8 pb-18 md:px-10">
            {draining ? (
              <div className="bg-warning-bg text-warning mb-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl px-4.5 py-3">
                <span className="font-bold">{t('node.drainingTitle')}</span>
                <span>{t('node.drainingDescription')}</span>
              </div>
            ) : null}
            {routeAllowed ? <Outlet /> : <p role="alert">{t('navigation.ownerOnly')}</p>}
          </main>
        </div>
      </div>
    </ReconcileSheetProvider>
  )
}
