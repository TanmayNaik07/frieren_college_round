import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getRegistrableDomain,
  calculateTextSimilarity,
  groupSourcesByIndependence,
} from '../server/web-audit/independence.ts'

test('independence: extracts registrable domains correctly', () => {
  assert.equal(getRegistrableDomain('https://subdomain.reuters.com/article/1'), 'reuters.com')
  assert.equal(getRegistrableDomain('https://news.bbc.co.uk/world'), 'bbc.co.uk')
  assert.equal(getRegistrableDomain('https://example.org/path/file.html'), 'example.org')
})

test('independence: calculates high similarity on syndicated text', () => {
  const text1 = 'The Federal Reserve announced an unexpected interest rate cut of 25 basis points this morning in Washington.'
  const text2 = 'The Federal Reserve announced an unexpected interest rate cut of 25 basis points this morning in Washington, officials confirmed.'
  const text3 = 'Sunny weather will continue across southern California with temperatures reaching record highs.'

  const simHigh = calculateTextSimilarity(text1, text2)
  const simLow = calculateTextSimilarity(text1, text3)

  assert.ok(simHigh >= 0.7, `Expected similarity >= 0.7, got ${simHigh}`)
  assert.ok(simLow < 0.2, `Expected similarity < 0.2, got ${simLow}`)
})

test('independence: groups sources sharing a domain or syndicated text ("3 sources, 2 independent")', () => {
  const sources = [
    {
      id: 'src-1',
      title: 'Reuters Finance',
      url: 'https://finance.reuters.com/article-1',
      text: 'Gross revenue surged 12% in the third fiscal quarter.',
    },
    {
      id: 'src-2',
      title: 'Reuters Global',
      url: 'https://global.reuters.com/markets',
      text: 'Gross revenue surged 12% in the third fiscal quarter, beating expectations.',
    },
    {
      id: 'src-3',
      title: 'Independent Analyst Review',
      url: 'https://example.org/independent-review',
      text: 'Our proprietary models also found a twelve percent revenue increase.',
    },
  ]

  const result = groupSourcesByIndependence(sources)
  assert.equal(result.totalSources, 3)
  assert.equal(result.independentCount, 2)

  // src-1 and src-2 must share the same independence_group
  assert.equal(result.groupedSources[0].independence_group, result.groupedSources[1].independence_group)
  assert.notEqual(result.groupedSources[0].independence_group, result.groupedSources[2].independence_group)
})
