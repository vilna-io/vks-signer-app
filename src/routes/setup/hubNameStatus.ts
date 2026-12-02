import type { HubNameStatus } from '@/api/generated/models'

// What the Hub last said about this signer's name. A Record over the contract
// enum keeps the mapping exhaustive: a future value fails to compile.
export const hubNameStatusText: Record<HubNameStatus, string> = {
  unknown: 'status.nameUnknown',
  accepted: 'status.nameAccepted',
  conflict: 'status.nameConflict',
}
