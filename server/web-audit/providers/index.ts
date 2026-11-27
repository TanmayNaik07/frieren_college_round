import type { EvidenceProvider } from './types.ts'
import { MockEvidenceProvider } from './mock.ts'
import { TavilyProvider } from './tavily.ts'
import { LiveWebProvider } from './live-web.ts'

export * from './types.ts'
export * from './mock.ts'
export * from './tavily.ts'
export * from './live-web.ts'

export function getEvidenceProvider(options?: {
  provider?: EvidenceProvider
}): { provider: EvidenceProvider; isMock: boolean } {
  if (options?.provider) {
    return {
      provider: options.provider,
      isMock: options.provider.name === 'mock',
    }
  }

  const providerName = (process.env.EVIDENCE_PROVIDER || '').trim().toLowerCase()
  const apiKey = (process.env.EVIDENCE_API_KEY || process.env.TAVILY_API_KEY || '').trim()

  // 1. Explicit mock
  if (providerName === 'mock') {
    return {
      provider: new MockEvidenceProvider(),
      isMock: true,
    }
  }

  // 2. Tavily / Brave / Exa with API key
  if ((providerName === 'tavily' || providerName === 'brave' || providerName === 'exa') && apiKey) {
    return {
      provider: new TavilyProvider(apiKey),
      isMock: false,
    }
  }

  // 3. Live Web Provider explicitly requested
  if (providerName === 'web' || providerName === 'live' || providerName === 'duckduckgo') {
    return {
      provider: new LiveWebProvider(),
      isMock: false,
    }
  }

  // 4. Default when unspecified:
  // Use mock provider when running offline/tests or when no provider configured
  return {
    provider: new MockEvidenceProvider(),
    isMock: true,
  }
}
