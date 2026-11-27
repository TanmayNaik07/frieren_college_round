import type { Source } from '../../types/audit.ts'
import { normalizeWhitespace } from './quote-verify.ts'

/**
 * Extracts a normalized registrable domain (second-level domain + TLD).
 * Handles common multi-part suffixes like .co.uk, .com.au, .org.uk.
 */
export function getRegistrableDomain(urlOrHost: string): string {
  if (!urlOrHost) return 'unknown'
  let host = urlOrHost.trim().toLowerCase()

  try {
    if (host.startsWith('http://') || host.startsWith('https://')) {
      const u = new URL(host)
      host = u.hostname.toLowerCase()
    }
  } catch {
    // fallback to string manipulation
  }

  // Remove port if present
  host = host.split(':')[0]

  const parts = host.split('.')
  if (parts.length <= 2) {
    return host
  }

  const multiPartTLDs = new Set([
    'co.uk', 'org.uk', 'gov.uk', 'ac.uk',
    'com.au', 'net.au', 'org.au',
    'co.nz', 'org.nz',
    'co.jp', 'ne.jp',
    'com.br', 'gov.br',
  ])

  const lastTwo = parts.slice(-2).join('.')
  if (multiPartTLDs.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.')
  }

  return parts.slice(-2).join('.')
}

/**
 * Token Jaccard similarity between two texts.
 */
export function calculateTextSimilarity(a: string, b: string): number {
  const normA = normalizeWhitespace(a).toLowerCase()
  const normB = normalizeWhitespace(b).toLowerCase()

  if (!normA || !normB) return 0
  if (normA === normB) return 1

  const tokensA = new Set(normA.split(/\W+/).filter((t) => t.length > 2))
  const tokensB = new Set(normB.split(/\W+/).filter((t) => t.length > 2))

  if (tokensA.size === 0 || tokensB.size === 0) return 0

  let intersection = 0
  for (const token of tokensA) {
    if (tokensB.has(token)) {
      intersection++
    }
  }

  const union = tokensA.size + tokensB.size - intersection
  return union === 0 ? 0 : intersection / union
}

const SYNDICATION_MARKERS = [
  /\b(reuters|associated press|\bap\b|bloomberg|afp|agence france-presse|pr newswire|business wire)\b/i,
  /\bsyndicated from\b/i,
  /\boriginally published on\b/i,
  /\breported by\b/i,
]

export function hasSyndicationMatch(textA: string, textB: string): boolean {
  for (const regex of SYNDICATION_MARKERS) {
    if (regex.test(textA) && regex.test(textB)) {
      return true
    }
  }
  return false
}

export interface IndependenceGroupingResult {
  groupedSources: Source[]
  totalSources: number
  independentCount: number
}

/**
 * Groups sources by independence using:
 * 1. Registrable domain matching
 * 2. High text similarity (>= 0.70)
 * 3. Shared wire-service syndication markers
 */
export function groupSourcesByIndependence(sources: Source[]): IndependenceGroupingResult {
  const result: Source[] = []
  const groupMembers = new Map<string, Source[]>()

  for (const src of sources) {
    const domain = getRegistrableDomain(src.url || src.domain || src.title)
    let assignedGroup: string | null = null

    // Check existing groups for match
    for (const [groupId, members] of groupMembers.entries()) {
      // Rule 1: Same domain
      const existingDomain = getRegistrableDomain(members[0].url || members[0].domain || members[0].title)
      if (domain !== 'unknown' && domain === existingDomain) {
        assignedGroup = groupId
        break
      }

      // Rule 2 & 3: Near-duplicate text or syndication match
      for (const member of members) {
        if (src.text && member.text) {
          const sim = calculateTextSimilarity(src.text, member.text)
          if (sim >= 0.7 || (sim >= 0.4 && hasSyndicationMatch(src.text, member.text))) {
            assignedGroup = groupId
            break
          }
        }
      }

      if (assignedGroup) break
    }

    if (!assignedGroup) {
      assignedGroup = `group-${domain !== 'unknown' ? domain : src.id}`
      groupMembers.set(assignedGroup, [])
    }

    const updatedSource: Source = {
      ...src,
      domain: src.domain || (domain !== 'unknown' ? domain : undefined),
      independence_group: assignedGroup,
    }

    groupMembers.get(assignedGroup)!.push(updatedSource)
    result.push(updatedSource)
  }

  const independentCount = groupMembers.size

  return {
    groupedSources: result,
    totalSources: sources.length,
    independentCount,
  }
}
