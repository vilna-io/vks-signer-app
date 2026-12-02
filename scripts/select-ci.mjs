import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const full = process.env.EVENT !== 'pull_request'
const base = process.env.BASE
const head = process.env.HEAD
if (!full && ![base, head].every((sha) => /^[0-9a-f]{40}$/.test(sha ?? ''))) {
  throw new Error('Missing immutable PR baseline or head')
}
const paths = full ? [] : execFileSync('git', ['diff', '--no-renames', '--name-only', '-z', `${base}...${head}`]).toString().split('\0').filter(Boolean)
const documentation = (name) => name === 'README.md' || name === 'SECURITY.md' || ((name.startsWith('mock/') || name.startsWith('docs/')) && name.endsWith('.md'))
const app = full || paths.some((name) => !documentation(name))
const shared = (name) => /^(package(?:-lock)?\.json$|mise(?:\.toml|\.lock)$|mise-tasks\/|\.github\/|scripts\/select-ci\.mjs$)/.test(name)
const api = full || paths.some((name) => shared(name) || name === 'orval.config.ts' || name.startsWith('src/api/generated/') || (name.startsWith('scripts/') && name !== 'scripts/cloudflare-worker.mjs'))
const cloudflare = full || paths.some((name) => shared(name) || /^(src\/|public\/|scripts\/cloudflare|wrangler\.toml$|vite\.config\.|tsconfig(?:\.[^/]+)?\.json$|index\.html$|\.env(?:\.|$))/.test(name))
appendFileSync(process.env.GITHUB_OUTPUT, `app=${app}\ncloudflare=${cloudflare}\napi=${api}\n`)
