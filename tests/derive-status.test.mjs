import assert from 'node:assert/strict'
import test from 'node:test'
import { deriveStatusAndVerdict } from '../server/web-audit/derive-status.ts'

test('derive-status: corroborated status when 2+ independent sources support', () => {
  const sources = [
    { id: 's1', title: 'Site A', text: 'Confirmed 12%', independence_group: 'group-a' },
    { id: 's2', title: 'Site B', text: 'Confirmed 12%', independence_group: 'group-b' },
  ]
  const evidence = [
    { sourceId: 's1', quote: 'Confirmed 12%', relation: 'supports', why: 'Direct confirmation' },
    { sourceId: 's2', quote: 'Confirmed 12%', relation: 'supports', why: 'Direct confirmation' },
  ]

  const result = deriveStatusAndVerdict({ evidence, sources })
  assert.equal(result.evidence_status, 'corroborated')
  assert.equal(result.verdict, 'supported')
  assert.equal(result.limitation, undefined)
})

test('derive-status: single_source status when only 1 independent source supports', () => {
  const sources = [
    { id: 's1', title: 'Site A', text: 'Confirmed 12%', independence_group: 'group-a' },
  ]
  const evidence = [
    { sourceId: 's1', quote: 'Confirmed 12%', relation: 'supports', why: 'Direct confirmation' },
  ]

  const result = deriveStatusAndVerdict({ evidence, sources })
  assert.equal(result.evidence_status, 'single_source')
  assert.equal(result.verdict, 'supported')
  assert.equal(result.limitation, 'Only one independent source found.')
})

test('derive-status: conflicting status when independent sources disagree', () => {
  const sources = [
    { id: 's1', title: 'Site A', text: 'Revenue rose 12%', independence_group: 'group-a' },
    { id: 's2', title: 'Site B', text: 'Revenue fell 5%', independence_group: 'group-b' },
  ]
  const evidence = [
    { sourceId: 's1', quote: 'Revenue rose 12%', relation: 'supports', why: 'Supports rise' },
    { sourceId: 's2', quote: 'Revenue fell 5%', relation: 'contradicts', why: 'Contradicts rise' },
  ]

  const result = deriveStatusAndVerdict({ evidence, sources })
  assert.equal(result.evidence_status, 'conflicting')
  assert.equal(result.verdict, 'ambiguous')
  assert.ok(result.limitation?.includes('disagree'))
  assert.equal(result.supportingEvidence.length, 1)
  assert.equal(result.contradictingEvidence.length, 1)
})

test('derive-status: no_evidence_found maps to insufficient_evidence, never contradicted', () => {
  const sources = [
    { id: 's1', title: 'Site A', text: 'Irrelevant text', independence_group: 'group-a' },
  ]
  const evidence = []

  const result = deriveStatusAndVerdict({ evidence, sources, searchPerformed: true })
  assert.equal(result.evidence_status, 'no_evidence_found')
  assert.equal(result.verdict, 'insufficient_evidence')
  assert.notEqual(result.verdict, 'contradicted')
})

test('derive-status: retrieval_failed maps to insufficient_evidence', () => {
  const result = deriveStatusAndVerdict({
    evidence: [],
    sources: [],
    retrievalFailed: true,
  })
  assert.equal(result.evidence_status, 'retrieval_failed')
  assert.equal(result.verdict, 'insufficient_evidence')
  assert.ok(result.limitation?.includes('errors prevented'))
})
