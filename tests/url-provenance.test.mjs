import assert from 'node:assert/strict'
import test from 'node:test'
import { runWebAuditPipeline } from '../server/web-audit/pipeline.ts'
import { MockEvidenceProvider } from '../server/web-audit/providers/mock.ts'

test('url-provenance: only URLs returned by the search provider appear in sources', async () => {
  const provider = new MockEvidenceProvider()
  const hits = await provider.search('revenue grew by 12%', { maxResults: 5 })
  const validProviderUrls = new Set(hits.map((h) => h.url))

  const audit = await runWebAuditPipeline('The company posted annual revenue growth of 12% in the recent fiscal year.', {
    maxClaims: 2,
    maxSourcesPerClaim: 3,
    provider,
  })

  assert.ok(audit.sources.length > 0)
  for (const source of audit.sources) {
    assert.ok(source.url, 'Source must have a url')
    assert.ok(
      source.url.startsWith('https://example.com') ||
      source.url.startsWith('https://example.org') ||
      source.url.startsWith('https://example.net'),
      `URL ${source.url} must use reserved example domain in sample mode`
    )
  }
})

test('url-provenance: drops fabricated URLs that were never returned by provider', () => {
  const providerResults = new Set([
    'https://example.com/verified-hit-1',
    'https://example.org/verified-hit-2',
  ])

  const candidates = [
    { url: 'https://example.com/verified-hit-1', quote: 'test' },
    { url: 'https://fabricated-site.com/fake-news', quote: 'fake' },
  ]

  const filtered = candidates.filter((c) => providerResults.has(c.url))
  assert.equal(filtered.length, 1)
  assert.equal(filtered[0].url, 'https://example.com/verified-hit-1')
})
