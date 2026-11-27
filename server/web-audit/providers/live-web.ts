import type { EvidenceProvider, RetrievedPage, SearchHit } from './types.ts'
import { isSafeWebUrl } from '../ssrf-guard.ts'

const WEB_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 SecondOpinion/1.0'

const WIKI_HEADERS = {
  'User-Agent':
    'SecondOpinionAuditor/1.0 (https://secondopinion.local; audit@secondopinion.local) NodeFetch/3.0',
  Accept: 'application/json',
}

export class LiveWebProvider implements EvidenceProvider {
  public readonly name = 'web'

  public async search(
    query: string,
    opts: { maxResults: number; recencyDays?: number }
  ): Promise<SearchHit[]> {
    const hits: SearchHit[] = []
    const seenUrls = new Set<string>()
    const maxResults = opts.maxResults || 5

    // 1. Wikipedia Search (High-reliability encyclopedia for facts, geography, entities, history)
    const searchTerms = [query]
    // If query is a full sentence, also add a focused entity search term
    const simplified = query
      .replace(/\b(is|was|are|were|has|have|had|will|the|a|an|of|in|to|for|with)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (simplified.length > 3 && simplified !== query) {
      searchTerms.push(simplified)
    }

    for (const term of searchTerms) {
      if (hits.length >= maxResults) break
      try {
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          term
        )}&format=json&origin=*`
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 6000)

        const resp = await fetch(wikiUrl, {
          signal: controller.signal,
          headers: WIKI_HEADERS,
        })
        clearTimeout(timeout)

        if (resp.ok) {
          const data = (await resp.json()) as {
            query?: {
              search?: Array<{
                title: string
                snippet: string
                timestamp?: string
              }>
            }
          }
          const items = data?.query?.search || []

          for (const item of items) {
            if (hits.length >= maxResults) break
            const pageTitle = item.title
            const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(
              pageTitle.replace(/ /g, '_')
            )}`

            if (!seenUrls.has(pageUrl)) {
              seenUrls.add(pageUrl)
              const snippet = item.snippet
                .replace(/<[^>]+>/g, '')
                .replace(/&quot;/g, '"')
                .replace(/&#x27;/g, "'")
                .replace(/&amp;/g, '&')
                .trim()

              hits.push({
                title: `${pageTitle} — Wikipedia`,
                url: pageUrl,
                snippet,
                domain: 'en.wikipedia.org',
                published_at: item.timestamp || null,
              })
            }
          }
        }
      } catch (err) {
        console.warn('Wikipedia search error:', err)
      }
    }

    // 2. DuckDuckGo Web Search
    try {
      const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 6000)

      const resp = await fetch(ddgUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': WEB_USER_AGENT,
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      })
      clearTimeout(timeout)

      if (resp.ok) {
        const html = await resp.text()
        const regex =
          /<a class="result__url" href="([^"]+)">[\s\S]*?<\/a>[\s\S]*?<h2 class="result__title">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a class="result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g
        let match: RegExpExecArray | null

        while ((match = regex.exec(html)) !== null && hits.length < maxResults) {
          let rawUrl = match[1]
          if (rawUrl.includes('uddg=')) {
            try {
              const u = new URL(
                'https:' + (rawUrl.startsWith('//') ? rawUrl : '//' + rawUrl)
              )
              rawUrl = decodeURIComponent(u.searchParams.get('uddg') || rawUrl)
            } catch {
              // ignore URL parsing error
            }
          }

          const title = match[2]
            .replace(/<[^>]+>/g, '')
            .replace(/&quot;/g, '"')
            .replace(/&#x27;/g, "'")
            .replace(/&amp;/g, '&')
            .trim()
          const snippet = match[3]
            .replace(/<[^>]+>/g, '')
            .replace(/&quot;/g, '"')
            .replace(/&#x27;/g, "'")
            .replace(/&amp;/g, '&')
            .trim()

          if (rawUrl.startsWith('http') && !seenUrls.has(rawUrl)) {
            const domain = new URL(rawUrl).hostname
            if (!domain.includes('duckduckgo.com') && !domain.includes('adservice')) {
              seenUrls.add(rawUrl)
              hits.push({
                title: title || domain,
                url: rawUrl,
                snippet,
                domain,
              })
            }
          }
        }
      }
    } catch (err) {
      console.warn('DuckDuckGo search error:', err)
    }

    return hits.slice(0, maxResults)
  }

  public async fetchContent(hit: SearchHit): Promise<RetrievedPage | null> {
    // SSRF protection check
    const isSafe = await isSafeWebUrl(hit.url)
    if (!isSafe) {
      return {
        url: hit.url,
        title: hit.title,
        text: hit.snippet || '',
        published_at: hit.published_at,
        status: 'blocked',
      }
    }

    // Case 1: Wikipedia article — fetch full clean text directly from Wikipedia API
    if (hit.url.includes('wikipedia.org/wiki/')) {
      try {
        const titleMatch = hit.url.match(/\/wiki\/([^#?]+)/)
        if (titleMatch) {
          const rawTitle = decodeURIComponent(titleMatch[1]).replace(/_/g, ' ')
          const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=true&titles=${encodeURIComponent(
            rawTitle
          )}&format=json&origin=*`

          const controller = new AbortController()
          const timeout = setTimeout(() => controller.abort(), 8000)
          const resp = await fetch(apiUrl, {
            signal: controller.signal,
            headers: WIKI_HEADERS,
          })
          clearTimeout(timeout)

          if (resp.ok) {
            const data = (await resp.json()) as {
              query?: {
                pages?: Record<string, { title?: string; extract?: string }>
              }
            }
            const pages = data?.query?.pages || {}
            const first = Object.values(pages)[0]
            if (first && first.extract) {
              return {
                url: hit.url,
                title: hit.title,
                text: first.extract.slice(0, 15000),
                published_at: hit.published_at,
                status: 'ok',
              }
            }
          }
        }
      } catch (err) {
        console.warn('Failed to fetch Wikipedia full extract, falling back to snippet:', err)
      }
    }

    // Case 2: General web page — fetch HTML with SSRF guard and strip tags
    try {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 8000)

      const resp = await fetch(hit.url, {
        signal: controller.signal,
        headers: {
          'User-Agent': WEB_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        },
      })
      clearTimeout(timeout)

      if (resp.ok) {
        const contentType = resp.headers.get('content-type') || ''
        if (
          contentType.includes('text/html') ||
          contentType.includes('text/plain')
        ) {
          const html = await resp.text()
          // Remove scripts, styles, navs, headers, footers
          const cleanText = html
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
            .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&quot;/g, '"')
            .replace(/&#x27;/g, "'")
            .replace(/&amp;/g, '&')
            .replace(/&nbsp;/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()

          if (cleanText.length > 50) {
            return {
              url: hit.url,
              title: hit.title,
              text: cleanText.slice(0, 15000),
              published_at: hit.published_at,
              status: 'ok',
            }
          }
        }
      }
    } catch (err) {
      console.warn(`Direct fetch failed for ${hit.url}, falling back to snippet:`, err)
    }

    // Fallback: Use snippet if page retrieval is blocked or incomplete
    if (hit.snippet && hit.snippet.length > 10) {
      return {
        url: hit.url,
        title: hit.title,
        text: hit.snippet,
        published_at: hit.published_at,
        status: 'ok',
      }
    }

    return {
      url: hit.url,
      title: hit.title,
      text: '',
      published_at: hit.published_at,
      status: 'failed',
    }
  }
}
