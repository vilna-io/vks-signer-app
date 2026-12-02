import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { cp, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const generatedRoot = resolve(repositoryRoot, 'src/api/generated')
const manifestName = '.generation-manifest.json'

const queryOperations = [
  'GetCurrentSession',
  'ListUsers',
  'GetUser',
  'GetAuthSettings',
  'GetStatus',
  'GetSettings',
  'GetHubPairing',
  'ListInvitations',
  'GetInvitation',
  'ListVaults',
  'GetVault',
  'ListAccounts',
  'GetAccount',
  'ListTransactions',
  'GetTransaction',
  'ListAuditEvents',
]
const mutationOperations = [
  'CreateSession',
  'DeleteCurrentSession',
  'VerifyCurrentSessionTOTP',
  'ActivateCurrentSession',
  'CreateMeTOTPSetup',
  'ConfirmMeTOTPSetup',
  'DisableMeTOTP',
  'ChangeMePassword',
  'CreateUser',
  'ResetUserAccess',
  'DeleteUser',
  'UpdateAuthSettings',
  'UpdateSettings',
  'BeginHubPairing',
  'ConfirmHubPairing',
  'CancelHubPairing',
  'AcceptInvitation',
  'RejectInvitation',
  'ApproveTransaction',
  'RejectTransaction',
]

const slash = (path) => path.replaceAll('\\', '/')
const digest = (contents) => createHash('sha256').update(contents).digest('hex')

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) files.push(...(await filesUnder(path)))
    if (entry.isFile()) files.push(path)
  }
  return files.sort()
}

async function normalizeGeneratedTree() {
  const files = (await filesUnder(generatedRoot)).filter(
    (path) => path.endsWith('.ts') && !path.endsWith(manifestName),
  )

  const manifestFiles = []
  const generatedSources = []
  for (const path of files) {
    const contents = await readFile(path, 'utf8')
    const normalized = `${contents.trimEnd()}\n`
    if (contents !== normalized) await writeFile(path, normalized)
    generatedSources.push(normalized)
    manifestFiles.push({
      path: slash(relative(generatedRoot, path)),
      sha256: digest(normalized),
    })
  }

  assertOperationHooks(generatedSources.join('\n'))

  const manifest = `${JSON.stringify({ version: 1, files: manifestFiles }, null, 2)}\n`
  await writeFile(resolve(generatedRoot, manifestName), manifest)
}

function assertOperationHooks(source) {
  const failures = []

  for (const operation of queryOperations) {
    if (!source.includes(`get${operation}QueryOptions`)) {
      failures.push(`${operation}: missing query options`)
    }
    if (!new RegExp(`export (?:const|function) use${operation}\\b`, 'u').test(source)) {
      failures.push(`${operation}: missing query hook`)
    }
    if (source.includes(`get${operation}MutationOptions`)) {
      failures.push(`${operation}: GET operation generated mutation options`)
    }
  }

  for (const operation of mutationOperations) {
    if (!source.includes(`get${operation}MutationOptions`)) {
      failures.push(`${operation}: missing mutation options`)
    }
    if (!new RegExp(`export const use${operation}\\b`, 'u').test(source)) {
      failures.push(`${operation}: missing mutation hook`)
    }
    if (source.includes(`get${operation}QueryOptions`)) {
      failures.push(`${operation}: POST action generated query options`)
    }
  }

  if (failures.length > 0) {
    throw new Error(`Generated API hook-kind assertions failed:\n${failures.join('\n')}`)
  }
}

async function snapshot(directory) {
  const files = await filesUnder(directory)
  const result = []
  for (const path of files) {
    result.push({
      path: slash(relative(directory, path)),
      sha256: digest(await readFile(path)),
    })
  }
  return result
}

async function runGeneration(directory) {
  await new Promise((resolvePromise, rejectPromise) => {
    const child = spawn('npm', ['run', 'generate:api'], {
      cwd: directory,
      stdio: 'inherit',
    })
    child.once('error', rejectPromise)
    child.once('exit', (code, signal) => {
      if (code === 0) resolvePromise()
      else rejectPromise(new Error(`API generation failed (${signal ?? `exit ${String(code)}`})`))
    })
  })
}

async function verifyGeneratedTree() {
  const temporaryRoot = await mkdtemp(join(tmpdir(), 'vks-signer-app-api-'))
  const isolatedGenerated = resolve(temporaryRoot, 'src/api/generated')
  try {
    for (const name of ['package.json', 'orval.config.ts', 'scripts', 'src']) {
      await cp(resolve(repositoryRoot, name), resolve(temporaryRoot, name), { recursive: true })
    }
    await symlink(resolve(repositoryRoot, 'node_modules'), resolve(temporaryRoot, 'node_modules'), 'dir')
    await rm(isolatedGenerated, { recursive: true, force: true })
    const before = await snapshot(generatedRoot)
    await runGeneration(temporaryRoot)
    const after = await snapshot(isolatedGenerated)

    if (JSON.stringify(before) !== JSON.stringify(after)) {
      const beforePaths = new Set(before.map(({ path }) => path))
      const afterPaths = new Set(after.map(({ path }) => path))
      const changed = after
        .filter(({ path, sha256 }) => {
          const prior = before.find((item) => item.path === path)
          return prior?.sha256 !== sha256
        })
        .map(({ path }) => path)
      const removed = before.filter(({ path }) => !afterPaths.has(path)).map(({ path }) => path)
      const added = after.filter(({ path }) => !beforePaths.has(path)).map(({ path }) => path)
      const paths = [...new Set([...added, ...changed, ...removed])].sort()
      throw new Error(`Generated API client drift detected:\n${paths.join('\n')}`)
    }

    console.log('Generated API client matches the signer contract.')
  } finally {
    // Only temporary files are removed; the contributor checkout is never rewritten.
    await rm(temporaryRoot, { recursive: true, force: true })
  }
}

if (process.argv.includes('--verify')) await verifyGeneratedTree()
else await normalizeGeneratedTree()
