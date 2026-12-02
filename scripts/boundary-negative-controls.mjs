export const forbiddenImportControls = Object.freeze([
  '@acme/hub-client',
  '@ACME/HUB-CLIENT',
  'protobufjs',
  '@acme/relayv1client',
  // Cover concatenated backend names as well as separated module segments.
  'hubclient',
  'hubapp',
])

export const forbiddenNetworkLibraryImportControls = Object.freeze([
  'axios',
  'AXIOS',
  'ky',
  'got',
  'superagent',
  'socket.io-client',
  'ws',
])

export const directFetchControls = Object.freeze([
  'const directNetwork = fetch',
  "fetch('/status')",
  'const directNetwork = globalThis.fetch',
  "const directNetwork = window['fetch']",
  'const { fetch: directNetwork } = globalThis',
])

// Alternate network APIs must not bypass the shared HTTP client.
export const forbiddenNetworkVectorControls = Object.freeze([
  'new XMLHttpRequest()',
  'new WebSocket(url)',
  'new EventSource(url)',
  'navigator.sendBeacon(url, data)',
  "const { sendBeacon } = navigator\nsendBeacon(url, data)",
  "new window['XMLHttpRequest']()",
])

// Check direct and computed access to browser storage and cookies.
export const forbiddenBrowserStorageControls = Object.freeze([
  'localStorage.setItem(key, value)',
  'sessionStorage.getItem(key)',
  'indexedDB.open(name)',
  'caches.open(name)',
  'document.cookie = value',
  'const token = document.cookie',
  "window['localStorage'].setItem(key, value)",
  "document['cookie'] = value",
  'window.document.cookie = value',
  "window['document'].cookie = value",
])

// The fetcher may not introduce alternate network clients.
export const forbiddenAtFetcherPathControls = Object.freeze(['new WebSocket(url)', "import ky from 'ky'"])

// Isolate credential and token predicates from direct-fetch detection. Exercise
// declarations, assignments, literal keys, shorthand properties, and type fields.
export const forbiddenCredentialTokenControls = Object.freeze([
  "const options = { credentials: 'include' }",
  "const options = { credentials: 'same-origin' }",
  'const headers = { Authorization: token }',
  'const apiToken = readToken()',
  'const sessionToken = readToken()',
  "headers.set('authorization', value)",
  "const headers = { 'authorization': value }",
  'const headers = { authorization: value }',
  'headers.set(`authorization`, value)',
  'headers.authorization = value',
  'const AUTHORIZATION = headerName',
  'const options = { headers: { authorization } }',
  'headers.authorization ??= value',
  'const options = { headers: { authorization /* default */ } }',
  'type T = { authorization?: string }',
  "headers['authorization'] = value",
  // Cover embedded literals, template segments, wrapped assignment targets
  // and private field declarations, not just direct property reads.
  "headers.set('X-Authorization', value)",
  'const k = `${prefix}Authorization`',
  '(headers.authorization) = value',
  '(headers.authorization as string) ??= value',
  'class C { #authorization = value }',
])

// JSX authorization attributes are forbidden regardless of their value.
export const forbiddenAuthorizationJsxControl = '<Client authorization={token} />'

// Address-creation boundaries inspect both source text and repository paths;
// exercise each independently.
export const forbiddenAddressCreationSourceControl = 'export function createAddress() {}'

// A path whose own name carries the forbidden words, paired with an
// innocuous body, so this control proves the path-only arm independently
// of the source-text arm above.
export const forbiddenAddressCreationPath = 'routes/addresses-new.ts'
export const forbiddenAddressCreationPathControlSource = 'export const nothing = true'

export const allowedGeneratedImportControl = '@/api/generated/hub-pairing/hub-pairing'

// A package name containing "github" is not a backend module segment.
export const allowedGithubImportControl = 'github-slugger'

export const allowedProseControl = String.raw`
  const description = 'fetch() and hub are prose, not executable references'
  const adapter = { fetch: description }
`

// Reading an EIP-7702 authorization field is not constructing an HTTP header.
export const allowedAuthorizationFieldControl = 'const tuple = event.authorization'

// Plain field reads remain allowed inside other expressions.
export const allowedAuthorizationTernaryControl = 'const rows = payment.authorization ? a : b'
export const allowedAuthorizationNullCheckControl = 'if (event.authorization === null) {}'

// Destructuring is a read, unlike an object-literal shorthand property.
// Include JSX to exercise the TSX parser.
export const allowedAuthorizationDestructureJsxControl =
  'const { authorization } = payment; const cell = <td>{authorization}</td>'

// A template substitution is a read of the identifier inside `${...}`, not a
// literal spelling of the word in the template's own text.
export const allowedAuthorizationTemplateControl = 'const s = `${authorization}`'

export const scopedAuthControls = Object.freeze({
  storage: "localStorage.getItem('vks-signer-connections')",
  token: 'const context = { token: issued.item.token }',
  header: "headers.set('Authorization', `Bearer ${context.token}`)",
  hook: 'useGetStatus({ request: { context } })',
})
