import type { HubSupport } from '@/api/generated/models'

// The states this app knows how to present. The contract keeps `state` an open
// string: any other value, including a future one, is presented as `unknown`
// and treated as needing attention.
export type HubSupportState = 'supported' | 'update_available' | 'update_required' | 'unknown'

export function hubSupportState(state: string): HubSupportState {
  return state === 'supported' || state === 'update_available' || state === 'update_required' ? state : 'unknown'
}

// Reasons the Hub documents; any other value is shown as the raw code.
export const knownHubSupportReasons = ['line_expired', 'line_unknown', 'patch_required'] as const
export type KnownHubSupportReason = (typeof knownHubSupportReasons)[number]

export function knownHubSupportReason(reason: string): KnownHubSupportReason | undefined {
  return knownHubSupportReasons.find((known) => known === reason)
}

const releasePattern = /^(\d+)\.(\d+)\.(\d+)$/u

function releaseParts(release: string): [number, number, number] | undefined {
  const match = releasePattern.exec(release)
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined
}

// Negative, zero or positive as `left` is below, equal to or above `right`;
// undefined when either is not a MAJOR.MINOR.PATCH release.
export function compareReleases(left: string, right: string): number | undefined {
  const a = releaseParts(left)
  const b = releaseParts(right)
  if (!a || !b) return undefined
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index]
  }
  return 0
}

// The minor release line as MAJOR.MINOR, or undefined for a development build
// (0.0.0) or a value that is not a release.
export function minorLine(release: string | undefined): string | undefined {
  const parts = release === undefined ? undefined : releaseParts(release)
  if (!parts || (parts[0] === 0 && parts[1] === 0 && parts[2] === 0)) return undefined
  return `${String(parts[0])}.${String(parts[1])}`
}

// The release the update command targets: the Hub's latest release, or after a
// refusal (which carries no latest release) the lowest release it accepts. Only
// a release newer than the one this node announced is offered: the Hub's
// answer can pick among releases, but never lead the operator to a downgrade.
// The update script verifies the signature and refuses a downgrade on its own.
export function updateTarget(support: HubSupport): string | undefined {
  const announced = support.release_version
  if (announced === undefined) return undefined
  const candidate = support.latest_release ?? (hubSupportState(support.state) === 'update_required' ? support.minimum_release : undefined)
  if (candidate === undefined) return undefined
  const order = compareReleases(candidate, announced)
  return order !== undefined && order > 0 ? candidate : undefined
}

// Whether the command also updates this app: only when its minor line is below
// the target's. Releases of both images share minor lines by convention, so a
// lower line means the app is behind; an equal or higher line, or a development
// build, never gets a UI target that could point downward.
export function uiLineBehind(appVersion: string, target: string): boolean {
  const app = minorLine(appVersion)
  const next = minorLine(target)
  if (app === undefined || next === undefined) return false
  const order = compareReleases(`${app}.0`, `${next}.0`)
  return order !== undefined && order < 0
}

export function signerUpdateCommand(target: string): string {
  return `./update.sh --signer v${target}`
}

export function signerAndUIUpdateCommand(target: string): string {
  return `./update.sh --signer v${target} --ui v${target}`
}

// The Hub's answer changes rarely, but the shell notice stays on screen for
// as long as a page is open, so the read refreshes once a minute.
export const hubSupportQueryOptions = { refetchInterval: 60_000, refetchIntervalInBackground: false } as const

const NOTICE_WINDOW_MS = 72 * 3_600_000

// Whether the application shell shows its one-line support notice: the Hub
// refuses this release, a mandatory update is scheduled, or the support
// deadline is less than 72 hours away (or already passed).
export function shellNoticeKind(support: HubSupport, now: number): 'refused' | 'deadline' | undefined {
  const state = hubSupportState(support.state)
  if (state === 'update_required') return 'refused'
  if (state !== 'update_available') return undefined
  if (support.update_required) return 'deadline'
  const deadline = support.supported_until === undefined ? Number.NaN : Date.parse(support.supported_until)
  return !Number.isNaN(deadline) && deadline - now < NOTICE_WINDOW_MS ? 'deadline' : undefined
}

export const updateInstructionsURL = 'https://github.com/vilna-io/vks-signer/blob/main/docs/first-launch.md#updates'

// The settings card's element id, the target of the shell notice's link.
export const hubSupportCardId = 'hub-support'
