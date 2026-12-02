import { SessionProvider } from '@/auth/SessionProvider'
import { UsersRoute } from '@/routes/users/UsersRoute'
import { UserRoute } from '@/routes/users/UserRoute'
import { AccessPolicyRoute } from '@/routes/security/AccessPolicyRoute'
import { AuditLogRoute } from '@/routes/audit/AuditLogRoute'
import { createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router'
import { ProfileRoute } from '@/routes/security/ProfileRoute'
import { AppShell } from '@/app/AppShell'
import { NotFoundRoute } from '@/app/NotFoundRoute'
import { AccountRoute } from '@/routes/accounts/AccountRoute'
import { AccountsRoute } from '@/routes/accounts/AccountsRoute'
import { SettingsRoute } from '@/routes/settings/SettingsRoute'
import { TransactionRoute } from '@/routes/transactions/TransactionRoute'
import { TransactionsRoute } from '@/routes/transactions/TransactionsRoute'
import { VaultRoute } from '@/routes/vaults/VaultRoute'
import { VaultsRoute } from '@/routes/vaults/VaultsRoute'

// eslint-disable-next-line react-refresh/only-export-components -- Router root component is local to its route definition.
function RootLayout() { return <SessionProvider><Outlet /></SessionProvider> }
const rootRoute = createRootRoute({ component: RootLayout })
const nodeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/nodes/$nodeKey', component: AppShell })

const nodeIndexRoute = createRoute({
  getParentRoute: () => nodeRoute,
  path: '/',
  beforeLoad: ({ params, location }) => redirect({ to: '/nodes/$nodeKey/transactions', params, search: location.search, hash: location.hash, replace: true, throw: true }),
})

const settingsRoute = createRoute({
  getParentRoute: () => nodeRoute,
  path: '/settings',
  component: SettingsRoute,
})

const vaultsRoute = createRoute({
  getParentRoute: () => nodeRoute,
  path: '/vaults',
  component: VaultsRoute,
})

const vaultRoute = createRoute({
  getParentRoute: () => nodeRoute,
  path: '/vaults/$vaultId',
  component: VaultRoute,
})

const accountsRoute = createRoute({
  getParentRoute: () => nodeRoute,
  path: '/accounts',
  component: AccountsRoute,
})

const accountRoute = createRoute({
  getParentRoute: () => nodeRoute,
  path: '/accounts/$accountId',
  component: AccountRoute,
})

const transactionsRoute = createRoute({
  getParentRoute: () => nodeRoute,
  path: '/transactions',
  component: TransactionsRoute,
})

const transactionRoute = createRoute({
  getParentRoute: () => nodeRoute,
  path: '/transactions/$transactionId',
  component: TransactionRoute,
})

const nodesRoute = createRoute({ getParentRoute: () => rootRoute, path: '/nodes' })

const profileRoute = createRoute({ getParentRoute: () => nodeRoute, path: '/profile', component: ProfileRoute })

const usersRoute = createRoute({ getParentRoute: () => nodeRoute, path: '/users', component: UsersRoute })
const userRoute = createRoute({ getParentRoute: () => nodeRoute, path: '/users/$userId', component: UserRoute })
const accessPolicyRoute = createRoute({ getParentRoute: () => nodeRoute, path: '/access-policy', component: AccessPolicyRoute })
const auditLogRoute = createRoute({ getParentRoute: () => nodeRoute, path: '/audit-log', component: AuditLogRoute })

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: ({ location }) => redirect({ to: '/nodes', search: location.search, hash: location.hash, replace: true, throw: true }),
})
const routeTree = rootRoute.addChildren([nodesRoute, indexRoute, nodeRoute.addChildren([
  usersRoute,
  userRoute,
  accessPolicyRoute,
  auditLogRoute,
  profileRoute,
  nodeIndexRoute,
  settingsRoute,
  vaultsRoute,
  vaultRoute,
  accountsRoute,
  accountRoute,
  transactionsRoute,
  transactionRoute,
])])

export const router = createRouter({ routeTree, defaultNotFoundComponent: NotFoundRoute })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
