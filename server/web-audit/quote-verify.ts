/**
 * Normalizes all whitespace characters (newlines, tabs, multiple spaces) to a single space, trimmed.
 */
export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

export interface QuoteMatchResult {
  verified: boolean
  matchedText?: string
  startIndex?: number
  endIndex?: number
}

/**
 * Verifies if candidateQuote is an exact or whitespace-normalized substring of sourceText.
 * If candidateQuote is a near-miss (e.g. paraphrased, different words), returns verified: false.
 */
export function verifyQuote(candidateQuote: string, sourceText: string): QuoteMatchResult {
  if (!candidateQuote || !sourceText) {
    return { verified: false }
  }

  const trimmedCandidate = candidateQuote.trim()
  if (!trimmedCandidate) {
    return { verified: false }
  }

  // 1. Direct exact substring match
  const exactIndex = sourceText.indexOf(trimmedCandidate)
  if (exactIndex !== -1) {
    return {
      verified: true,
      matchedText: sourceText.slice(exactIndex, exactIndex + trimmedCandidate.length),
      startIndex: exactIndex,
      endIndex: exactIndex + trimmedCandidate.length,
    }
  }

  // 2. Whitespace-normalized substring match
  const normCandidate = normalizeWhitespace(trimmedCandidate)
  if (!normCandidate) {
    return { verified: false }
  }

  // If the normalized candidate does not exist anywhere in the normalized source text, reject immediately.
  const normSource = normalizeWhitespace(sourceText)
  if (!normSource.includes(normCandidate)) {
    return { verified: false }
  }

  // Tokenize normalized candidate to find boundary in original text
  // Build a regex matching candidate words with arbitrary whitespace in between
  const escapedTokens = normCandidate
    .split(' ')
    .filter(Boolean)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

  if (escapedTokens.length === 0) {
    return { verified: false }
  }

  const pattern = new RegExp(escapedTokens.join('\\s+'), 'm')
  const match = pattern.exec(sourceText)
  if (match) {
    return {
      verified: true,
      matchedText: match[0],
      startIndex: match.index,
      endIndex: match.index + match[0].length,
    }
  }

  return { verified: false }
}
