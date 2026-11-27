'use client'

import React from 'react'
import { ExternalLink, CheckCircle2, ArrowRight, Share2 } from 'lucide-react'
import type { Evidence, Source } from '@/types/audit'

interface WebSourceCardProps {
  evidence: Evidence
  source?: Source
  sharedIndependenceSources?: Source[]
  onOpenSource?: (source: Source, quote?: string) => void
}

export function WebSourceCard({
  evidence,
  source,
  sharedIndependenceSources = [],
  onOpenSource,
}: WebSourceCardProps) {
  const relationColor =
    evidence.relation === 'contradicts'
      ? 'text-[#DC2626] bg-[#FEF2F2] border-[#FECACA]'
      : evidence.relation === 'supports'
        ? 'text-[#059669] bg-[#ECFDF5] border-[#A7F3D0]'
        : 'text-[#64748B] bg-[#F1F5F9] border-[#CBD5E1]'

  const hasSharedOrigin = sharedIndependenceSources.length > 1

  return (
    <div className="rounded-[20px] bg-[#E0E5EC] p-5 neu-inset flex flex-col gap-3 transition-all duration-300">
      {/* Header & Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {source?.domain && (
            <span className="rounded-full bg-[#E0E5EC] px-2.5 py-1 text-[10px] font-bold text-[#6B7280] neu-extruded-sm">
              {source.domain}
            </span>
          )}
          <span className="text-xs font-bold truncate max-w-[240px]" title={source?.title}>
            {source?.title || 'Web evidence source'}
          </span>
        </div>
        <span
          className={`text-[10px] font-bold uppercase rounded-full px-2.5 py-1 border ${relationColor}`}
        >
          {evidence.relation}
        </span>
      </div>

      {/* Visible Full URL */}
      {source?.url && (
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="truncate text-[11px] text-[#6C63FF] hover:underline flex items-center gap-1"
          title={source.url}
        >
          <span className="truncate">{source.url}</span>
          <ExternalLink size={11} className="shrink-0" />
        </a>
      )}

      {/* Quoted Passage with Context Highlight */}
      <blockquote className="border-l-2 border-[#6C63FF] pl-3 py-1 text-xs leading-5 text-[#3D4852] italic bg-[#E0E5EC]/60 rounded-r-lg neu-inset-sm">
        &ldquo;{evidence.quote}&rdquo;
      </blockquote>

      {/* Explanation of why it matters */}
      <p className="text-xs leading-5 text-[#6B7280]">{evidence.why}</p>

      {/* Independence Note if shared origin */}
      {hasSharedOrigin && (
        <div className="rounded-[12px] bg-[#FFFBEB] p-2.5 border border-[#FDE68A] text-[11px] text-[#B45309] flex items-center gap-2">
          <Share2 size={13} className="shrink-0" />
          <span>
            These {sharedIndependenceSources.length} sources share an origin or domain (Group: {source?.independence_group}).
          </span>
        </div>
      )}

      {/* Metadata & Actions Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#A0AEC0]/20 text-[10px] text-[#A0AEC0]">
        <div className="flex items-center gap-3">
          <span>
            {source?.published_at
              ? `Published: ${new Date(source.published_at).toLocaleDateString()}`
              : 'Date unknown'}
          </span>
          {source?.retrieved_at && (
            <span>Retrieved: {new Date(source.retrieved_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-[#059669]">
            <CheckCircle2 size={12} /> Verified substring
          </span>
          {onOpenSource && source && (
            <button
              type="button"
              onClick={() => onOpenSource(source, evidence.quote)}
              className="font-bold text-[#6C63FF] hover:text-[#8B84FF] inline-flex items-center gap-1"
            >
              Open source <ArrowRight size={11} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
