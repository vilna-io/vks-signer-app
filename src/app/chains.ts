// A finite registry of CAIP-2 ids to human names. An id absent here is shown
// as itself: the interface names nothing it does not know.
const CHAIN_NAMES = new Map<string, string>([
  ['eip155:1', 'Ethereum'],
  ['eip155:11155111', 'Ethereum Sepolia'],
  ['eip155:137', 'Polygon'],
  ['tron:3448148188', 'Tron Nile'],
  ['bip122:000000000019d6689c085ae165831e93', 'Bitcoin'],
  ['bip122:00000000da84f2bafbbc53dee25a72ae', 'Bitcoin testnet4'],
])

export function chainName(gid: string): string | undefined {
  return CHAIN_NAMES.get(gid)
}

// The registered name, or the bare id when the chain is not in the registry.
export function chainDisplayName(gid: string): string {
  return chainName(gid) ?? gid
}

// The first eight characters and an ellipsis, for list rows; detail pages
// always show the full value.
export function shortId(value: string): string {
  return value.length > 8 ? `${value.slice(0, 8)}…` : value
}

// `sha256:7c1d94b0…` for a hash with its prefix.
export function shortHash(value: string): string {
  const colon = value.indexOf(':')
  const prefix = colon === -1 ? '' : value.slice(0, colon + 1)
  const body = value.slice(prefix.length)
  return body.length > 8 ? `${prefix}${body.slice(0, 8)}…` : value
}
