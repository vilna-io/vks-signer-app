// Parse a v1 account-address claim before making a network request:
// `vilna://vks/v1/account/<account_id>?format=<address_format>&addr=<address>&cert=sha256:<64 hex>`
// Claimed values are untrusted and must match the node's stored account.

const claimPrefix = 'vilna://vks/v1/account/'
const accountIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u
const certificatePattern = /^sha256:[0-9a-f]{64}$/u

export interface ClaimFields {
  accountId: string
  format: string
  address: string
  // The certificate digest without the `sha256:` prefix.
  certHash: string
}

export type ParsedClaim = { fields: ClaimFields } | { error: string }

export function parseClaim(input: string): ParsedClaim {
  // A claim is pasted, not typed: leading and trailing whitespace is noise.
  // Everything inside is syntax and is judged strictly.
  const value = input.trim()
  if (!value.startsWith(claimPrefix)) {
    return {
      error: 'common:claim.prefix',
    }
  }

  const remainder = value.slice(claimPrefix.length)
  const queryStart = remainder.indexOf('?')
  if (queryStart === -1) {
    return { error: 'common:claim.fields' }
  }

  // The id is interpolated into the request path, so its shape is judged as
  // strictly as the rest of the grammar: exactly a lowercase UUID and nothing
  // else before `?`. A trailing slash, an extra segment, `../`, a `#` or
  // trailing whitespace would otherwise steer the request away from the
  // account the manager is looking at.
  const accountId = remainder.slice(0, queryStart)
  if (!accountIdPattern.test(accountId)) {
    return { error: 'common:claim.accountId' }
  }

  // Field order is part of the grammar: exactly format, addr, cert, in that
  // order, one of each. Splitting manually instead of URLSearchParams keeps
  // the order check honest and refuses duplicates and extras.
  const parts = remainder.slice(queryStart + 1).split('&')
  const expected = ['format', 'addr', 'cert']
  if (parts.length !== expected.length || parts.some((part, index) => !part.startsWith(`${expected[index]}=`))) {
    return { error: 'common:claim.order' }
  }

  const fields = parts.map((part) => part.slice(part.indexOf('=') + 1))
  const [format, address, certificate] = fields
  if (format === '' || address === '' || certificate === '') {
    return { error: 'common:claim.empty' }
  }
  if (!certificatePattern.test(certificate)) {
    return { error: 'common:claim.certificate' }
  }

  return {
    fields: { accountId, format, address, certHash: certificate.slice('sha256:'.length) },
  }
}
