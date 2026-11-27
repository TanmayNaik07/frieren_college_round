export type Verdict = 'supported' | 'contradicted' | 'insufficient_evidence' | 'ambiguous'

export type FindingCategory =
  | 'factual_error'
  | 'unsupported_claim'
  | 'reasoning_inconsistency'
  | 'safety_concern'
  | 'ambiguity'

export type EvidenceRelation = 'supports' | 'contradicts' | 'contextual'

export interface Evidence {
  sourceId: string
  quote: string
  relation: EvidenceRelation
  why: string
}

export type SourceKind = 'user_provided' | 'web'

export type RetrievalStatus = 'ok' | 'partial' | 'failed' | 'blocked'

export interface Source {
  id: string
  title: string
  text: string
  kind?: SourceKind
  url?: string
  domain?: string
  published_at?: string | null
  retrieved_at?: string
  provider?: string
  retrieval_status?: RetrievalStatus
  independence_group?: string
}

export type ConfidenceLevel = 'high' | 'medium' | 'low'

export type EvidenceStatus =
  | 'corroborated'
  | 'single_source'
  | 'conflicting'
  | 'no_evidence_found'
  | 'retrieval_failed'

export interface WebSearchTrace {
  query: string
  results_considered: number
  results_used: number
  searched_at: string
}

export interface Claim {
  id: string
  text: string
  verdict: Verdict
  categories: FindingCategory[]
  explanation: string
  confidence?: number
  confidenceLevel?: ConfidenceLevel
  evidence: Evidence[]
  limitation?: string
  answer_start?: number
  answer_end?: number
  evidenceVerified?: boolean
  evidence_status?: EvidenceStatus
  search_traces?: WebSearchTrace[]
}

export interface AuditSummary {
  total_claims: number
  supported: number
  contradicted: number
  unsupported: number
  ambiguous: number
}

export type AuditEvidenceMode = 'provided_sources' | 'web' | 'web_mock'

export interface RetrievalSummary {
  sources_retrieved: number
  sources_failed: number
  providers: string[]
}

export interface Audit {
  audit_id: string
  title: string
  mode: 'demo' | 'live'
  overall_assessment: string
  original_answer: string
  sources: Source[]
  claims: Claim[]
  summary?: AuditSummary
  source_filename?: string
  evidence_mode?: AuditEvidenceMode
  retrieval_summary?: RetrievalSummary
}

export type AuditResult = Audit
