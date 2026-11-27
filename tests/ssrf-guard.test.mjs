import assert from 'node:assert/strict'
import test from 'node:test'
import { isBlockedHostOrIP, validateUrlForSSRF, SSRFError } from '../server/web-audit/ssrf-guard.ts'

test('ssrf-guard: blocks loopback and private IPv4 addresses', () => {
  assert.equal(isBlockedHostOrIP('127.0.0.1'), true)
  assert.equal(isBlockedHostOrIP('10.0.0.1'), true)
  assert.equal(isBlockedHostOrIP('192.168.1.100'), true)
  assert.equal(isBlockedHostOrIP('172.16.0.5'), true)
  assert.equal(isBlockedHostOrIP('172.31.255.255'), true)
})

test('ssrf-guard: blocks link-local and cloud metadata addresses', () => {
  assert.equal(isBlockedHostOrIP('169.254.169.254'), true)
  assert.equal(isBlockedHostOrIP('metadata.google.internal'), true)
})

test('ssrf-guard: blocks localhost and local hostnames', () => {
  assert.equal(isBlockedHostOrIP('localhost'), true)
  assert.equal(isBlockedHostOrIP('app.localhost'), true)
  assert.equal(isBlockedHostOrIP('service.local'), true)
  assert.equal(isBlockedHostOrIP('database.internal'), true)
})

test('ssrf-guard: blocks IPv6 loopback and private ranges', () => {
  assert.equal(isBlockedHostOrIP('::1'), true)
  assert.equal(isBlockedHostOrIP('fc00::1'), true)
  assert.equal(isBlockedHostOrIP('fe80::1'), true)
})

test('ssrf-guard: rejects non-http protocols with SSRFError', async () => {
  await assert.rejects(
    async () => validateUrlForSSRF('file:///etc/passwd'),
    SSRFError
  )
  await assert.rejects(
    async () => validateUrlForSSRF('gopher://127.0.0.1:70'),
    SSRFError
  )
  await assert.rejects(
    async () => validateUrlForSSRF('ftp://example.com/file'),
    SSRFError
  )
})

test('ssrf-guard: rejects private IP in URL', async () => {
  await assert.rejects(
    async () => validateUrlForSSRF('http://127.0.0.1:8080/admin'),
    SSRFError
  )
  await assert.rejects(
    async () => validateUrlForSSRF('http://169.254.169.254/latest/meta-data'),
    SSRFError
  )
})
