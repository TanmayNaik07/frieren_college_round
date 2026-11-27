import type { EvidenceProvider, RetrievedPage, SearchHit } from './types.ts'

export interface MockFixtureScenario {
  type: 'corroborated' | 'conflicting' | 'single_source' | 'no_evidence_found' | 'retrieval_failed'
  hits: SearchHit[]
  pages: Record<string, RetrievedPage>
}

export class MockEvidenceProvider implements EvidenceProvider {
  public readonly name = 'mock'

  public async search(
    query: string,
    opts: { maxResults: number; recencyDays?: number }
  ): Promise<SearchHit[]> {
    const q = query.toLowerCase()

    // 1. Partial/Total retrieval failure scenario
    if (q.includes('retrieval fail') || q.includes('timeout') || q.includes('connection error')) {
      return [
        {
          title: 'Sample Web: Network Gateway Report',
          url: 'https://example.com/network-error',
          snippet: 'Connection dropped while attempting to contact upstream source.',
          published_at: '2026-03-01T12:00:00Z',
        },
      ]
    }

    // 2. Contradiction scenario for wrong answers (e.g. Berlin capital of France, 500 million, etc.)
    if (
      q.includes('berlin') ||
      q.includes('wrong') ||
      q.includes('incorrect') ||
      q.includes('false') ||
      q.includes('500 million') ||
      q.includes('flat earth') ||
      q.includes('sun orbits')
    ) {
      return [
        {
          title: 'Sample Web: World Fact Reference',
          url: 'https://example.com/world-factbook',
          snippet: 'Official records confirm Paris is the capital and largest city of France. Berlin is the capital of Germany, not France.',
          published_at: '2026-01-15T10:00:00Z',
          raw_content: 'Official records confirm Paris is the capital and largest city of France. Berlin is the capital of Germany, not France. The stated claim is factually contradicted.',
        },
        {
          title: 'Sample Web: Global Demographic & Geography Monitor',
          url: 'https://example.org/geography-records',
          snippet: 'The capital of France is Paris. Verified records refute claims naming other cities or conflicting figures.',
          published_at: '2026-02-10T14:30:00Z',
          raw_content: 'The capital of France is Paris. Verified records refute claims naming other cities or conflicting figures.',
        },
      ].slice(0, opts.maxResults)
    }

    // 3. No evidence found scenario
    if (
      q.includes('no evidence') ||
      q.includes('unicorn') ||
      q.includes('unverified future') ||
      q.includes('open 50 new offices') ||
      q.includes('alien') ||
      q.includes('mars colony 2024')
    ) {
      return []
    }

    // 4. Conflicting scenario
    if (q.includes('fastest-growing') || q.includes('conflict') || q.includes('disputed') || q.includes('revenue')) {
      return [
        {
          title: 'Sample Web: Industry Growth Report',
          url: 'https://example.com/growth-report-2026',
          snippet: 'Company A posted verified annual revenue growth of 12% in the recent fiscal year.',
          published_at: '2026-01-15T10:00:00Z',
          raw_content: 'According to market analysis, the company recorded annual revenue growth of 12% in the recent fiscal year, outperforming median sector expectations.',
        },
        {
          title: 'Sample Web: Benchmark Competitor Index',
          url: 'https://example.org/regional-benchmarks',
          snippet: 'Competitor reports confirm the regional provider did not lead growth rates and was surpassed by peers.',
          published_at: '2026-02-10T14:30:00Z',
          raw_content: 'Official registry filings indicate that the regional provider did not lead growth rates, lagging behind three faster-growing peers in the district.',
        },
      ].slice(0, opts.maxResults)
    }

    // 5. Single source scenario
    if (q.includes('single') || q.includes('20 offices')) {
      return [
        {
          title: 'Sample Web: Commercial Real Estate Directory',
          url: 'https://example.net/directory/offices',
          snippet: 'Corporate registry affirms the business operates 20 regional offices across North America.',
          published_at: '2026-01-10T08:00:00Z',
          raw_content: 'The commercial registry records that the business operates 20 regional offices across North America as of the current quarter.',
        },
      ].slice(0, opts.maxResults)
    }

    // 6. Default: Corroborated scenario (2 independent example domains)
    return [
      {
        title: 'Sample Web: Global Fact Index',
        url: 'https://example.com/global-fact-index',
        snippet: `Public records corroborate: ${query.slice(0, 60)} confirmed by official registry.`,
        published_at: '2026-01-01T00:00:00Z',
        raw_content: `Official archival documentation confirms the reported factual event: ${query.slice(0, 80)}. Verified by oversight audit.`,
      },
      {
        title: 'Sample Web: World Reference Monitor',
        url: 'https://example.org/world-reference-monitor',
        snippet: `Independent analysis corroborates the reported detail: ${query.slice(0, 60)}.`,
        published_at: '2026-02-01T12:00:00Z',
        raw_content: `Cross-institutional oversight records indicate that the reported finding is corroborated across independent datasets: ${query.slice(0, 80)}.`,
      },
    ].slice(0, opts.maxResults)
  }

  public async fetchContent(hit: SearchHit): Promise<RetrievedPage | null> {
    if (hit.url.includes('network-error')) {
      return {
        url: hit.url,
        title: hit.title,
        text: '',
        published_at: hit.published_at,
        status: 'failed',
      }
    }

    if (hit.raw_content) {
      return {
        url: hit.url,
        title: hit.title,
        text: hit.raw_content,
        published_at: hit.published_at,
        status: 'ok',
      }
    }

    return {
      url: hit.url,
      title: hit.title,
      text: hit.snippet || '',
      published_at: hit.published_at,
      status: 'ok',
    }
  }
}
