import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { contractRefFromPackageJson, fetchContract } from './contract-ref.mjs'

const appRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const ref = contractRefFromPackageJson(readFileSync(path.join(appRoot, 'package.json'), 'utf8'))
const workDir = mkdtempSync(path.join(tmpdir(), 'vks-signer-app-contract-'))
try {
  const input = path.join(workDir, 'public.gen.yaml')
  writeFileSync(input, fetchContract(workDir, ref))
  const env = { ...process.env, VKS_SIGNER_OPENAPI: input }
  execFileSync(process.execPath, [path.join(appRoot, 'node_modules/orval/dist/bin/orval.mjs')], {
    cwd: appRoot, env, stdio: 'inherit',
  })
  execFileSync(process.execPath, [path.join(appRoot, 'scripts/normalize-generated-api.mjs')], {
    cwd: appRoot, env, stdio: 'inherit',
  })
} finally {
  rmSync(workDir, { recursive: true, force: true })
}
