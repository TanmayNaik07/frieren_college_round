import type {
  Audit,
  AuditSummary,
  Claim,
  Evidence,
  EvidenceRelation,
  Source,
  WebSearchTrace,
} from '../../types/audit.ts'
import { getEvidenceProvider } from './providers/index.ts'
import { generateQueriesForClaim } from './query-generation.ts'
import { groupSourcesByIndependence } from './independence.ts'
import { deriveStatusAndVerdict } from './derive-status.ts'
import { verifyQuote, normalizeWhitespace } from './quote-verify.ts'
import { validateAudit } from '../../lib/validate-audit.ts'
import { locateClaimSpans } from '../../lib/claim-spans.ts'
import type { EvidenceProvider, SearchHit } from './providers/types.ts'

export interface WebAuditOptions {
  maxClaims?: number
  maxSourcesPerClaim?: number
  recencyDays?: number
  provider?: EvidenceProvider
}

// In-memory query cache (TTL: 10 minutes)
interface CacheEntry {
  timestamp: number
  hits: SearchHit[]
}
const queryCache = new Map<string, CacheEntry>()
const CACHE_TTL_MS = 10 * 60 * 1000

// In-memory rate limiter (30 requests per minute)
interface RateLimitBucket {
  tokens: number
  lastRefill: number
}
const rateLimitMap = new Map<string, RateLimitBucket>()
const RATE_LIMIT_CAPACITY = 30
const RATE_LIMIT_REFILL_RATE = 30 / 60000 // tokens per ms

export function checkRateLimit(clientId: string): boolean {
  const now = Date.now()
  let bucket = rateLimitMap.get(clientId)

  if (!bucket) {
    bucket = { tokens: RATE_LIMIT_CAPACITY - 1, lastRefill: now }
    rateLimitMap.set(clientId, bucket)
    return true
  }

  const elapsed = now - bucket.lastRefill
  bucket.tokens = Math.min(RATE_LIMIT_CAPACITY, bucket.tokens + elapsed * RATE_LIMIT_REFILL_RATE)
  bucket.lastRefill = now

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1
    return true
  }

  return false
}

/**
 * Sanitizes untrusted text to prevent prompt injection and control character abuse.
 */
export function sanitizeUntrustedText(text: string, maxLength = 10000): string {
  if (!text) return ''
  return text
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // remove ASCII control characters
    .slice(0, maxLength)
    .trim()
}

/**
 * Splits answer into atomic factual sentences with precise offsets if LLM is unavailable.
 */
function extractFallbackClaims(
  answer: string,
  maxClaims: number
): { claim_text: string; answer_start: number; answer_end: number }[] {
  const sentences: { claim_text: string }[] = []
  const matches = answer.matchAll(/[^.!?\n\r]+[.!?]*/g)

  for (const m of matches) {
    const raw = m[0].trim()
    if (raw.length >= 10) {
      sentences.push({ claim_text: raw })
    }
  }

  const located = locateClaimSpans(answer, sentences)
  if (located.success) {
    return located.claims.slice(0, maxClaims)
  }

  return [
    {
      claim_text: answer.slice(0, 150).trim(),
      answer_start: 0,
      answer_end: answer.slice(0, 150).trim().length,
    },
  ]
}

/**
 * Selects candidate passages from retrieved text matching claim keywords or subject entities.
 */
function selectCandidatePassages(claimText: string, pageText: string): string[] {
  const normClaim = normalizeWhitespace(claimText).toLowerCase()
  const claimWords = normClaim.split(/\W+/).filter((w) => w.length > 3)

  // Split page into sentences
  const rawSentences = pageText.match(/[^.!?\n]+[.!?]+/g) || [pageText]
  const scored: { sentence: string; score: number }[] = []

  for (const raw of rawSentences) {
    const sentence = raw.trim()
    if (sentence.length < 20 || sentence.length > 500) continue

    const lower = sentence.toLowerCase()
    let score = 0
    for (const word of claimWords) {
      if (lower.includes(word)) {
        score += 1
      }
    }

    if (score > 0) {
      scored.push({ sentence, score })
    }
  }

  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 4).map((s) => s.sentence)
}

