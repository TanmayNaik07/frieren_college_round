import type { EvidenceProvider, RetrievedPage, SearchHit } from './types.ts'
import { safeFetchUrl } from '../ssrf-guard.ts'

export interface TavilySearchResultItem {
  title?: string
  url: string
  content?: string
  raw_content?: string
  published_date?: string | null
  score?: number
}

export interface TavilySearchResponse {
  query: string
  results: TavilySearchResultItem[]
}

export class TavilyProvider implements EvidenceProvider {
  public readonly name = 'tavily'
  private apiKey: string

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new Error('TavilyProvider requires an API key.')
    }
    this.apiKey = apiKey
  }

  public async search(
    query: string,
    opts: { maxResults: number; recencyDays?: number }
  ): Promise<SearchHit[]> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10000)

    try {
      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          api_key: this.apiKey,
          query,
          search_depth: 'basic',
          include_raw_content: true,
          max_results: opts.maxResults,
          ...(opts.recencyDays ? { days: opts.recencyDays } : {}),
        }),
        signal: controller.signal,
      })
      clearTimeout(timer)

      if (!response.ok) {
        const errorText = await response.text().catch(() => '')
        throw new Error(`Tavily search API error (${response.status}): ${errorText || response.statusText}`)
      }

      const data = (await response.json()) as TavilySearchResponse
      if (!data || !Array.isArray(data.results)) {
        return []
      }

      return data.results.map((item) => ({
        title: item.title?.trim() || new URL(item.url).hostname,
        url: item.url,
        snippet: item.content?.trim() || '',
        raw_content: item.raw_content?.trim() || item.content?.trim() || '',
        published_at: item.published_date ?? null,
      }))
    } catch (err) {
      clearTimeout(timer)
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Tavily search API request timed out.')
      }
      throw err
    }
  }

  public async fetchContent(hit: SearchHit): Promise<RetrievedPage | null> {
    // If Tavily already provided clean raw content, use it directly
    if (hit.raw_content && hit.raw_content.length > 50) {
      return {
        url: hit.url,
        title: hit.title,
        text: hit.raw_content,
        published_at: hit.published_at ?? null,
        status: 'ok',
      }
    }

    // Fallback: safe server fetch with SSRF guard
    try {
      const result = await safeFetchUrl(hit.url, { timeoutMs: 8000 })
      // Basic HTML tag stripping if text/html
      let text = result.text
      if (result.contentType.includes('html')) {
        text = text
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
      }

      return {
        url: hit.url,
        title: hit.title,
        text: text.trim(),
        published_at: hit.published_at ?? null,
        status: 'ok',
      }
    } catch {
      // If fetching fails but snippet exists, fallback to snippet
      if (hit.snippet) {
        return {
          url: hit.url,
          title: hit.title,
          text: hit.snippet,
          published_at: hit.published_at ?? null,
          status: 'partial',
        }
      }
      return {
        url: hit.url,
        title: hit.title,
        text: '',
        published_at: hit.published_at ?? null,
        status: 'failed',
      }
    }
  }
}
