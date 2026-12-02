import { execFileSync } from 'node:child_process'

/** @param {string} text */
export function contractRefFromPackageJson(text) {
  const { contractRef } = JSON.parse(text)
  if (typeof contractRef !== 'string' || !/^[0-9a-f]{40}$/.test(contractRef)) {
    throw new Error('package.json contractRef must be a qualified full vks-openapi commit SHA')
  }
  return contractRef
}

/** Fetch only the immutable signer contract into an isolated Git repository.
 * @param {string} directory
 * @param {string} ref
 */
export function fetchContract(directory, ref) {
  const git = (args) => execFileSync('git', ['-C', directory, ...args], { stdio: ['ignore', 'pipe', 'inherit'] })
  git(['init', '--quiet'])
  git(['fetch', '--quiet', '--depth=1', 'https://github.com/vilna-io/vks-openapi.git', ref])
  const actual = git(['rev-parse', 'FETCH_HEAD^{commit}']).toString().trim()
  if (actual !== ref) throw new Error(`Contract fetch resolved ${actual}, expected ${ref}`)
  return git(['show', `${ref}:signer/public.gen.yaml`])
}