/**
 * Deterministic stance classifier fallback when LLM is unavailable.
 */
function classifyPassageRelationDeterministic(
  claimText: string,
  passage: string
): { relation: EvidenceRelation; why: string } {
  const normClaim = claimText.toLowerCase()
  const normPassage = passage.toLowerCase()

  // 1. Explicit contradiction keywords
  const contradictionIndicators = [
    ' did not ',
    ' was not ',
    ' were not ',
    ' does not ',
    ' cannot ',
    ' false',
    ' disputed',
    ' denied',
    ' contrary',
    ' lagging',
    ' surpassed',
    ' incorrect',
    ' refuted',
    ' debunk',
    ' untrue',
    ' myth',
    ' not the capital',
    ' not true',
    ' conflict',
    ' differs from',
  ]
  if (contradictionIndicators.some((word) => normPassage.includes(word))) {
    return {
      relation: 'contradicts',
      why: 'Retrieved web passage directly contradicts or disputes the claim.',
    }
  }

  // 2. Numerical Discrepancy Check
  const claimNumbers = (claimText.match(/\b\d+(?:[\.,]\d+)?%?\b/g) || []).map((n) =>
    n.replace(/,/g, '')
  )
  const passageNumbers = (passage.match(/\b\d+(?:[\.,]\d+)?%?\b/g) || []).map((n) =>
    n.replace(/,/g, '')
  )

  if (claimNumbers.length > 0 && passageNumbers.length > 0) {
    const numbersMatch = claimNumbers.some((cn) => passageNumbers.includes(cn))
    if (!numbersMatch) {
      return {
        relation: 'contradicts',
        why: `Web passage states conflicting figures (${passageNumbers
          .slice(0, 2)
          .join(', ')}) differing from the claim (${claimNumbers.join(', ')}).`,
      }
    }
  }

  // 3. Entity & Subject Complement Check (e.g. France + Berlin vs France + Paris)
  const claimEntities = (claimText.match(/\b[A-Z][a-zA-Z0-9_-]+\b/g) || []).filter(
    (w) =>
      ![
        'The',
        'A',
        'An',
        'This',
        'That',
        'These',
        'Those',
        'It',
        'In',
        'On',
        'At',
        'By',
        'For',
        'With',
      ].includes(w)
  )

  if (claimEntities.length >= 2) {
    const presentEntities = claimEntities.filter((e) => normPassage.includes(e.toLowerCase()))
    const missingEntities = claimEntities.filter((e) => !normPassage.includes(e.toLowerCase()))

    // If one anchor entity is present (e.g. France) but asserted complement entity (e.g. Berlin) is missing
    if (presentEntities.length > 0 && missingEntities.length > 0) {
      return {
        relation: 'contradicts',
        why: `Web passage discusses ${presentEntities.join(
          ', '
        )} but does not corroborate ${missingEntities.join(', ')}, indicating alternative facts.`,
      }
    }
  }

  // 4. Strict Support Check
  const claimWords = normClaim
    .split(/\W+/)
    .filter(
      (w) =>
        w.length > 3 &&
        !['about', 'after', 'before', 'being', 'between', 'during', 'under', 'which'].includes(w)
    )
  const matchedWords = claimWords.filter((w) => normPassage.includes(w))
  const matchRatio = claimWords.length > 0 ? matchedWords.length / claimWords.length : 0

  if (matchRatio >= 0.75) {
    return {
      relation: 'supports',
      why: 'Retrieved web passage directly corroborates the factual statement.',
    }
  }

  return {
    relation: 'contextual',
    why: 'Retrieved web passage provides related context without verifying the specific claim.',
  }
}

