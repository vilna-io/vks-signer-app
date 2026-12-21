import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const { fetch } = globalThis
const { RELEASE_VERSION: version, SOURCE_REVISION: revision, TARGET_ARCH: arch } = process.env
assert.match(version ?? '', /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
assert.match(revision ?? '', /^[a-f0-9]{40}$/)
assert.ok(['amd64', 'arm64'].includes(arch))
const directory = path.resolve(process.env.ARTIFACT_DIR ?? `.local/release/${arch}`)
const archive = path.join(directory, 'image.tar')
const release = version.slice(1).split('-')[0]
const image = `vks-signer-app:${version}-${arch}`
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
const digest = () => createHash('sha256').update(readFileSync(archive)).digest('hex')
mkdirSync(directory, { recursive: true })
if (process.argv[2] === 'build') {
  docker('buildx', 'build', '--platform', `linux/${arch}`, '--load', '--provenance=false', '--build-arg', `RELEASE_VERSION=${release}`,
    '--label', `org.opencontainers.image.version=${version}`, '--label', `org.opencontainers.image.revision=${revision}`, '-t', image, '.')
  docker('save', '-o', archive, image)
  writeFileSync(path.join(directory, 'image.sha256'), `${digest()}  image.tar\n`)
} else if (process.argv[2] === 'qualify') {
  assert.equal(readFileSync(path.join(directory, 'image.sha256'), 'utf8'), `${digest()}  image.tar\n`)
  docker('load', '-i', archive)
  const [metadata] = JSON.parse(docker('image', 'inspect', image))
  assert.equal(metadata.Architecture, arch)
  assert.equal(metadata.Config.User, '101:101')
  assert.equal(metadata.Config.Labels['org.opencontainers.image.version'], version)
  assert.equal(metadata.Config.Labels['org.opencontainers.image.revision'], revision)
  const assets = path.join(directory, 'html')
  rmSync(assets, { recursive: true, force: true })
  mkdirSync(assets, { recursive: true })
  const container = docker('create', '--platform', `linux/${arch}`, '-p', '127.0.0.1::8080', '-e', 'SIGNER_API_URL=https://signer.example.test/v1', image)
  try {
    docker('cp', `${container}:/usr/share/nginx/html/.`, assets)
    for (const file of ['index.html', '_headers', 'LICENSE', 'THIRD-PARTY-NOTICES.md', 'runtime-config.js']) assert.ok(readFileSync(path.join(assets, file)).length)
    assert.ok(readdirSync(path.join(assets, 'licenses')).length)
    docker('start', container)
    const binding = JSON.parse(docker('inspect', container))[0].NetworkSettings.Ports['8080/tcp'][0]
    const base = `http://127.0.0.1:${binding.HostPort}`
    let ready = false
    for (let attempt = 0; attempt < 60; attempt++) {
      try { ready = (await fetch(`${base}/healthz`)).ok } catch { /* Nginx is still starting. */ }
      if (ready) break
      await setTimeout(500)
    }
    assert.ok(ready, 'Nginx did not become healthy')
    async function checkTree(relative = '') {
      for (const entry of readdirSync(path.join(assets, relative), { withFileTypes: true })) {
        const file = path.posix.join(relative, entry.name)
        if (entry.isDirectory()) await checkTree(file)
        else if (file !== 'runtime-config.js') {
          const response = await fetch(`${base}/${file}`)
          assert.equal(response.status, 200, file)
          assert.deepEqual(Buffer.from(await response.arrayBuffer()), readFileSync(path.join(assets, file)), file)
        }
      }
    }
    await checkTree()
    for (const route of ['/nodes', '/nodes/demo/transactions', '/nodes/demo/settings']) {
      assert.equal(await (await fetch(`${base}${route}`)).text(), readFileSync(path.join(assets, 'index.html'), 'utf8'))
    }
    assert.equal((await fetch(`${base}/assets/missing.js`)).status, 404)
    const config = await fetch(`${base}/runtime-config.js`)
    assert.match(config.headers.get('cache-control'), /no-store/)
    assert.match(await config.text(), /https:\/\/signer\.example\.test\/v1/)
    assert.ok(process.env.PLAYWRIGHT_MODULE, 'Set PLAYWRIGHT_MODULE to an installed playwright module entry')
    const { chromium } = await import(pathToFileURL(path.resolve(process.env.PLAYWRIGHT_MODULE)).href)
    const browser = await chromium.launch({ headless: true })
    try {
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(`${base}/nodes`)
      await page.locator('#new-node-button').click()
      await page.locator('[role="dialog"] input').first().waitFor()
      assert.ok((await page.locator('#root').innerText()).trim().length)
      await page.screenshot({ path: path.join(directory, 'nodes.png'), fullPage: true })
      assert.deepEqual(errors, [])
    } finally { await browser.close() }
    console.log(`Qualified ${image}: ${metadata.Id}; host ${process.arch}, target ${arch}; ${base}`)
  } finally { docker('rm', '-f', container) }
} else {
  throw new Error('Usage: node scripts/release-image.mjs build|qualify')
}
