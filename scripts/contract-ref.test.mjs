import test from 'node:test'
import assert from 'node:assert/strict'
import { contractRefFromPackageJson } from './contract-ref.mjs'

test('contract input accepts only an immutable full commit', () => {
  const sha = '1234567890abcdef1234567890abcdef12345678'
  assert.equal(contractRefFromPackageJson(JSON.stringify({ contractRef: sha })), sha)
  for (const contractRef of [undefined, '', 'main', 'signer/v0.14.0', '1234567', `${sha}:private`, 42]) {
    assert.throws(() => contractRefFromPackageJson(JSON.stringify({ contractRef })), /full.*commit SHA/)
  }
  assert.throws(() => contractRefFromPackageJson('{'))
})
