export interface SearchHit {
  title: string
  url: string
  snippet?: string
  published_at?: string | null
  raw_content?: string
  domain?: string
}

export interface RetrievedPage {
  url: string
  title: string
  text: string
  published_at?: string | null
  status: 'ok' | 'partial' | 'failed' | 'blocked'
}

export interface EvidenceProvider {
  name: string
  search(query: string, opts: { maxResults: number; recencyDays?: number }): Promise<SearchHit[]>
  fetchContent(hit: SearchHit): Promise<RetrievedPage | null>
}
