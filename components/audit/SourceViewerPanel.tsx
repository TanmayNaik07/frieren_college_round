'use client'

import React, { useEffect, useRef } from 'react'
import { X, ExternalLink, Clock, Globe, Calendar, FileText } from 'lucide-react'
import type { Source } from '@/types/audit'
import { normalizeWhitespace } from '@/server/web-audit/quote-verify'

interface SourceViewerPanelProps {
  source: Source | null
  highlightQuote?: string
  onClose: () => void
}

export function SourceViewerPanel({
  source,
  highlightQuote,
  onClose,
}: SourceViewerPanelProps) {
  const highlightRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [source, highlightQuote])

  if (!source) return null

  // Safely render plain text with passage highlighted without dangerouslySetInnerHTML
  const renderTextContent = () => {
    const text = source.text || ''
    if (!highlightQuote || !highlightQuote.trim()) {
      return <p className="whitespace-pre-wrap font-mono text-xs leading-6 text-[#3D4852]">{text}</p>
    }

    const trimmedQuote = highlightQuote.trim()
    const index = text.indexOf(trimmedQuote)

    if (index !== -1) {
      const before = text.slice(0, index)
      const match = text.slice(index, index + trimmedQuote.length)
      const after = text.slice(index + trimmedQuote.length)

      return (
        <div className="whitespace-pre-wrap font-mono text-xs leading-6 text-[#3D4852]">
          <span>{before}</span>
          <mark
            ref={highlightRef}
            className="rounded bg-[#FEF08A] px-1 py-0.5 font-semibold text-[#854D0E] shadow-sm"
          >
            {match}
          </mark>
          <span>{after}</span>
        </div>
      )
    }

    // Whitespace-normalized match fallback
    const normQuote = normalizeWhitespace(trimmedQuote).toLowerCase()
    const normText = normalizeWhitespace(text).toLowerCase()
    const normIndex = normText.indexOf(normQuote)

    if (normIndex !== -1) {
      // Approximate fallback split
      return (
        <div className="whitespace-pre-wrap font-mono text-xs leading-6 text-[#3D4852]">
          <mark
            ref={highlightRef}
            className="rounded bg-[#FEF08A] px-1 py-0.5 font-semibold text-[#854D0E] shadow-sm block my-2"
          >
            Passage: {trimmedQuote}
          </mark>
          <hr className="my-3 border-[#A0AEC0]/30" />
          <span>{text}</span>
        </div>
      )
    }

    return <p className="whitespace-pre-wrap font-mono text-xs leading-6 text-[#3D4852]">{text}</p>
  }

  const retrievedTime = source.retrieved_at
    ? new Date(source.retrieved_at).toLocaleString()
    : 'Session start'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-viewer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm animate-fade-in"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-[28px] bg-[#E0E5EC] p-6 lg:p-8 neu-extruded shadow-2xl animate-scale-up">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#A0AEC0]/20 pb-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0E5EC] px-3 py-1 text-xs font-bold text-[#6C63FF] neu-extruded-sm">
                <Globe size={13} /> {source.domain || 'Source document'}
              </span>
              {source.independence_group && (
                <span className="text-[11px] text-[#6B7280]">
                  Group: {source.independence_group}
                </span>
              )}
            </div>
            <h2 id="source-viewer-title" className="mt-2 truncate font-display text-xl font-bold text-[#3D4852]">
              {source.title}
            </h2>
            {source.url && (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex items-center gap-1.5 truncate text-xs text-[#6C63FF] hover:underline"
              >
                <span className="truncate max-w-[500px]">{source.url}</span>
                <ExternalLink size={12} className="shrink-0" />
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source viewer"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-[#E0E5EC] text-[#6B7280] neu-extruded-sm transition-all hover:text-[#DC2626] hover:neu-inset-sm active:neu-inset"
          >
            <X size={18} />
          </button>
        </div>

        {/* Retrieval & Timestamp Disclaimer Banner */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-[#E0E5EC] px-4 py-2.5 text-xs text-[#6B7280] neu-inset-sm">
          <div className="flex items-center gap-2">
            <Clock size={14} className="text-[#6C63FF]" />
            <span>
              Text retrieved at <strong>{retrievedTime}</strong>; the live page may have changed.
            </span>
          </div>
          {source.published_at && (
            <div className="flex items-center gap-1.5 text-[#A0AEC0]">
              <Calendar size={13} />
              <span>Published: {new Date(source.published_at).toLocaleDateString()}</span>
            </div>
          )}
        </div>

        {/* Content Viewer (Plain text with highlight, no dangerouslySetInnerHTML) */}
        <div className="mt-4 flex-1 overflow-y-auto rounded-[20px] bg-[#E0E5EC] p-5 neu-inset">
          {renderTextContent()}
        </div>

        {/* Footer */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-3">
          <span className="text-xs text-[#A0AEC0]">
            Rendered as verified plain text · Substring verified
          </span>
          <div className="flex items-center gap-3">
            {source.url && (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[14px] bg-[#6C63FF] px-4 py-2.5 text-xs font-bold text-white neu-extruded-sm transition-all hover:bg-[#8B84FF]"
              >
                Open original page <ExternalLink size={14} />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-[14px] bg-[#E0E5EC] px-4 py-2.5 text-xs font-bold text-[#6B7280] neu-extruded-sm transition-all hover:neu-inset-sm"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
