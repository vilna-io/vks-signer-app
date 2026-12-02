// Static source boundary matrix (mise run lint:boundaries).
// Direct network is restricted to fetcher; generated snapshots are hash-checked.
// Scoped capabilities: connectionStorage may access localStorage, sessionContext
// owns bearer contexts, and fetcher alone constructs Authorization from a captured
// context. No scope permits credentialed requests or other browser storage.
// Lowercase EIP-7702 authorization reads remain valid contract data.
// These are structural AST checks, not full data-flow or runtime validation;
// scoped positive and negative controls exercise the production scanner.
//
// Structural limitations, exercised by the scanner's controls:
//   - Network constructors (`new XMLHttpRequest`/`WebSocket`/`EventSource`)
//     need the `new <callee>` shape itself in the tree, so NONE of the
//     following are caught: an intermediate variable
//     (`const XHR = window.XMLHttpRequest; new XHR()`, and its
//     element-access form `window['XMLHttpRequest']`), `Reflect.get`, or a
//     non-literal computed key — measured, none of those put `new` in front
//     of a matching identifier or property/element access.
//   - The four storage globals (`localStorage`/`sessionStorage`/
//     `indexedDB`/`caches`) ARE caught through an intermediate variable
//     (`const ls = window.localStorage; ls.setItem(...)`, or its
//     element-access form `window['localStorage']`) — measured — because
//     the walk matches the guarded access wherever it lexically occurs, in
//     the alias's own initializer, not only at the point of use.
//     `Reflect.get` and a non-literal computed key are NOT caught for these
//     either — measured (`Reflect.get(window, 'localStorage')`,
//     `window['local' + 'Storage']`).
//   - `document.cookie` does NOT share the storage globals' alias coverage:
//     `document` alone is not itself a guarded access, so aliasing
//     `document` (`const d = document; d.cookie = 'x'`) is NOT caught —
//     measured — only the direct forms are (`document.cookie`,
//     `document['cookie']`, `window.document.cookie`,
//     `window['document'].cookie`). `Reflect.get` reaching `document` or
//     `cookie` is likewise NOT caught.
// Bare-identifier matching (`localStorage`, `caches`, `WebSocket`, …) also
// shares the pre-existing `fetch` check's false-positive class: a local
// variable or destructured binding literally named the same as a guarded
// global is refused too, exactly as a hypothetical local `fetch` already
// was before this file guarded anything else.

import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import {
  scopedAuthControls,
  allowedAuthorizationDestructureJsxControl,
  allowedAuthorizationFieldControl,
  allowedAuthorizationNullCheckControl,
  allowedAuthorizationTemplateControl,
  allowedAuthorizationTernaryControl,
  allowedGeneratedImportControl,
  allowedGithubImportControl,
  allowedProseControl,
  directFetchControls,
  forbiddenAddressCreationPath,
  forbiddenAddressCreationPathControlSource,
  forbiddenAddressCreationSourceControl,
  forbiddenAtFetcherPathControls,
  forbiddenAuthorizationJsxControl,
  forbiddenBrowserStorageControls,
  forbiddenCredentialTokenControls,
  forbiddenImportControls,
  forbiddenNetworkLibraryImportControls,
  forbiddenNetworkVectorControls,
} from './boundary-negative-controls.mjs'

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const sourceRoot = resolve(repositoryRoot, 'src')
const fetcherPath = resolve(sourceRoot, 'api/fetcher.ts')
const jsonMediaTypePath = resolve(sourceRoot, 'api/jsonMediaType.ts')
const sessionContextPath = resolve(sourceRoot, 'auth/sessionContext.ts')
const environmentPath = resolve(sourceRoot, 'app/environment.ts')
const generatedRoot = resolve(sourceRoot, 'api/generated')
const manifestPath = resolve(generatedRoot, '.generation-manifest.json')

const violations = []

const slash = (path) => path.replaceAll('\\', '/')
const repositoryPath = (path) => slash(relative(repositoryRoot, path))

async function filesUnder(directory) {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') return []
    throw error
  }

  const files = []
  for (const entry of entries) {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) files.push(...(await filesUnder(path)))
    if (entry.isFile()) files.push(path)
  }
  return files.sort()
}

