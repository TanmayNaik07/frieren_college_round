import assert from 'node:assert/strict'
import test from 'node:test'
import { validateAudit, assertValidAudit } from '../lib/validate-audit.ts'

test('validate-audit: passes on valid corroborated web audit', () => {
  const audit = {
    audit_id: 'test-1',
    title: 'Test Audit',
    mode: 'live',
    evidence_mode: 'web',
    overall_assessment: 'Complete',
    original_answer: 'Revenue grew by 12%.',
    sources: [
      {
        id: 's1',
        title: 'Source 1',
        text: 'The financial review confirms revenue grew by 12% in Q3.',
        kind: 'web',
        url: 'https://example.com/s1',
        independence_group: 'group-1',
      },
      {
        id: 's2',
        title: 'Source 2',
        text: 'Quarterly filing shows revenue grew by 12% across branches.',
        kind: 'web',
        url: 'https://example.org/s2',
        independence_group: 'group-2',
      },
    ],
    claims: [
      {
        id: 'c1',
        text: 'Revenue grew by 12%.',
        verdict: 'supported',
        evidence_status: 'corroborated',
        categories: [],
        explanation: 'Directly supported by 2 independent sources.',
        answer_start: 0,
        answer_end: 20,
        evidence: [
          {
            sourceId: 's1',
            quote: 'revenue grew by 12%',
            relation: 'supports',
            why: 'Corroborating text',
          },
          {
            sourceId: 's2',
            quote: 'revenue grew by 12%',
            relation: 'supports',
            why: 'Corroborating text',
          },
        ],
      },
    ],
    summary: {
      total_claims: 1,
      supported: 1,
      contradicted: 0,
      unsupported: 0,
      ambiguous: 0,
    },
  }

  const result = validateAudit(audit)
  assert.equal(result.valid, true)
  assert.equal(result.errors.length, 0)
  assert.doesNotThrow(() => assertValidAudit(audit))
})

test('validate-audit: flags missing URL on web source', () => {
  const audit = {
    audit_id: 'test-2',
    title: 'Test Audit',
    mode: 'live',
    evidence_mode: 'web',
    overall_assessment: 'Review',
    original_answer: 'Claim text.',
    sources: [
      {
        id: 's1',
        title: 'Missing URL Source',
        text: 'Sample text.',
        kind: 'web',
      },
    ],
    claims: [],
    summary: { total_claims: 0, supported: 0, contradicted: 0, unsupported: 0, ambiguous: 0 },
  }

  const result = validateAudit(audit)
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('missing a valid URL')))
})

test('validate-audit: flags quote that is not a substring of source text', () => {
  const audit = {
    audit_id: 'test-3',
    title: 'Test Audit',
    mode: 'live',
    evidence_mode: 'provided_sources',
    overall_assessment: 'Review',
    original_answer: 'Claim text.',
    sources: [
      {
        id: 's1',
        title: 'Source 1',
        text: 'The actual text is about economics.',
      },
    ],
    claims: [
      {
        id: 'c1',
        text: 'Claim text.',
        verdict: 'supported',
        categories: [],
        explanation: 'Test',
        evidence: [
          {
            sourceId: 's1',
            quote: 'completely invented non-existent quote',
            relation: 'supports',
            why: 'Fake',
          },
        ],
      },
    ],
    summary: { total_claims: 1, supported: 1, contradicted: 0, unsupported: 0, ambiguous: 0 },
  }

  const result = validateAudit(audit)
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('not a substring of source')))
})

test('validate-audit: flags summary count mismatch', () => {
  const audit = {
    audit_id: 'test-4',
    title: 'Test Audit',
    mode: 'live',
    evidence_mode: 'provided_sources',
    overall_assessment: 'Review',
    original_answer: 'Claim text.',
    sources: [],
    claims: [
      {
        id: 'c1',
        text: 'Claim text.',
        verdict: 'supported',
        categories: [],
        explanation: 'Test',
        evidence: [],
      },
    ],
    summary: { total_claims: 1, supported: 0, contradicted: 0, unsupported: 1, ambiguous: 0 },
  }

  const result = validateAudit(audit)
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('Summary supported count')))
})
