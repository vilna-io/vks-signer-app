/** Convert a newly entered node address to its full API URL. */
export function parseNodeAddress(value: string): string {
  const address = value.trim()
  const invalidAddress = () => new Error('auth:connections.invalidAddress')
  if (address === '' || /[\s\\?#]/u.test(address)) throw invalidAddress()

  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//iu.test(address)
  if (!hasScheme && (
    address.startsWith('/') ||
    /^https?:/iu.test(address) ||
    (/^[a-z][a-z\d+.-]*:/iu.test(address) && !/^[^/:]+:\d+(?:\/|$)/u.test(address))
  )) throw invalidAddress()

  let url: URL
  try {
    url = new URL(hasScheme ? address : `https://${address}`)
  } catch {
    throw invalidAddress()
  }
  const authority = (hasScheme ? address.slice(address.indexOf('://') + 3) : address).split('/')[0]
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.hostname === '' || authority === '' || authority.includes('@') ||
    url.username !== '' || url.password !== ''
  ) throw invalidAddress()

  return `${url.href.replace(/\/+$/u, '')}/v1`
}

/** Display a stored API URL without its final /v1 segment. */
export function displayNodeAddress(baseURL: string): string {
  return baseURL.endsWith('/v1') ? baseURL.slice(0, -3) : baseURL
}