function importedSpecifiers(source) {
  const specifiers = []
  const patterns = [
    /\b(?:import|export)\s+(?:[^'";]+?\s+from\s+)?['"]([^'"]+)['"]/gu,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/gu,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/gu,
  ]

  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) specifiers.push(match[1])
  }
  return specifiers
}

function resolvesInsideGeneratedClient(specifier, importerPath) {
  let resolved
  if (specifier.startsWith('@/')) resolved = resolve(sourceRoot, specifier.slice(2))
  else if (specifier.startsWith('.')) resolved = resolve(dirname(importerPath), specifier)
  else return false

  return resolved === generatedRoot || resolved.startsWith(`${generatedRoot}/`)
}

// Match backend module segments, including hubclient and hubapp, without
// rejecting unrelated package names such as github-slugger.
const hubSpecifierPattern = /(^|[/@_-])hub(?:client|app|[/@_.-]|$)/u

function isForbiddenImport(specifier, importerPath) {
  const normalized = specifier.toLowerCase()
  // Generated signer-client modules legitimately include the resource name
  // "hub-pairing". Their manifest and drift gate prove their signer-contract origin.
  if (resolvesInsideGeneratedClient(specifier, importerPath)) return false

  return (
    hubSpecifierPattern.test(normalized) ||
    normalized.includes('protobuf') ||
    normalized.includes('relayv1') ||
    normalized.includes('github.com/vilna-io/vks-signer') ||
    normalized.includes('vks-signer/internal') ||
    /(^|\/)internal\/(?:app|domain|infrastructure|transport)(?:\/|$)/u.test(normalized) ||
    /(^|[/@_-])signer[/_-]domain([/@_.-]|$)/u.test(normalized)
  )
}

const forbiddenNetworkLibrarySpecifiers = ['axios', 'ky', 'got', 'superagent', 'socket.io-client', 'ws']

function isForbiddenNetworkLibraryImport(specifier) {
  const normalized = specifier.toLowerCase()
  return forbiddenNetworkLibrarySpecifiers.some(
    (name) => normalized === name || normalized.startsWith(`${name}/`),
  )
}

function isDeclarationOrPropertyName(node) {
  const parent = node.parent
  if (!parent) return false

  if (
    (ts.isVariableDeclaration(parent) ||
      ts.isParameter(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isFunctionExpression(parent) ||
      ts.isClassDeclaration(parent) ||
      ts.isClassExpression(parent) ||
      ts.isInterfaceDeclaration(parent) ||
      ts.isTypeAliasDeclaration(parent) ||
      ts.isImportClause(parent) ||
      ts.isImportSpecifier(parent) ||
      ts.isNamespaceImport(parent) ||
      ts.isBindingElement(parent)) &&
    parent.name === node
  ) {
    return true
  }

  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isPropertyDeclaration(parent) && parent.name === node) ||
    (ts.isPropertySignature(parent) && parent.name === node) ||
    (ts.isMethodDeclaration(parent) && parent.name === node) ||
    (ts.isMethodSignature(parent) && parent.name === node)
  )
}

function isGlobalObject(node) {
  return ts.isIdentifier(node) && ['globalThis', 'self', 'window'].includes(node.text)
}

function isGlobalFetchBinding(node) {
  const binding = node.parent
  if (!binding || !ts.isBindingElement(binding)) return false
  const pattern = binding.parent
  const declaration = pattern.parent
  if (!ts.isObjectBindingPattern(pattern) || !ts.isVariableDeclaration(declaration)) return false
  if (!declaration.initializer || !isGlobalObject(declaration.initializer)) return false

  const selectedName = binding.propertyName ?? binding.name
  return (
    (ts.isIdentifier(selectedName) || ts.isStringLiteral(selectedName)) && selectedName.text === 'fetch'
  )
}

function parseSource(source, fileName) {
  const scriptKind = /\.[jt]sx$/u.test(fileName) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  return ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, scriptKind)
}