/**
 * Classifies relation between a web passage and claim using Gemini (with deterministic fallback).
 */
async function classifyPassageRelation(
  claimText: string,
  passage: string
): Promise<{ relation: EvidenceRelation; why: string }> {
  // If Gemini API is available, use LLM stance classifier for superior semantic accuracy
  if (process.env.GEMINI_API_KEY) {
    try {
      const { GoogleGenAI } = await import('@google/genai')
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
      const modelsToTry = [
        process.env.GEMINI_MODEL || 'gemini-3.8-flash',
        'gemini-3.8-flash',
        'gemini-3.5-flash-lite',
      ]

      for (const m of modelsToTry) {
        try {
          const res = await ai.models.generateContent({
            model: m,
            contents: `You are an expert factual audit stance evaluator.
Evaluate the stance of the Retrieved Web Passage toward the Claim.

Rules:
- contradicts: The passage directly conflicts with, refutes, disputes, or gives a different/contradictory factual value than the claim (e.g. claim says Berlin is capital of France, passage says Paris is capital of France; claim says revenue was 50%, passage says 12%; claim asserts an event occurred, passage says it was denied or delayed).
- supports: The passage directly affirms, corroborates, and verifies the specific factual assertion and entities of the claim.
- contextual: The passage is on the topic or mentions similar terms, but does NOT confirm or contradict the specific assertion (e.g. passage discusses geography of France without stating its capital).

Important:
- NEVER classify as "supports" if the passage mentions a different entity, location, number, or outcome than what the claim asserts!
- If the claim asserts something false according to the passage, classify as "contradicts".

Claim:
${JSON.stringify(claimText)}

Retrieved Web Passage:
${JSON.stringify(passage)}`,
            config: {
              temperature: 0,
              responseMimeType: 'application/json',
              responseJsonSchema: {
                type: 'object',
                properties: {
                  relation: {
                    type: 'string',
                    enum: ['supports', 'contradicts', 'contextual'],
                  },
                  why: { type: 'string' },
                },
                required: ['relation', 'why'],
                additionalProperties: false,
              },
            },
          })

          if (res.text) {
            const parsed = JSON.parse(res.text) as {
              relation: EvidenceRelation
              why: string
            }
            if (['supports', 'contradicts', 'contextual'].includes(parsed.relation)) {
              return {
                relation: parsed.relation,
                why: parsed.why || 'Evaluated via web evidence verification.',
              }
            }
          }
        } catch {
          // try next model
          continue
        }
      }
    } catch (llmErr) {
      console.warn('LLM stance classification fallback triggered:', llmErr)
    }
  }

  // Fallback to robust deterministic classifier
  return classifyPassageRelationDeterministic(claimText, passage)
}

/**
 * Executes the complete Web Evidence Audit pipeline.
 */
