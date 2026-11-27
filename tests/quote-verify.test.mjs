import assert from 'node:assert/strict'
import test from 'node:test'
import { verifyQuote, normalizeWhitespace } from '../server/web-audit/quote-verify.ts'

test('quote-verify: exact substring match succeeds with indices', () => {
  const source = 'The corporate revenue grew by 12% year over year across all regions.'
  const quote = 'revenue grew by 12% year over year'

  const result = verifyQuote(quote, source)
  assert.equal(result.verified, true)
  assert.equal(result.matchedText, quote)
  assert.equal(source.slice(result.startIndex, result.endIndex), quote)
})

test('quote-verify: whitespace-normalized match succeeds across linebreaks and irregular spacing', () => {
  const source = 'The corporate revenue\n   grew by 12%\n\tyear over year across all regions.'
  const quote = 'revenue grew by 12% year over year'

  const result = verifyQuote(quote, source)
  assert.equal(result.verified, true)
  assert.ok(result.matchedText)
  assert.equal(normalizeWhitespace(result.matchedText), normalizeWhitespace(quote))
})

test('quote-verify: near-miss rejected when candidate is paraphrased or changed', () => {
  const source = 'The report showed revenue increased by 12% compared to last year.'
  // Near-miss: "grew" instead of "increased"
  const candidate = 'revenue grew by 12% compared to last year'

  const result = verifyQuote(candidate, source)
  assert.equal(result.verified, false)
})

test('quote-verify: near-miss rejected when numbers differ', () => {
  const source = 'The company operates 20 offices in North America.'
  const candidate = 'The company operates 50 offices in North America.'

  const result = verifyQuote(candidate, source)
  assert.equal(result.verified, false)
})

test('quote-verify: empty or blank quote rejected', () => {
  const source = 'Some text here.'
  assert.equal(verifyQuote('', source).verified, false)
  assert.equal(verifyQuote('   ', source).verified, false)
  assert.equal(verifyQuote('valid', '').verified, false)
})