function referencesGlobalFetch(source, fileName) {
  const sourceFile = parseSource(source, fileName)
  let found = false

  function visit(node) {
    if (found) return

    if (ts.isIdentifier(node) && node.text === 'fetch' && isGlobalFetchBinding(node)) {
      found = true
      return
    }
    if (ts.isIdentifier(node) && node.text === 'fetch' && !isDeclarationOrPropertyName(node)) {
      found = true
      return
    }
    if (
      ts.isPropertyAccessExpression(node) &&
      node.name.text === 'fetch' &&
      isGlobalObject(node.expression)
    ) {
      found = true
      return
    }
    if (
      ts.isElementAccessExpression(node) &&
      isGlobalObject(node.expression) &&
      ts.isStringLiteral(node.argumentExpression) &&
      node.argumentExpression.text === 'fetch'
    ) {
      found = true
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return found
}

const forbiddenNetworkConstructorNames = ['XMLHttpRequest', 'WebSocket', 'EventSource']

// Residual, deliberately out of scope: aliasing a forbidden global through an
// intermediate variable (`const XHR = window['XMLHttpRequest']; new XHR()`),
// `Reflect.get`, or any computed key that is not a literal string cannot be
// resolved statically and is not attempted here.
function forbiddenNetworkConstructorName(callee) {
  if (ts.isIdentifier(callee) && forbiddenNetworkConstructorNames.includes(callee.text)) {
    return callee.text
  }
  if (
    ts.isPropertyAccessExpression(callee) &&
    forbiddenNetworkConstructorNames.includes(callee.name.text) &&
    isGlobalObject(callee.expression)
  ) {
    return callee.name.text
  }
  if (
    ts.isElementAccessExpression(callee) &&
    isGlobalObject(callee.expression) &&
    ts.isStringLiteral(callee.argumentExpression) &&
    forbiddenNetworkConstructorNames.includes(callee.argumentExpression.text)
  ) {
    return callee.argumentExpression.text
  }
  return null
}

function isSendBeaconCall(node) {
  if (!ts.isCallExpression(node)) return false
  const callee = node.expression
  if (ts.isIdentifier(callee) && callee.text === 'sendBeacon') return true
  return ts.isPropertyAccessExpression(callee) && callee.name.text === 'sendBeacon'
}

function referencesForbiddenNetworkObject(source, fileName) {
  const sourceFile = parseSource(source, fileName)
  let found = null

  function visit(node) {
    if (found) return

    if (ts.isNewExpression(node)) {
      const name = forbiddenNetworkConstructorName(node.expression)
      if (name) {
        found = name
        return
      }
    }
    if (isSendBeaconCall(node)) {
      found = 'sendBeacon'
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return found
}

const forbiddenStorageGlobals = ['localStorage', 'sessionStorage', 'indexedDB', 'caches']

function isForbiddenStorageIdentifier(node) {
  return (
    ts.isIdentifier(node) && forbiddenStorageGlobals.includes(node.text) && !isDeclarationOrPropertyName(node)
  )
}

// Mirrors `referencesGlobalFetch`'s element-access arm (`window['fetch']`):
// `window['localStorage']`, `globalThis['sessionStorage']`, etc. Of the
// residuals named above, only `Reflect.get` and a non-literal computed key
// apply here — an intermediate-variable alias IS caught, because its own
// initializer still contains the guarded access this function matches.
function globalStorageAccessName(node) {
  if (
    ts.isPropertyAccessExpression(node) &&
    forbiddenStorageGlobals.includes(node.name.text) &&
    isGlobalObject(node.expression)
  ) {
    return node.name.text
  }
  if (
    ts.isElementAccessExpression(node) &&
    isGlobalObject(node.expression) &&
    ts.isStringLiteral(node.argumentExpression) &&
    forbiddenStorageGlobals.includes(node.argumentExpression.text)
  ) {
    return node.argumentExpression.text
  }
  return null
}

// `document` itself, reached as a bare identifier, through a global object
// (`window.document`), or through a global object by element access
// (`window['document']`) — so `window.document.cookie` is caught, not only
// the bare `document.cookie` form.
function isDocumentReference(node) {
  if (ts.isIdentifier(node) && node.text === 'document') return true
  if (
    ts.isPropertyAccessExpression(node) &&
    node.name.text === 'document' &&
    isGlobalObject(node.expression)
  ) {
    return true
  }
  return (
    ts.isElementAccessExpression(node) &&
    isGlobalObject(node.expression) &&
    ts.isStringLiteral(node.argumentExpression) &&
    node.argumentExpression.text === 'document'
  )
}

function isDocumentCookieAccess(node) {
  if (ts.isPropertyAccessExpression(node) && node.name.text === 'cookie' && isDocumentReference(node.expression)) {
    return true
  }
  return (
    ts.isElementAccessExpression(node) &&
    isDocumentReference(node.expression) &&
    ts.isStringLiteral(node.argumentExpression) &&
    node.argumentExpression.text === 'cookie'
  )
}

function referencesForbiddenBrowserStorage(source, fileName) {
  const sourceFile = parseSource(source, fileName)
  let found = null

  function visit(node) {
    if (found) return

    if (isForbiddenStorageIdentifier(node) && !(fileName === 'src/auth/connectionStorage.ts' && node.text === 'localStorage')) {
      found = node.text
      return
    }
    const globalStorageName = globalStorageAccessName(node)
    if (globalStorageName && !(fileName === 'src/auth/connectionStorage.ts' && globalStorageName === 'localStorage')) {
      found = globalStorageName
      return
    }
    if (isDocumentCookieAccess(node)) {
      found = 'document.cookie'
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return found
}

// Whole-word `authorization`, any case, anywhere inside literal TEXT: a
// StringLiteral/NoSubstitutionTemplateLiteral value or one static segment of
// an interpolated template. A wire header name is a piece of text, not a
// code shape, so a substring match against the exact contract word is right
// here (`X-Authorization`, `{"authorization":"x"}`, `'Authorization
// '.trim()`); the whole-text-equality this replaced missed all three.
const AUTHORIZATION_WORD = /\bauthorization\b/iu

// Strips wrappers that leave an assignment's real target underneath:
// `(x.authorization) = v`, `(x.authorization as string) = v`,
// `x.authorization! = v`, `x.authorization satisfies T = v`. Looped because
// these compose (`(x.authorization as string)!`).
function unwrapAssignmentTarget(node) {
  let current = node
  for (;;) {
    if (ts.isParenthesizedExpression(current) || ts.isNonNullExpression(current)) {
      current = current.expression
    } else if (
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isTypeAssertionExpression(current)
    ) {
      current = current.expression
    } else {
      return current
    }
  }
}

// The element-access arm below is defense in depth, not the primary catch:
// a computed key like `headers['authorization']` is already refused by the
// literal-text check above, since its argument is itself a StringLiteral
// matching `AUTHORIZATION_WORD`. Kept for a reader tracing "what refuses an
// assignment" from this function alone, and in case a future literal check
// narrows in a way this one would not.
function isAuthorizationAssignmentTarget(node) {
  const target = unwrapAssignmentTarget(node)
  if (ts.isPropertyAccessExpression(target)) return target.name.text === 'authorization'
  return (
    ts.isElementAccessExpression(target) &&
    ts.isStringLiteralLike(target.argumentExpression) &&
    target.argumentExpression.text === 'authorization'
  )
}

function authorizationPropertyNameText(name) {
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return name.text
  return null
}

// Distinguish header/token construction from ordinary reads by AST role,
// rather than matching raw source spelling. Refused:
//   - a StringLiteral, NoSubstitutionTemplateLiteral, or template segment
//     whose text contains the whole word `authorization`, any case;
//   - an Identifier or PrivateIdentifier whose text, lowercased, equals
//     `authorization` but is not exactly that (any miscased spelling);
//   - a PrivateIdentifier named `#authorization`, any case, full stop: a
//     private class field is a declared name, never a bare read here;
//   - a declared property name: a ShorthandPropertyAssignment, a
//     PropertyAssignment, a PropertySignature, or a PropertyDeclaration
//     named `authorization` (`{ authorization }`, `{ authorization: v }`,
//     `authorization?: string` in a type or class);
//   - an assignment target under any assignment operator (`=` through
//     `??=`), unwrapped through parentheses, `as`, `satisfies`, an angle-
//     bracket type assertion, and `!`, in any combination;
//   - a JsxAttribute named `authorization`.
// Allowed is a bare lowercase Identifier read in any expression position,
// including a destructuring BindingElement (`const { authorization } = x`,
// a different AST node than the shorthand property that reads identically
// in source) and a template substitution (`` `${authorization}` ``, a read
// of the identifier, not literal text).
// Residuals, honestly: a method, getter, or enum member named
// `authorization` is not a checked declaration kind and passes; header
// state built through `Object.assign` with a getter, or through
// `Object.defineProperty`/a `Headers` instance with a runtime-computed
// non-literal key, is a structural check's blind spot, not a data-flow one.
// `src/api/fetcher.ts` is the only file allowed to send a request, and is
// scanned by this same predicate. Conservatively, a JSX prop merely named
// `authorization` for an unrelated reason (`authorization={x.authorization}`)
// or an object literal re-exported by that same shorthand name
// (`export const c = { authorization }`) is refused too; the fix there is to
// rename the prop or variable, not to weaken this predicate.
function referencesAuthorizationHeaderState(source, fileName) {
  const sourceFile = parseSource(source, fileName)
  let found = false

  function visit(node) {
    if (found) return

    if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      if (AUTHORIZATION_WORD.test(node.text)) {
        found = true
        return
      }
    } else if (ts.isStringLiteralLike(node)) {
      if (AUTHORIZATION_WORD.test(node.text)) {
        found = true
        return
      }
    } else if (ts.isPrivateIdentifier(node)) {
      if (node.text.replace(/^#/u, '').toLowerCase() === 'authorization') {
        found = true
        return
      }
    } else if (ts.isIdentifier(node)) {
      // Identifiers keep exact-name classification, not a substring match:
      // `authorizationRows`/`authorization_list`/`EVMAuthorizationTuple` are
      // each one token, never equal to `authorization` alone. Only the
      // exact lowercase spelling is the contract's own field and passes;
      // any other case is refused right here, unconditionally.
      if (node.text.toLowerCase() === 'authorization' && node.text !== 'authorization') {
        found = true
        return
      }
    }

    // `{ authorization }` as an object literal's shorthand property builds a
    // key named `authorization` from a same-named value. A destructuring
    // pattern that reads identically in source (`const { authorization } =
    // x`) parses to a BindingElement, a different node kind, and is a read.
    if (ts.isShorthandPropertyAssignment(node) && node.name.text === 'authorization') {
      found = true
      return
    }
    // `{ authorization: v }`, `authorization?: string` in a type or class:
    // the declared property-name position, which a bare-identifier read is
    // not.
    if (
      (ts.isPropertyAssignment(node) || ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)) &&
      authorizationPropertyNameText(node.name) === 'authorization'
    ) {
      found = true
      return
    }
    // `headers.authorization = value`, `headers.authorization ??= value`,
    // `(headers.authorization as string) = value`: any assignment operator,
    // and unwrapped through any combination of the wrappers named above.
    if (
      ts.isBinaryExpression(node) &&
      ts.isAssignmentOperator(node.operatorToken.kind) &&
      isAuthorizationAssignmentTarget(node.left)
    ) {
      found = true
      return
    }
    if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && node.name.text === 'authorization') {
      found = true
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return found
}

// The real sweep and negative controls use exactly this scanner. Exceptions
// apply to individual capabilities at exact paths, never to a whole module.
function scanSource(source, path) {
  const displayPath = repositoryPath(path)
  const found = []

  if (path !== fetcherPath && referencesGlobalFetch(source, displayPath)) {
    found.push(`${displayPath}: direct fetch is restricted to src/api/fetcher.ts`)
  }
  const networkVector = referencesForbiddenNetworkObject(source, displayPath)
  if (networkVector) {
    found.push(`${displayPath}: ${networkVector} is not an allowed networking boundary`)
  }
  const storageVector = referencesForbiddenBrowserStorage(source, displayPath)
  if (storageVector) {
    found.push(`${displayPath}: ${storageVector} is not an allowed browser-storage boundary`)
  }
  for (const specifier of importedSpecifiers(source)) {
    if (isForbiddenImport(specifier, path)) {
      found.push(`${displayPath}: forbidden import ${JSON.stringify(specifier)}`)
    }
    if (isForbiddenNetworkLibraryImport(specifier)) {
      found.push(`${displayPath}: forbidden networking library import ${JSON.stringify(specifier)}`)
    }
  }
  // Match both repository-relative paths and source text so an address-creation
  // file cannot evade the check through an innocuous body.
  if (/(?:create[-_. ]?address|addresses?[_./-]new)/iu.test(`${displayPath}\n${source}`)) {
    found.push(`${displayPath}: signer-app cannot expose address creation`)
  }
  if (/\bcredentials\s*:\s*['"](?:include|same-origin)['"]/u.test(source)) {
    found.push(`${displayPath}: credentialed requests are forbidden`)
  }
  // Only fetcher may build a bearer header; token state stays in the registry.
  if (
    (path !== fetcherPath && referencesAuthorizationHeaderState(source, displayPath)) ||
    (path !== fetcherPath && /\bBearer\s/iu.test(source)) ||
    /\b(?:api[-_]?token|session[-_]?token)\b/iu.test(source)
  ) {
    found.push(`${displayPath}: Auth, cookie, session, and API-token state are forbidden`)
  }

  const sourceFile = parseSource(source, displayPath)
  function checkToken(node) {
    const declaration = (ts.isPropertyAssignment(node) || ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)) && node.name.getText(sourceFile).replace(/['"]/gu, '') === 'token'
    const read = ts.isPropertyAccessExpression(node) && node.name.text === 'token'
    const credentialRead = read && /^(?:context|issued\.item)$/u.test(node.expression.getText(sourceFile))
    const destructure = ts.isBindingElement(node) && (node.propertyName ?? node.name).getText(sourceFile) === 'token'
    if ((declaration || credentialRead || destructure) && path !== sessionContextPath && !(path === fetcherPath && credentialRead)) {
      found.push(`${displayPath}: tokens belong to sessionContext`)
    }
    ts.forEachChild(node, checkToken)
  }
  checkToken(sourceFile)
  if (path !== environmentPath && /(?:import\.meta\.env\.VITE_SIGNER_API_URL|window\.__VKS_SIGNER_CONFIG__)/u.test(source)) {
    found.push(`${displayPath}: runtime URL is read only by environment`)
  }
  if (path !== sessionContextPath && /initialSignerAPIURL\s*\(/u.test(source) && path !== environmentPath) {
    found.push(`${displayPath}: initial URL is read only during registry initialization`)
  }
  return found
}

function checkNegativeControls() {
  const controlPath = resolve(sourceRoot, 'routes/boundary-negative-control.ts')
  // JSX syntax needs the TSX script kind to parse at all; `.ts` mode reads
  // `<td>` as a type assertion instead. Every other control here is plain
  // TypeScript and stays on the `.ts` path above.
  const controlPathTsx = resolve(sourceRoot, 'routes/boundary-negative-control.tsx')

  const capabilities = [
    ['storage', scopedAuthControls.storage, resolve(sourceRoot, 'auth/connectionStorage.ts')],
    ['token', scopedAuthControls.token, resolve(sourceRoot, 'auth/sessionContext.ts')],
    ['header', scopedAuthControls.header, fetcherPath],
  ]
  for (const [name, source, allowedPath] of capabilities) {
    for (const [, , otherPath] of capabilities) {
      if (otherPath !== allowedPath && scanSource(source, otherPath).length === 0) violations.push(`checker control: ${name} capability escaped its scope`)
    }
    if (scanSource(source, allowedPath).length > 0) violations.push(`checker control: scoped ${name} capability rejected`)
    if (scanSource(source, controlPath).length === 0) violations.push(`checker control: route ${name} capability accepted`)
    for (const forbidden of forbiddenBrowserStorageControls.slice(1).filter((value) => !value.includes('localStorage'))) {
      if (scanSource(forbidden, allowedPath).length === 0) violations.push(`checker control: storage escaped in ${name}`)
    }
    if (scanSource("const options = { credentials: 'include' }", allowedPath).length === 0) violations.push(`checker control: credential policy escaped in ${name}`)
  }
  if (scanSource(scopedAuthControls.hook, controlPath).length > 0) violations.push('checker control: context hook rejected')
  for (const specifier of forbiddenImportControls) {
    const source = `import x from '${specifier}'`
    if (scanSource(source, controlPath).length === 0) {
      violations.push(`checker control: forbidden import ${JSON.stringify(specifier)} was accepted`)
    }
  }
  for (const specifier of forbiddenNetworkLibraryImportControls) {
    const source = `import x from '${specifier}'`
    if (scanSource(source, controlPath).length === 0) {
      violations.push(
        `checker control: forbidden networking library import ${JSON.stringify(specifier)} was accepted`,
      )
    }
  }
  for (const source of directFetchControls) {
    if (scanSource(source, controlPath).length === 0) {
      violations.push(`checker control: direct global fetch was accepted in ${JSON.stringify(source)}`)
    }
  }
  for (const source of forbiddenNetworkVectorControls) {
    if (scanSource(source, controlPath).length === 0) {
      violations.push(`checker control: forbidden network vector was accepted in ${JSON.stringify(source)}`)
    }
  }
  for (const source of forbiddenBrowserStorageControls) {
    if (scanSource(source, controlPath).length === 0) {
      violations.push(`checker control: forbidden browser storage vector was accepted in ${JSON.stringify(source)}`)
    }
  }
  for (const source of forbiddenAtFetcherPathControls) {
    if (scanSource(source, fetcherPath).length === 0) {
      violations.push(
        `checker control: forbidden vector was accepted inside src/api/fetcher.ts in ${JSON.stringify(source)}`,
      )
    }
  }
  for (const source of forbiddenCredentialTokenControls) {
    if (scanSource(source, controlPath).length === 0) {
      violations.push(`checker control: forbidden credential/token state was accepted in ${JSON.stringify(source)}`)
    }
  }
  if (scanSource(forbiddenAuthorizationJsxControl, controlPathTsx).length === 0) {
    violations.push(
      `checker control: forbidden credential/token state was accepted in ${JSON.stringify(forbiddenAuthorizationJsxControl)}`,
    )
  }
  if (scanSource(forbiddenAddressCreationSourceControl, controlPath).length === 0) {
    violations.push(
      `checker control: address creation was accepted in ${JSON.stringify(forbiddenAddressCreationSourceControl)}`,
    )
  }
  // Proves the path-only arm of the same check, independent of the
  // source-text arm just above: the body here names nothing forbidden, only
  // the synthetic path does.
  const addressCreationPathControlPath = resolve(sourceRoot, forbiddenAddressCreationPath)
  if (
    scanSource(forbiddenAddressCreationPathControlSource, addressCreationPathControlPath).length === 0
  ) {
    violations.push(
      `checker control: address creation was accepted for path ${JSON.stringify(forbiddenAddressCreationPath)}`,
    )
  }
  if (scanSource(`import x from '${allowedGeneratedImportControl}'`, controlPath).length > 0) {
    violations.push('checker control: generated signer-client import was rejected')
  }
  if (scanSource(`import x from '${allowedGithubImportControl}'`, controlPath).length > 0) {
    violations.push(`checker control: legitimate import ${JSON.stringify(allowedGithubImportControl)} was rejected`)
  }
  if (scanSource(allowedProseControl, controlPath).length > 0) {
    violations.push('checker control: prose or an object property was treated as global fetch')
  }
  if (scanSource(allowedAuthorizationFieldControl, controlPath).length > 0) {
    violations.push(
      `checker control: the contract's lowercase authorization field was rejected in ${JSON.stringify(allowedAuthorizationFieldControl)}`,
    )
  }
  if (scanSource(allowedAuthorizationTernaryControl, controlPath).length > 0) {
    violations.push(
      `checker control: the contract's lowercase authorization field was rejected in ${JSON.stringify(allowedAuthorizationTernaryControl)}`,
    )
  }
  if (scanSource(allowedAuthorizationNullCheckControl, controlPath).length > 0) {
    violations.push(
      `checker control: the contract's lowercase authorization field was rejected in ${JSON.stringify(allowedAuthorizationNullCheckControl)}`,
    )
  }
  if (scanSource(allowedAuthorizationDestructureJsxControl, controlPathTsx).length > 0) {
    violations.push(
      `checker control: the contract's lowercase authorization field was rejected in ${JSON.stringify(allowedAuthorizationDestructureJsxControl)}`,
    )
  }
  if (scanSource(allowedAuthorizationTemplateControl, controlPath).length > 0) {
    violations.push(
      `checker control: the contract's lowercase authorization field was rejected in ${JSON.stringify(allowedAuthorizationTemplateControl)}`,
    )
  }
}

async function checkSourceBoundaries() {
  const sourceFiles = (await filesUnder(sourceRoot)).filter(
    (path) => /\.[cm]?[jt]sx?$/u.test(path) && !path.startsWith(`${generatedRoot}/`),
  )

  for (const path of sourceFiles) {
    const source = await readFile(path, 'utf8')
    violations.push(...scanSource(source, path))
  }
}

async function checkFetcher() {
  let source
  try {
    source = await readFile(fetcherPath, 'utf8')
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      violations.push('src/api/fetcher.ts: missing the only permitted networking boundary')
      return
    }
    throw error
  }

  let environmentSource = ''
  try {
    environmentSource = await readFile(environmentPath, 'utf8')
  } catch (error) {
    if (!(error && typeof error === 'object' && error.code === 'ENOENT')) throw error
  }

  if (
    !/context\.normalizedBaseURL/u.test(source) || /completeSignerAPIURL|initialSignerAPIURL|app\/environment/u.test(source) || !/initialSignerAPIURL/u.test(environmentSource) ||
    !/import\.meta\.env\.VITE_SIGNER_API_URL/u.test(environmentSource) ||
    !/import\.meta\.env\.DEV/u.test(environmentSource) ||
    !/window\.__VKS_SIGNER_CONFIG__/u.test(environmentSource)
  ) {
    violations.push('src/api/fetcher.ts: read the complete API URL from runtime config (Vite env only in development)')
  }
  for (const policy of ["credentials: 'omit'", "redirect: 'error'", "'no-store'", "requestHeaders.has('Authorization')"]) {
    if (!source.includes(policy)) violations.push(`src/api/fetcher.ts: required transport policy missing: ${policy}`)
  }
  if (/\/v1(?:\/|['"`])/u.test(`${source}\n${environmentSource}`)) {
    violations.push('src/api/fetcher.ts: do not append a hard-coded /v1 prefix')
  }
  // scanSource applies credential and token checks across application files.
}

async function checkJSONMediaTypes() {
  let source
  try {
    source = await readFile(jsonMediaTypePath, 'utf8')
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      violations.push('src/api/jsonMediaType.ts: missing structured JSON media-type detector')
      return
    }
    throw error
  }

  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText
  const module = await import(`data:text/javascript,${encodeURIComponent(javascript)}`)
  const isJSONMediaType = module.isJSONMediaType
  if (typeof isJSONMediaType !== 'function') {
    violations.push('src/api/jsonMediaType.ts: isJSONMediaType export is missing')
    return
  }

  const accepted = [
    'application/json',
    'application/json; charset=utf-8',
    'Application/Problem+JSON; Charset=UTF-8',
    'application/vnd.api+json',
    'text/example+json; profile="manager"',
  ]
  const rejected = [
    null,
    '',
    'text/plain',
    'application/json-seq',
    'application/',
    'application/+json',
    'application/problem/json',
  ]

  for (const mediaType of accepted) {
    if (!isJSONMediaType(mediaType)) {
      violations.push(`src/api/jsonMediaType.ts: rejected JSON media type ${JSON.stringify(mediaType)}`)
    }
  }
  for (const mediaType of rejected) {
    if (isJSONMediaType(mediaType)) {
      violations.push(`src/api/jsonMediaType.ts: accepted non-JSON media type ${JSON.stringify(mediaType)}`)
    }
  }
}

const digest = (contents) => createHash('sha256').update(contents).digest('hex')

async function checkGeneratedManifest() {
  let manifest
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      violations.push('src/api/generated: generation manifest is missing; run mise run generate:api')
      return
    }
    violations.push(`src/api/generated/.generation-manifest.json: invalid manifest (${String(error)})`)
    return
  }

  const generatedFiles = (await filesUnder(generatedRoot)).filter(
    (path) => path !== manifestPath && path.endsWith('.ts'),
  )
  const actual = []
  for (const path of generatedFiles) {
    actual.push({
      path: slash(relative(generatedRoot, path)),
      sha256: digest(await readFile(path)),
    })
  }

  if (manifest?.version !== 1 || !Array.isArray(manifest.files)) {
    violations.push('src/api/generated/.generation-manifest.json: unsupported manifest shape')
    return
  }

  if (JSON.stringify(manifest.files) !== JSON.stringify(actual)) {
    violations.push('src/api/generated: files were edited outside mise run generate:api')
  }
}

checkNegativeControls()
await checkSourceBoundaries()
await checkFetcher()
await checkJSONMediaTypes()
await checkGeneratedManifest()

if (violations.length > 0) {
  for (const violation of violations) console.error(`boundary: ${violation}`)
  process.exitCode = 1
} else {
  console.log('Signer-app boundaries are valid.')
}