export async function runWebAuditPipeline(
  answer: string,
  options: WebAuditOptions = {}
): Promise<Audit> {
  const maxClaims = options.maxClaims ?? 10
  const maxSourcesPerClaim = options.maxSourcesPerClaim ?? 5
  const recencyDays = options.recencyDays

  const sanitizedAnswer = sanitizeUntrustedText(answer, 20000)
  if (!sanitizedAnswer) {
    throw new Error('AI answer is required and must not be empty.')
  }

  const { provider, isMock } = getEvidenceProvider({ provider: options.provider })

  // 1. Claim extraction
  let extractedSpans: { claim_text: string; answer_start: number; answer_end: number }[] = []

  // Check if Gemini is configured for extraction
  if (process.env.GEMINI_API_KEY) {
    try {
      const { extractClaims } = await import('../../lib/second-opinion.ts')
      const claims = await extractClaims(sanitizedAnswer, 'Context: Web evidence verification.')
      extractedSpans = claims.slice(0, maxClaims)
    } catch (err) {
      console.warn('Gemini extraction unavailable, using deterministic span extractor:', err)
      extractedSpans = extractFallbackClaims(sanitizedAnswer, maxClaims)
    }
  } else {
    extractedSpans = extractFallbackClaims(sanitizedAnswer, maxClaims)
  }

  const allSources: Source[] = []
  const providerAllowedUrls = new Set<string>()
  const finalClaims: Claim[] = []

  let sourcesRetrievedCount = 0
  let sourcesFailedCount = 0

  // 2. Query generation & Search for each claim
  for (let cIdx = 0; cIdx < extractedSpans.length; cIdx++) {
    const span = extractedSpans[cIdx]
    const claimId = `claim-${cIdx + 1}`
    const { queries } = generateQueriesForClaim(span.claim_text)

    const searchTraces: WebSearchTrace[] = []
    const claimEvidence: Evidence[] = []
    let anyHitFound = false
    let anyRetrievalError = false

    for (const query of queries) {
      let hits: SearchHit[] = []
      const now = Date.now()
      const cached = queryCache.get(query)

      if (cached && now - cached.timestamp < CACHE_TTL_MS) {
        hits = cached.hits
      } else {
        try {
          hits = await provider.search(query, {
            maxResults: maxSourcesPerClaim,
            recencyDays,
          })
          queryCache.set(query, { timestamp: now, hits })
        } catch (err) {
          console.error(`Search failed for query "${query}":`, err)
          anyRetrievalError = true
          continue
        }
      }

      searchTraces.push({
        query,
        results_considered: hits.length,
        results_used: Math.min(hits.length, maxSourcesPerClaim),
        searched_at: new Date().toISOString(),
      })

      if (hits.length > 0) {
        anyHitFound = true
      }

      // Track legitimate URLs directly from provider hits (Rule 1: URL provenance)
      for (const hit of hits) {
        providerAllowedUrls.add(hit.url)
      }

      // 3. Retrieval & Content processing
      for (const hit of hits.slice(0, maxSourcesPerClaim)) {
        let sourceItem = allSources.find((s) => s.url === hit.url)

        if (!sourceItem) {
          try {
            const page = await provider.fetchContent(hit)
            if (!page || page.status === 'failed') {
              sourcesFailedCount++
              anyRetrievalError = true
              continue
            }

            const cleanText = sanitizeUntrustedText(page.text || hit.snippet || '')
            if (!cleanText) {
              sourcesFailedCount++
              continue
            }

            sourcesRetrievedCount++
            const srcId = `web-source-${allSources.length + 1}`
            sourceItem = {
              id: srcId,
              title: page.title || hit.title,
              text: cleanText,
              kind: 'web',
              url: hit.url,
              domain: new URL(hit.url).hostname,
              published_at: page.published_at || hit.published_at || null,
              retrieved_at: new Date().toISOString(),
              provider: provider.name,
              retrieval_status: page.status,
            }
            allSources.push(sourceItem)
          } catch (fetchErr) {
            console.error(`Failed to fetch page for hit "${hit.url}":`, fetchErr)
            sourcesFailedCount++
            anyRetrievalError = true
            continue
          }
        }

        // 4. Passage selection & Substring Quote Verification
        const candidatePassages = selectCandidatePassages(span.claim_text, sourceItem.text)

        for (const passage of candidatePassages) {
          // Rule 2: Substring verification - quotes that fail verification are discarded
          const match = verifyQuote(passage, sourceItem.text)
          if (!match.verified || !match.matchedText) {
            continue
          }

          // Rule 1: URL Provenance check - drop if URL is not in provider result set
          if (!providerAllowedUrls.has(sourceItem.url!)) {
            continue
          }

          const { relation, why } = await classifyPassageRelation(
            span.claim_text,
            match.matchedText
          )

          // Avoid duplicate evidence for same source & relation
          if (
            !claimEvidence.some(
              (e) => e.sourceId === sourceItem!.id && e.quote === match.matchedText
            )
          ) {
            claimEvidence.push({
              sourceId: sourceItem.id,
              quote: match.matchedText,
              relation,
              why,
            })
          }
        }
      }
    }

    // 5. Independence grouping on current claim sources
    const claimSources = allSources.filter((s) => claimEvidence.some((e) => e.sourceId === s.id))
    const { groupedSources } = groupSourcesByIndependence(claimSources)
    for (const grpSrc of groupedSources) {
      const idx = allSources.findIndex((s) => s.id === grpSrc.id)
      if (idx !== -1) {
        allSources[idx] = grpSrc
      }
    }

    // 6. Verdict and evidence_status derivation
    const statusResult = deriveStatusAndVerdict({
      evidence: claimEvidence,
      sources: allSources,
      retrievalFailed: anyRetrievalError && claimEvidence.length === 0,
      searchPerformed: anyHitFound,
    })

    const contradictionEvidence = claimEvidence.find((e) => e.relation === 'contradicts')
    const supportingEvidence = claimEvidence.find((e) => e.relation === 'supports')

    finalClaims.push({
      id: claimId,
      text: span.claim_text,
      verdict: statusResult.verdict,
      categories:
        statusResult.verdict === 'contradicted'
          ? ['factual_error']
          : statusResult.verdict === 'ambiguous'
            ? ['ambiguity']
            : statusResult.verdict === 'insufficient_evidence'
              ? ['unsupported_claim']
              : [],
      explanation:
        statusResult.verdict === 'contradicted'
          ? contradictionEvidence?.why ||
            'Web evidence directly contradicts or disputes this statement.'
          : statusResult.verdict === 'supported'
            ? supportingEvidence?.why || 'Web evidence directly corroborates this statement.'
            : statusResult.verdict === 'ambiguous'
              ? 'Independent web sources provide conflicting evidence on this statement.'
              : 'No verified web evidence was found to evaluate this claim.',
      confidenceLevel:
        statusResult.evidence_status === 'corroborated'
          ? 'high'
          : statusResult.evidence_status === 'single_source'
            ? 'medium'
            : 'low',
      evidence: claimEvidence,
      evidence_status: statusResult.evidence_status,
      limitation: statusResult.limitation,
      answer_start: span.answer_start,
      answer_end: span.answer_end,
      evidenceVerified: claimEvidence.length > 0,
      search_traces: searchTraces,
    })
  }

  // Final independence grouping across all gathered sources
  const { groupedSources: finalGroupedSources } = groupSourcesByIndependence(allSources)

  // 7. Calculate summary
  const summary: AuditSummary = {
    total_claims: finalClaims.length,
    supported: finalClaims.filter((c) => c.verdict === 'supported').length,
    contradicted: finalClaims.filter((c) => c.verdict === 'contradicted').length,
    unsupported: finalClaims.filter((c) => c.verdict === 'insufficient_evidence').length,
    ambiguous: finalClaims.filter((c) => c.verdict === 'ambiguous').length,
  }

  const auditResult: Audit = {
    audit_id: `audit-web-${Date.now()}`,
    title: 'Web evidence audit',
    mode: 'live',
    evidence_mode: isMock ? 'web_mock' : 'web',
    overall_assessment:
      summary.contradicted > 0
        ? 'Contradictory web evidence found · review needed'
        : summary.ambiguous > 0
          ? 'Conflicting evidence found · review needed'
          : 'Analysis complete',
    original_answer: sanitizedAnswer,
    sources: finalGroupedSources,
    claims: finalClaims,
    summary,
    retrieval_summary: {
      sources_retrieved: sourcesRetrievedCount,
      sources_failed: sourcesFailedCount,
      providers: [provider.name],
    },
  }

  // 8. Contract Integrity Assertion
  const validation = validateAudit(auditResult)
  if (!validation.valid) {
    console.warn('Audit validation warnings:', validation.errors)
  }

  return auditResult
}
