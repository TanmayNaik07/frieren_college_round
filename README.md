# Second Opinion — AI Answer Auditor & Web Evidence Mode

Second Opinion is a typed, evidence-first AI answer auditor built with **Next.js App Router**, **React**, **TypeScript**, and **Tailwind CSS**. It audits AI-generated answers against evidence by verifying factual claims, checking exact quote substrings, detecting conflicting reporting, and enforcing strict data-integrity rules.

---

## 1. Features & Operating Modes

Second Opinion supports two distinct audit workflows:

1. **Provided Sources Mode (`provided_sources`)**:
   - The user pastes ground-truth source text (or uploads documents).
   - Claims extracted from the AI answer are verified against exact substrings within the submitted text.
2. **Web Evidence Mode (`web` / `web_mock`)**:
   - Instead of manually pasting sources, Second Opinion searches the live web for real corroborating or refuting evidence across independent publishers.
   - For each claim, counter-queries are generated to prevent confirmation bias.
   - Server-side quote verification ensures every quoted passage is an exact, whitespace-normalised substring of the retrieved page text.
   - Deterministic source-independence heuristics group sources from the same domain or syndicated networks.
   - Conflicting evidence is displayed in a dedicated side-by-side comparison.
   - **Zero-Config Sample Mode**: When no search provider API key is set, the system seamlessly runs in a deterministic sample mode using reserved RFC 2606 domains (`example.com`, `example.org`, `example.net`), clearly labelled as *"Sample web evidence"*.

---

## 2. Getting Started

### Prerequisites
- Node.js 18+ or 20+
- npm, pnpm, or yarn

### Installation
```bash
git clone <repo-url>
cd frieren_college_round
npm install
```

### Running Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### Running Tests & Verification
Run the unit test suite covering quote verification, URL provenance filtering, source independence grouping, verdict derivation, SSRF guards, and contract validation:
```bash
npm test
```

---

## 3. Environment Variables

Create a `.env.local` file in the root directory (refer to `.env.example`):

```bash
# Core Gemini & Supabase configurations (if using LLM extraction / persistence)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key

# Web Evidence Provider Configuration
# Options: tavily | brave | exa | mock (default is mock when unset or key is empty)
EVIDENCE_PROVIDER=mock
EVIDENCE_API_KEY=your_search_api_key_here
```

> [!NOTE]
> **Zero Key Leakage:** `EVIDENCE_API_KEY` is strictly a server-side environment variable (never prefixed with `NEXT_PUBLIC_`). The browser never contacts external search providers directly and never receives keys.

---

## 4. Swapping & Extending Search Providers

Web Evidence uses an extensible server-side provider interface located at `server/web-audit/providers/types.ts`:

```typescript
export interface SearchHit {
  title: string
  url: string
  snippet: string
  published_at?: string | null
  domain?: string
}

export interface RetrievedPage {
  title: string
  url: string
  text: string
  published_at?: string | null
  retrieval_status: 'ok' | 'partial' | 'failed' | 'blocked'
}

export interface EvidenceProvider {
  name: string
  search(query: string, opts: { maxResults: number; recencyDays?: number }): Promise<SearchHit[]>
  fetchContent(hit: SearchHit): Promise<RetrievedPage | null>
}
```

### Out-of-the-Box Providers
- **`MockEvidenceProvider`** (`server/web-audit/providers/mock.ts`):
  Deterministic mock provider covering all 5 evidence states (`corroborated`, `single_source`, `conflicting`, `no_evidence_found`, `retrieval_failed`). Uses only reserved domains (`example.com`).
- **`TavilyProvider`** (`server/web-audit/providers/tavily.ts`):
  Production integration using the Tavily Search API with automated content extraction, raw content fallback, and SSRF filtering.

### Adding a New Provider (e.g. Brave, Exa, or SerpAPI)
To add another provider:
1. Create `server/web-audit/providers/brave.ts` implementing `EvidenceProvider`.
2. In `server/web-audit/providers/index.ts`, add a switch branch for `'brave'`:
   ```typescript
   case 'brave':
     return new BraveProvider(apiKey)
   ```
3. Set `EVIDENCE_PROVIDER=brave` and `EVIDENCE_API_KEY=...` in `.env.local`.
UI code and pipeline modules require **zero changes**.

---

## 5. Deterministic Verdict Derivation Rules

Verdict derivation is 100% deterministic code (`server/web-audit/derive-status.ts`), not an ungrounded LLM guess:

