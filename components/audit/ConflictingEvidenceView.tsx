'use client'

import React from 'react'
import { AlertTriangle, CheckCircle2, XCircle, ExternalLink, ArrowRight } from 'lucide-react'
import type { Claim, Evidence, Source } from '@/types/audit'

interface ConflictingEvidenceViewProps {
  claim: Claim
  sources: Source[]
  onOpenSource?: (source: Source, highlightQuote?: string) => void
}

export function ConflictingEvidenceView({
  claim,
  sources,
  onOpenSource,
}: ConflictingEvidenceViewProps) {
  const sourceMap = new Map(sources.map((s) => [s.id, s]))

  const supporting = claim.evidence.filter((e) => e.relation === 'supports')
  const contradicting = claim.evidence.filter((e) => e.relation === 'contradicts')

  const renderEvidenceCard = (ev: Evidence, index: number, isSupporting: boolean) => {
    const src = sourceMap.get(ev.sourceId) || sources[0]
    return (
      <div
        key={index}
        className="rounded-[18px] bg-[#E0E5EC] p-4 neu-inset transition-all duration-300"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`grid size-6 place-items-center rounded-full text-xs font-bold ${
                isSupporting ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FEF2F2] text-[#DC2626]'
              }`}
            >
              {isSupporting ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
            </span>
            <span className="text-xs font-bold truncate max-w-[200px]" title={src?.title}>
              {src?.title || 'Web Source'}
            </span>
          </div>
          {src?.domain && (
            <span className="rounded-full bg-[#E0E5EC] px-2 py-0.5 text-[10px] font-semibold text-[#6B7280] neu-extruded-sm">
              {src.domain}
            </span>
          )}
        </div>

        {src?.url && (
          <a
            href={src.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 block truncate text-[11px] text-[#6C63FF] hover:underline"
            title={src.url}
          >
            {src.url} <ExternalLink size={10} className="inline ml-0.5" />
          </a>
        )}

        <blockquote
          className={`mt-3 border-l-2 pl-3 text-xs leading-5 italic text-[#3D4852] ${
            isSupporting ? 'border-[#059669]' : 'border-[#DC2626]'
          }`}
        >
          &ldquo;{ev.quote}&rdquo;
        </blockquote>

        <p className="mt-2 text-[11px] text-[#6B7280]">{ev.why}</p>

        <div className="mt-3 flex items-center justify-between text-[10px] text-[#A0AEC0]">
          <span>{src?.published_at ? `Published: ${new Date(src.published_at).toLocaleDateString()}` : 'Date unknown'}</span>
          {onOpenSource && src && (
            <button
              type="button"
              onClick={() => onOpenSource(src, ev.quote)}
              className="font-bold text-[#6C63FF] hover:text-[#8B84FF] inline-flex items-center gap-1"
            >
              Open source <ArrowRight size={11} />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mt-6 flex flex-col gap-5">
      {/* Explicit callout */}
      <div className="rounded-[18px] bg-[#FAF5FF] p-4 border border-[#E9D5FF] neu-extruded-sm flex items-start gap-3">
        <AlertTriangle size={18} className="text-[#7C3AED] shrink-0 mt-0.5" />
        <div>
          <h4 className="text-xs font-bold text-[#7C3AED] uppercase tracking-wide">
            Sources disagree
          </h4>
          <p className="mt-1 text-xs leading-5 text-[#581C87]">
            Independent web sources retrieved conflicting accounts for this claim. Neither side is
            arbitrarily selected or averaged; both perspectives are shown side by side.
          </p>
        </div>
      </div>

      {/* Two-column Comparison */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Supporting Column */}
        <div className="flex flex-col gap-3 rounded-[20px] bg-[#E0E5EC] p-4 neu-extruded-sm">
          <div className="flex items-center justify-between pb-2 border-b border-[#A0AEC0]/20">
            <span className="text-xs font-bold text-[#059669] flex items-center gap-1.5 uppercase tracking-wide">
              <CheckCircle2 size={14} /> Supporting Evidence ({supporting.length})
            </span>
          </div>
          {supporting.length > 0 ? (
            supporting.map((ev, i) => renderEvidenceCard(ev, i, true))
          ) : (
            <p className="p-4 text-xs text-[#A0AEC0] italic text-center">No supporting passages found.</p>
          )}
        </div>

        {/* Contradicting Column */}
        <div className="flex flex-col gap-3 rounded-[20px] bg-[#E0E5EC] p-4 neu-extruded-sm">
          <div className="flex items-center justify-between pb-2 border-b border-[#A0AEC0]/20">
            <span className="text-xs font-bold text-[#DC2626] flex items-center gap-1.5 uppercase tracking-wide">
              <XCircle size={14} /> Contradicting Evidence ({contradicting.length})
            </span>
          </div>
          {contradicting.length > 0 ? (
            contradicting.map((ev, i) => renderEvidenceCard(ev, i, false))
          ) : (
            <p className="p-4 text-xs text-[#A0AEC0] italic text-center">No contradicting passages found.</p>
          )}
        </div>
      </div>
    </div>
  )
}
