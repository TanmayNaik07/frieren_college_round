export interface GeneratedQueries {
  claimText: string
  queries: string[]
  counterQuery: string
}

/**
 * Strips filler words and punctuation to form a clean search query.
 */
function cleanQueryText(text: string): string {
  return text
    .replace(/[“”"''`]/g, '')
    .replace(/[.,;:!?(){}\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Generates 1-3 focused queries for a claim:
 * 1. Direct factual search query
 * 2. Targeted entity/statement search query
 * 3. Counter-evidence query specifically formulated to avoid confirmation bias
 */
export function generateQueriesForClaim(claimText: string): GeneratedQueries {
  const cleaned = cleanQueryText(claimText)

  // 1. Primary statement query
  const primaryQuery = cleaned

  // 2. Focused statement query (key terms, up to 8 words)
  const words = cleaned.split(' ')
  const keyWords = words.length > 8 ? words.slice(0, 8).join(' ') : cleaned

  // 3. Counter-evidence query biased toward uncovering contradictions or debunking
  const counterPhrases = ['contradiction', 'disputed', 'false', 'myth', 'did not', 'incorrect']
  const selectedCounter = counterPhrases[Math.abs(hashString(cleaned)) % counterPhrases.length]
  const counterQuery = `${keyWords} ${selectedCounter}`

  const queries = Array.from(new Set([primaryQuery, keyWords, counterQuery])).filter(Boolean)

  return {
    claimText,
    queries,
    counterQuery,
  }
}

function hashString(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i)
    hash |= 0
  }
  return hash
}
