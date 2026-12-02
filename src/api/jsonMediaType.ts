export function isJSONMediaType(value: string | null): boolean {
  if (value === null) return false

  const [essence = ''] = value.split(';', 1)
  const normalized = essence.trim().toLowerCase()
  const separator = normalized.indexOf('/')
  const subtype = normalized.slice(separator + 1)
  if (
    separator <= 0 ||
    separator === normalized.length - 1 ||
    subtype.includes('/')
  ) {
    return false
  }

  return subtype === 'json' || (subtype.length > '+json'.length && subtype.endsWith('+json'))
}
