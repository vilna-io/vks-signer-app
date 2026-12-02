import i18n from '@/i18n'
import type { Vault, VaultParticipant } from '@/api/generated/models'

export interface Participant extends VaultParticipant {
  letter: string
  you: boolean
  neededForSigning: boolean
}

export interface RuleToken {
  kind: 'letter' | 'operator'
  text: string
  you: boolean
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

// Participants in manifest order, lettered A, B, C… The manifest carries no
// names, so the letter is the only handle a manager has for a participant.
export function lettered(vault: Vault, ownSignerId?: string): Participant[] {
  let additionalCount = 0
  for (const participant of vault.participants) if (!participant.required) additionalCount++
  const allAdditionalNeeded = vault.access_rule.threshold_k === additionalCount
  return vault.participants.map((participant, index) => ({
    ...participant,
    letter: LETTERS[index % LETTERS.length] + (index >= LETTERS.length ? String(Math.floor(index / LETTERS.length)) : ''),
    you: participant.signer_id === ownSignerId,
    neededForSigning: participant.required || allAdditionalNeeded,
  }))
}

// `A & (B | C)` for k = 1 with up to three optional participants, otherwise
// `A & (2 of B C D)`. Rendered, never re-derived into quorums.
export function ruleTokens(participants: Participant[], k: number): RuleToken[] {
  const out: RuleToken[] = []
  const letter = (p: Participant) => out.push({ kind: 'letter', text: p.letter, you: p.you })
  const op = (text: string) => out.push({ kind: 'operator', text, you: false })
  const required = participants.filter((p) => p.required)
  const additional = participants.filter((p) => !p.required)

  required.forEach((p, index) => {
    if (index > 0) op('&')
    letter(p)
  })
  if (k > 0 && additional.length > 0) {
    if (required.length > 0) op('&')
    if (k === 1 && additional.length <= 3) {
      op('(')
      additional.forEach((p, index) => {
        if (index > 0) op('|')
        letter(p)
      })
      op(')')
    } else {
      op(i18n.t('signing:ruleThreshold', { count: k }))
      additional.forEach(letter)
      op(')')
    }
  }
  return out
}

export function ruleText(participants: Participant[], k: number): string {
  const required = participants.filter((p) => p.neededForSigning).map((p) => p.letter)
  const additional = participants.filter((p) => !p.neededForSigning).map((p) => p.letter)
  let text: string
  if (required.length === 0) text = i18n.t('signing:noRequiredParticipants')
  else if (required.length === 1) text = i18n.t('signing:requiredParticipant', { participant: required[0] })
  else text = i18n.t('signing:requiredParticipants', {
    participants: required.slice(0, -1).join(', '),
    last: required[required.length - 1],
  })
  if (k > 0 && additional.length > 0) {
    text += ` ${i18n.t('signing:additionalRequired', { count: k, participants: additional.join(', ') })}`
  } else if (additional.length > 0) {
    text += ` ${i18n.t('signing:otherSignaturesNotNeeded')}`
  }
  return text
}

export function ownRole(participants: Participant[]): 'required' | 'additional' | undefined {
  const own = participants.find((p) => p.you)
  if (!own) return undefined
  return own.neededForSigning ? 'required' : 'additional'
}