| Evidence Status | Supporting Evidence | Contradicting Evidence | Derived Verdict | Visible UI Limitation |
| :--- | :--- | :--- | :--- | :--- |
| `corroborated` | 2+ independent groups | 0 independent groups | **`supported`** | None |
| `single_source` | 1 independent group | 0 independent groups | **`supported`** | *"Only one independent source found."* |
| `contradicted` | Any or 0 | 1+ independent groups | **`contradicted`** | High-visibility contradiction callout |
| `conflicting` | 1+ independent groups | 1+ independent groups | **`ambiguous`** | Dedicated two-column Supporting vs. Contradicting view |
| `no_evidence_found` | 0 | 0 | **`insufficient_evidence`** | *"What we searched"* panel with query trace and missing items |
| `retrieval_failed` | 0 (due to errors) | 0 | **`insufficient_evidence`** | Retrieval failure banner with per-claim retry |

### Key Integrity Principles
1. **Absence of evidence is never falsity**: When web queries return no results, the verdict is mapped to `insufficient_evidence` with status `no_evidence_found`, never `contradicted`.
2. **Conflicting evidence is never averaged away**: Claims with contradicting reports from independent publishers are categorized as `ambiguous` with status `conflicting`, displaying both sides side by side.
3. **URL Provenance Guarantee**: The server drops any evidence quote whose URL was not in the provider's returned search hits.
4. **Exact Substring Verification**: Every quote must be verified as a substring (whitespace-normalized) of the retrieved raw page text before reaching the client.

---

## 6. Source Independence Heuristic

Multiple URLs often originate from the same wire service or parent publisher. The system assigns an `independence_group` based on:
1. **Registrable Domain**: Normalised domain (e.g., `reuters.com`).
2. **Syndication Markers**: Detection of common syndicated prefixes (e.g., `apnews`, `reuters`, `bloomberg`, `prnewswire`).
3. **Passage Text Similarity**: Jaccard word-token similarity above `0.78` identifies mirror and syndicated articles, grouping them together.

In the UI, this is displayed transparently (e.g., *"3 sources evaluated, 2 independent origins"*).

---

## 7. Security & Hardening

- **SSRF URL Guard** (`server/web-audit/ssrf-guard.ts`):
  Blocks private, loopback, link-local, carrier-grade NAT, and cloud metadata IP ranges (`169.254.169.254`, `10.0.0.0/8`, `127.0.0.0/8`, `192.168.0.0/16`, `172.16.0.0/12`, IPv6 `::1`, `fc00::/7`).
  Caps redirects (max 3), enforces a 10s fetch timeout, enforces a 2MB response size limit, and re-validates redirect URLs.
- **Prompt Injection Defense**:
  Retrieved text is treated strictly as untrusted data. Control characters are stripped, length is capped, and no raw web content is passed as instructions.
- **In-Memory Rate Limiting & Query Cache**:
  `/api/audit/web` applies IP-based rate limiting (15 requests/minute) and caches query search results (TTL 5 minutes) to conserve third-party API quotas.
- **Safe Rendering**:
  Retrieved page content in the in-app `SourceViewerPanel` is rendered purely as plain text with CSS highlighting. Never uses `dangerouslySetInnerHTML`.

---

## 8. Handoff Points for Soham

When extending this codebase for production deployment:

1. **Plugging In Custom Stance Classification LLM**:
   - File: `server/web-audit/pipeline.ts` -> `evaluatePassageWithModel()`
   - Currently, a heuristic & keyword classifier checks candidates and verifies exact substrings against `quote-verify.ts`.
   - To integrate an LLM (e.g., Gemini 2.5 Flash), pass the claim and candidate passage wrapped in `<untrusted_source_passage>` blocks. Ensure the returned quote is passed through `verifyQuoteSubstring(passage, quote)` before accepting.
2. **Adding More Search Providers**:
   - Implement the `EvidenceProvider` interface (`server/web-audit/providers/types.ts`).
   - Register it in `server/web-audit/providers/index.ts`.
3. **Vector / RAG Storage Integration**:
   - If caching retrieved pages persistently, hook into `pipeline.ts` right after `provider.fetchContent()` using Supabase pgvector or Redis.
4. **Streaming Progress (SSE)**:
   - The UI already supports granular stages (`extracting_claims`, `generating_queries`, `searching_web`, `retrieving_pages`, `evaluating_passages`, `deriving_verdicts`).
   - The POST `/api/audit/web` endpoint can easily be upgraded from JSON to Server-Sent Events (SSE) or `TransformStream` to stream progress updates in real time.
