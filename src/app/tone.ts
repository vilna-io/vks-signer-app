import type {
  AccountState,
  TransactionDecision,
  TransactionState,
  VaultState,
} from '@/api/generated/models'
import { hubSupportState, type HubSupportState } from '@/app/hubSupport'

export type BadgeTone = 'neutral' | 'negative' | 'pending' | 'positive' | 'running'

// Lookup tables rather than conditionals: adding a state to the contract makes
// the corresponding table fail to type-check instead of silently rendering an
// unstyled value.
const VAULT_STATE_TONES: Record<VaultState, BadgeTone> = {
  invited: 'pending',
  accepted: 'positive',
  rejected: 'negative',
  expired: 'neutral',
}

const ACCOUNT_STATE_TONES: Record<AccountState, BadgeTone> = {
  provisioning: 'running',
  active: 'positive',
  failed: 'negative',
}

const TRANSACTION_STATE_TONES: Record<TransactionState, BadgeTone> = {
  pending_decision: 'pending',
  approved: 'positive',
  rejected: 'negative',
  signing: 'running',
  participation_completed: 'positive',
  signed: 'positive',
  failed: 'negative',
  expired: 'neutral',
}

const DECISION_TONES: Record<TransactionDecision, BadgeTone> = {
  approved: 'positive',
  rejected: 'negative',
}

// Hub support states are an open string: `hubSupportState` maps every value
// this app does not know to `unknown`, which needs attention like a pending update.
const HUB_SUPPORT_STATE_TONES: Record<HubSupportState, BadgeTone> = {
  supported: 'positive',
  update_available: 'pending',
  update_required: 'negative',
  unknown: 'pending',
}

export function hubSupportStateTone(state: string): BadgeTone {
  return HUB_SUPPORT_STATE_TONES[hubSupportState(state)]
}

export function vaultStateTone(state: VaultState): BadgeTone {
  return VAULT_STATE_TONES[state]
}

export function accountStateTone(state: AccountState): BadgeTone {
  return ACCOUNT_STATE_TONES[state]
}

export function transactionStateTone(state: TransactionState): BadgeTone {
  return TRANSACTION_STATE_TONES[state]
}

export function decisionTone(decision: TransactionDecision): BadgeTone {
  return DECISION_TONES[decision]
}
