import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'

function visit(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const name = resolve(directory, entry.name)
    return entry.isDirectory() ? visit(name) : name.endsWith('.md') ? [name] : []
  })
}
for (const file of [resolve('README.md'), ...visit('mock').filter((name) => name.endsWith('.md'))]) {
  const source = readFileSync(file, 'utf8')
  for (const match of source.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].split('#')[0]
    if (!target || /^[a-z]+:/i.test(target)) continue
    if (!existsSync(resolve(dirname(file), target))) throw new Error(`${file}: missing link ${target}`)
  }
}
