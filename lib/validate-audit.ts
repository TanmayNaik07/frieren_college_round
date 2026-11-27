import type { Audit, Claim } from '../types/audit.ts'

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

export function normalizeWhitespace(str: string): string {
  return str.replace(/\s+/g, ' ').trim()
}

export function validateAudit(audit: Audit): ValidationResult {
  const errors: string[] = []

  if (!audit) {
    return { valid: false, errors: ['Audit is null or undefined'] }
  }

  const { original_answer, sources, claims, summary, evidence_mode } = audit
  const sourceMap = new Map(sources.map((s) => [s.id, s]))

  // 1. Every web source has a URL
  for (const source of sources) {
    if (source.kind === 'web' || evidence_mode === 'web' || evidence_mode === 'web_mock') {
      if (!source.url || typeof source.url !== 'string' || source.url.trim().length === 0) {
        errors.push(`Web source "${source.id}" (${source.title}) is missing a valid URL.`)
      }
    }
  }

  // 2. Offsets match the answer & every source_id resolves & quotes are substrings
  for (let i = 0; i < claims.length; i++) {
    const claim = claims[i]
    const claimLabel = `Claim ${i + 1} ("${claim.text.slice(0, 30)}...")`

    // Check offsets if provided
    if (claim.answer_start !== undefined && claim.answer_end !== undefined) {
      if (
        claim.answer_start < 0 ||
        claim.answer_end > original_answer.length ||
        claim.answer_start > claim.answer_end
      ) {
        errors.push(`${claimLabel} has out-of-bounds offsets: [${claim.answer_start}, ${claim.answer_end}].`)
      } else {
        const slice = original_answer.slice(claim.answer_start, claim.answer_end)
        if (slice !== claim.text) {
          errors.push(
            `${claimLabel} offset text mismatch: expected "${claim.text}", found "${slice}".`
          )
        }
      }
    }

    // Check evidence quotes and sourceIds
    for (let eIdx = 0; eIdx < claim.evidence.length; eIdx++) {
      const ev = claim.evidence[eIdx]
      const source = sourceMap.get(ev.sourceId)
      if (!source) {
        errors.push(`${claimLabel} evidence item ${eIdx + 1} references non-existent sourceId "${ev.sourceId}".`)
        continue
      }

      if (ev.quote) {
        const normQuote = normalizeWhitespace(ev.quote)
        const normSource = normalizeWhitespace(source.text)
        if (!normSource.includes(normQuote)) {
          errors.push(
            `${claimLabel} quote "${ev.quote.slice(0, 40)}..." is not a substring of source "${source.id}" text.`
          )
        }
      }
    }

    // 3. Evidence status consistency check
    if (claim.evidence_status) {
      checkEvidenceStatusConsistency(claim, sourceMap, claimLabel, errors)
    }
  }

  // 4. Summary counts match claims
  if (summary) {
    if (summary.total_claims !== claims.length) {
      errors.push(
        `Summary total_claims (${summary.total_claims}) does not match claims count (${claims.length}).`
      )
    }

    const supportedCount = claims.filter((c) => c.verdict === 'supported').length
    const contradictedCount = claims.filter((c) => c.verdict === 'contradicted').length
    const unsupportedCount = claims.filter((c) => c.verdict === 'insufficient_evidence').length
    const ambiguousCount = claims.filter((c) => c.verdict === 'ambiguous').length

    if (summary.supported !== supportedCount) {
      errors.push(`Summary supported count (${summary.supported}) does not match claims (${supportedCount}).`)
    }
    if (summary.contradicted !== contradictedCount) {
      errors.push(
        `Summary contradicted count (${summary.contradicted}) does not match claims (${contradictedCount}).`
      )
    }
    if (summary.unsupported !== unsupportedCount) {
      errors.push(
        `Summary unsupported count (${summary.unsupported}) does not match claims (${unsupportedCount}).`
      )
    }
    if (summary.ambiguous !== ambiguousCount) {
      errors.push(`Summary ambiguous count (${summary.ambiguous}) does not match claims (${ambiguousCount}).`)
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

function checkEvidenceStatusConsistency(
  claim: Claim,
  sourceMap: Map<string, Audit['sources'][number]>,
  label: string,
  errors: string[]
) {
  const supportingGroups = new Set<string>()
  const contradictingGroups = new Set<string>()

  for (const ev of claim.evidence) {
    const src = sourceMap.get(ev.sourceId)
    const group = src?.independence_group || src?.domain || src?.id || 'unknown'
    if (ev.relation === 'supports') {
      supportingGroups.add(group)
    } else if (ev.relation === 'contradicts') {
      contradictingGroups.add(group)
    }
  }

  switch (claim.evidence_status) {
    case 'conflicting': {
      if (supportingGroups.size === 0 || contradictingGroups.size === 0) {
        errors.push(`${label} has evidence_status "conflicting" but requires both supporting and contradicting evidence.`)
      } else {
        // Must come from different independence groups or independent sources
        const allGroups = new Set([...supportingGroups, ...contradictingGroups])
        if (allGroups.size < 2 && supportingGroups.size === 1 && contradictingGroups.size === 1 && [...supportingGroups][0] === [...contradictingGroups][0]) {
          errors.push(`${label} has evidence_status "conflicting" but supporting and contradicting evidence share the same group without independent disagreement.`)
        }
      }
      if (claim.verdict !== 'ambiguous') {
        errors.push(`${label} has evidence_status "conflicting" so verdict must be "ambiguous", received "${claim.verdict}".`)
      }
      break
    }
    case 'corroborated': {
      if (claim.verdict === 'supported') {
        if (supportingGroups.size < 2) {
          errors.push(
            `${label} has evidence_status "corroborated" but found only ${supportingGroups.size} independent supporting group(s). Minimum is 2.`
          )
        }
      } else if (claim.verdict === 'contradicted') {
        if (contradictingGroups.size < 2) {
          errors.push(
            `${label} has evidence_status "corroborated" but found only ${contradictingGroups.size} independent contradicting group(s). Minimum is 2.`
          )
        }
      } else {
        errors.push(
          `${label} has evidence_status "corroborated" so verdict must be "supported" or "contradicted", received "${claim.verdict}".`
        )
      }
      break
    }
    case 'single_source': {
      if (claim.verdict === 'supported') {
        if (supportingGroups.size !== 1) {
          errors.push(
            `${label} has evidence_status "single_source" but found ${supportingGroups.size} independent supporting groups.`
          )
        }
      } else if (claim.verdict === 'contradicted') {
        if (contradictingGroups.size !== 1) {
          errors.push(
            `${label} has evidence_status "single_source" but found ${contradictingGroups.size} independent contradicting groups.`
          )
        }
      } else {
        errors.push(
          `${label} has evidence_status "single_source" so verdict must be "supported" or "contradicted", received "${claim.verdict}".`
        )
      }
      break
    }
    case 'no_evidence_found': {
      if (claim.evidence.some((e) => e.relation === 'supports' || e.relation === 'contradicts')) {
        errors.push(`${label} has evidence_status "no_evidence_found" but contains decisive evidence.`)
      }
      if (claim.verdict !== 'insufficient_evidence') {
        errors.push(
          `${label} has evidence_status "no_evidence_found" so verdict must be "insufficient_evidence", received "${claim.verdict}".`
        )
      }
      break
    }
    case 'retrieval_failed': {
      if (claim.verdict !== 'insufficient_evidence') {
        errors.push(
          `${label} has evidence_status "retrieval_failed" so verdict must be "insufficient_evidence", received "${claim.verdict}".`
        )
      }
      break
    }
  }
}

export function assertValidAudit(audit: Audit): void {
  const result = validateAudit(audit)
  if (!result.valid) {
    throw new Error(`Audit integrity validation failed:\n- ${result.errors.join('\n- ')}`)
  }
}
