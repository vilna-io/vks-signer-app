import type { TransactionView } from '@vilna/vks-actions/contracts'
import { presentCoreView } from '@vilna/vks-actions/display'
import i18n from '@/i18n'
import { chainDisplayName, chainName } from '@/app/chains'
import { displayAssets } from './views/evmTokens'

// List captions are translated locally; all action semantics come from the shared reader.
export function actionSummary(view: TransactionView | null, kind: string, chainGid: string): string {
  const result = presentCoreView({ view, kind }, { chainGid, assets: displayAssets })
  return result.ok ? i18n.t(result.presentation.summaryKey) : i18n.t(result.error.code === 'unsupported-action' ? 'signing:unsupportedAction' : 'signing:invalidActionData')
}

export function networkLabel(chainGid: string): string {
  const name = chainName(chainGid)
  return name === undefined ? chainDisplayName(chainGid) : `${name} · ${chainGid}`
}
