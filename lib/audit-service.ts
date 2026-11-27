import type { Audit, Source } from '@/types/audit'
import { createLiveAudit, isAnalyzeResponse, isExtractPdfResponse } from '@/lib/audit-data'

export interface RunAuditOptions {
  maxClaims?: number
  maxSourcesPerClaim?: number
  recencyDays?: number
}

export interface RunAuditParams {
  mode: 'provided_sources' | 'web'
  answer: string
  sources?: { title?: string; text: string }[]
  pdfFile?: File | null
  options?: RunAuditOptions
  onProgress?: (stage: string) => void
}

export async function checkWebProviderStatus(): Promise<{ isMock: boolean; provider: string }> {
  try {
    const res = await fetch('/api/audit/web')
    if (res.ok) {
      return (await res.json()) as { isMock: boolean; provider: string }
    }
  } catch {
    // fallback
  }
  return { isMock: true, provider: 'mock' }
}

export async function runAudit(params: RunAuditParams): Promise<Audit> {
  const { mode, answer, sources = [], pdfFile, options, onProgress } = params

  if (mode === 'web') {
    onProgress?.('Extracting claims…')
    const res = await fetch('/api/audit/web', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answer,
        options,
      }),
    })

    const data: unknown = await res.json().catch(() => null)
    if (!res.ok) {
      const apiError = data as { error?: { message?: string } } | null
      throw new Error(apiError?.error?.message || `Web audit failed with status ${res.status}.`)
    }

    return data as Audit
  }

  // Provided sources mode
  let submittedSources: Source[]
  let combinedSourceText: string

  if (pdfFile) {
    onProgress?.('Extracting PDF text…')
    const formData = new FormData()
    formData.append('file', pdfFile)
    const extractionResponse = await fetch('/api/extract-pdf', {
      method: 'POST',
      body: formData,
    })
    const extractionData: unknown = await extractionResponse.json().catch(() => null)
    if (!extractionResponse.ok) {
      const apiError = extractionData as { error?: { message?: string } } | null
      throw new Error(apiError?.error?.message || `PDF extraction failed with status ${extractionResponse.status}.`)
    }
    if (!isExtractPdfResponse(extractionData)) {
      throw new Error('The server returned an unexpected PDF extraction response.')
    }
    combinedSourceText = extractionData.text
    submittedSources = [
      { id: 'source-1', title: pdfFile.name, text: extractionData.text, kind: 'user_provided' },
    ]
  } else {
    submittedSources = sources
      .filter((item) => item.text && item.text.trim().length > 0)
      .map((item, index) => ({
        id: `source-${index + 1}`,
        title: item.title?.trim() || `Source ${index + 1}`,
        text: item.text,
        kind: 'user_provided',
      }))
    combinedSourceText = submittedSources.map((item) => item.text).join('\n\n')
  }

  onProgress?.('Analyzing claims…')
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answer, source: combinedSourceText }),
  })

  const data: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const apiError = data as { error?: { message?: string } } | null
    throw new Error(apiError?.error?.message || `Audit request failed with status ${res.status}.`)
  }
  if (!isAnalyzeResponse(data)) {
    throw new Error('The server returned an unexpected audit response.')
  }

  const audit = createLiveAudit(data, answer, submittedSources, pdfFile?.name)
  audit.evidence_mode = 'provided_sources'
  return audit
}
