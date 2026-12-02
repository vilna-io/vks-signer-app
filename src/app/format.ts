import i18n, { getCurrentLanguage } from '@/i18n'
import type {
  AccountState,
  AddressFormat,
  ChainFamily,
  ResultForm,
  TransactionDecision,
  TransactionState,
  VaultState,
} from '@/api/generated/models'

export const absentValue = '—'

// The glossary's localized captions for the contract enums, one table per enum.
// Lookup tables rather than conditionals: adding a value to the contract makes
// the corresponding table fail to type-check instead of silently rendering an
// uncaptioned value. A value the running build does not know falls back to the
// raw wire string rather than to a wrong caption.

const VAULT_STATE_CAPTIONS: Record<VaultState, string | undefined> = {
  invited: 'common:state.invited',
  accepted: 'common:state.accepted',
  rejected: 'common:state.rejected',
  expired: 'common:state.expired',
}

const ACCOUNT_STATE_CAPTIONS: Record<AccountState, string | undefined> = {
  provisioning: 'common:state.provisioning',
  active: 'common:state.active',
  failed: 'common:state.failed',
}

const TRANSACTION_STATE_CAPTIONS: Record<TransactionState, string | undefined> = {
  pending_decision: 'common:state.pendingDecision',
  approved: 'common:state.approvedTransaction',
  rejected: 'common:state.rejectedTransaction',
  signing: 'common:state.signing',
  participation_completed: 'common:state.participationCompleted',
  signed: 'common:state.signed',
  failed: 'common:state.failed',
  expired: 'common:state.expiredTransaction',
}

const DECISION_CAPTIONS: Record<TransactionDecision, string | undefined> = {
  approved: 'common:state.approved',
  rejected: 'common:state.rejected',
}

const RESULT_FORM_CAPTIONS: Record<ResultForm, string | undefined> = {
  transaction: 'common:result.transaction',
  ingredient: 'common:result.ingredient',
}

// The address formats the contract names, labelled exactly as the glossary
// spells them — including the five Bitcoin testnet renderings that
// legitimately carry the word "testnet".
const ADDRESS_FORMAT_CAPTIONS: Record<AddressFormat, string | undefined> = {
  evm: 'EVM',
  solana: 'Solana',
  tron: 'Tron',
  p2pkh: 'P2PKH',
  p2sh: 'P2SH',
  p2wpkh: 'P2WPKH',
  p2wsh: 'P2WSH',
  p2tr: 'P2TR',
  'p2pkh-testnet': 'P2PKH (testnet)',
  'p2sh-testnet': 'P2SH (testnet)',
  'p2wpkh-testnet': 'P2WPKH (testnet)',
  'p2wsh-testnet': 'P2WSH (testnet)',
  'p2tr-testnet': 'P2TR (testnet)',
}

const CHAIN_FAMILY_CAPTIONS: Record<ChainFamily, string | undefined> = {
  evm: 'EVM',
  bitcoin: 'Bitcoin',
  tron: 'Tron',
  solana: 'Solana',
}

export function vaultStateCaption(state: VaultState): string {
  const key = VAULT_STATE_CAPTIONS[state]
  return key === undefined ? state : i18n.t(key)
}

export function accountStateCaption(state: AccountState): string {
  const key = ACCOUNT_STATE_CAPTIONS[state]
  return key === undefined ? state : i18n.t(key)
}

export function transactionStateCaption(state: TransactionState): string {
  const key = TRANSACTION_STATE_CAPTIONS[state]
  return key === undefined ? state : i18n.t(key)
}

export function decisionCaption(decision: TransactionDecision): string {
  const key = DECISION_CAPTIONS[decision]
  return key === undefined ? decision : i18n.t(key)
}

export function resultFormCaption(form: ResultForm): string {
  const key = RESULT_FORM_CAPTIONS[form]
  return key === undefined ? form : i18n.t(key)
}

export function addressFormatCaption(format: AddressFormat): string {
  return ADDRESS_FORMAT_CAPTIONS[format] ?? format
}

export function chainFamilyCaption(family: ChainFamily): string {
  return CHAIN_FAMILY_CAPTIONS[family] ?? family
}

// Contract timestamps are RFC 3339 strings. An unparsable value is shown
// verbatim rather than as "Invalid Date": the raw contract value is more useful
// to a manager reporting a defect than a formatting artifact.
export function formatTimestamp(value: string | undefined): string {
  if (typeof value !== 'string' || value === '') return absentValue

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleString(getCurrentLanguage())
}

export function formatText(value: string | undefined): string {
  return typeof value === 'string' && value !== '' ? value : absentValue
}

// The account screen's key epoch, its one caller: a contract counter that
// arrives as a JSON number and is rendered as its own digits, with an
// absent one showing the absent value rather than "undefined". The
// contract bounds it below (`minimum: 0`) and not above; what keeps it
// small is that only a completed DKG advances it, one epoch at a time.
export function formatNumber(value: number | undefined): string {
  return value === undefined ? absentValue : String(value)
}

export function hasElapsed(value: string | undefined, now: number): boolean {
  if (typeof value !== 'string' || value === '') return false

  const parsed = Date.parse(value)
  return !Number.isNaN(parsed) && parsed <= now
}
