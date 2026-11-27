import type { Evidence, EvidenceStatus, Source, Verdict } from '../../types/audit.ts'

export interface DeriveStatusInput {
  evidence: Evidence[]
  sources: Source[]
  retrievalFailed?: boolean
  searchPerformed?: boolean
}

export interface DerivedStatusResult {
  verdict: Verdict
  evidence_status: EvidenceStatus
  limitation?: string
  supportingEvidence: Evidence[]
  contradictingEvidence: Evidence[]
  contextualEvidence: Evidence[]
}

/**
 * Deterministically derives the claim verdict and evidence_status according to Second Opinion rules:
 * - supporting AND contradicting from independent groups -> ambiguous, evidence_status: "conflicting"
 * - retrieval errors -> insufficient_evidence, evidence_status: "retrieval_failed"
 * - no relevant passages -> insufficient_evidence, evidence_status: "no_evidence_found"
 * - 2+ independent supporting groups (no contradiction) -> supported, evidence_status: "corroborated"
 * - 1 independent supporting group (no contradiction) -> supported, evidence_status: "single_source" + limitation
 * - contradicting from 2+ independent groups (no support) -> contradicted, evidence_status: "corroborated"
 * - contradicting from 1 independent group (no support) -> contradicted, evidence_status: "single_source" + limitation
 */
export function deriveStatusAndVerdict(input: DeriveStatusInput): DerivedStatusResult {
  const { evidence, sources, retrievalFailed, searchPerformed } = input

  const sourceMap = new Map(sources.map((s) => [s.id, s]))

  const supportingEvidence = evidence.filter((e) => e.relation === 'supports')
  const contradictingEvidence = evidence.filter((e) => e.relation === 'contradicts')
  const contextualEvidence = evidence.filter((e) => e.relation === 'contextual')

  const supportingGroups = new Set<string>()
  for (const e of supportingEvidence) {
    const s = sourceMap.get(e.sourceId)
    const grp = s?.independence_group || s?.domain || s?.id || 'unknown'
    supportingGroups.add(grp)
  }

  const contradictingGroups = new Set<string>()
  for (const e of contradictingEvidence) {
    const s = sourceMap.get(e.sourceId)
    const grp = s?.independence_group || s?.domain || s?.id || 'unknown'
    contradictingGroups.add(grp)
  }

  // 1. If retrieval failed and no decisive evidence was obtained
  if (retrievalFailed && supportingEvidence.length === 0 && contradictingEvidence.length === 0) {
    return {
      verdict: 'insufficient_evidence',
      evidence_status: 'retrieval_failed',
      limitation: 'Search or content retrieval errors prevented evaluating this claim.',
      supportingEvidence,
      contradictingEvidence,
      contextualEvidence,
    }
  }

  // 2. Conflicting evidence: independent sources disagree (both sides exist from different independence groups)
  if (supportingGroups.size > 0 && contradictingGroups.size > 0) {
    const allGroups = new Set([...supportingGroups, ...contradictingGroups])
    const isIndependentConflict = allGroups.size >= 2

    if (isIndependentConflict) {
      return {
        verdict: 'ambiguous',
        evidence_status: 'conflicting',
        limitation: 'Independent web sources disagree on this statement.',
        supportingEvidence,
        contradictingEvidence,
        contextualEvidence,
      }
    }
  }

  // 3. Contradicted only
  if (contradictingGroups.size > 0 && supportingGroups.size === 0) {
    if (contradictingGroups.size >= 2) {
      return {
        verdict: 'contradicted',
        evidence_status: 'corroborated',
        supportingEvidence,
        contradictingEvidence,
        contextualEvidence,
      }
    }
    return {
      verdict: 'contradicted',
      evidence_status: 'single_source',
      limitation: 'Only one independent source found.',
      supportingEvidence,
      contradictingEvidence,
      contextualEvidence,
    }
  }

  // 4. Supported only
  if (supportingGroups.size > 0 && contradictingGroups.size === 0) {
    if (supportingGroups.size >= 2) {
      return {
        verdict: 'supported',
        evidence_status: 'corroborated',
        supportingEvidence,
        contradictingEvidence,
        contextualEvidence,
      }
    }
    return {
      verdict: 'supported',
      evidence_status: 'single_source',
      limitation: 'Only one independent source found.',
      supportingEvidence,
      contradictingEvidence,
      contextualEvidence,
    }
  }

  // 5. No decisive evidence found
  return {
    verdict: 'insufficient_evidence',
    evidence_status: 'no_evidence_found',
    limitation: searchPerformed
      ? 'No relevant supporting or contradicting passages were retrieved from the web.'
      : 'No evidence found.',
    supportingEvidence,
    contradictingEvidence,
    contextualEvidence,
  }
}
