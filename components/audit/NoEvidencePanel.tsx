'use client'

import React from 'react'
import { Search, Info, HelpCircle } from 'lucide-react'
import type { WebSearchTrace } from '@/types/audit'

interface NoEvidencePanelProps {
  traces?: WebSearchTrace[]
  limitation?: string
}

export function NoEvidencePanel({ traces = [], limitation }: NoEvidencePanelProps) {
  return (
    <div className="mt-5 rounded-[20px] bg-[#E0E5EC] p-5 neu-inset flex flex-col gap-4">
      {/* Header Banner */}
      <div className="flex items-start gap-3 text-xs leading-5 text-[#D97706]">
        <HelpCircle size={18} className="shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-sm block">No evidence found in web retrieval</span>
          <span>
            Absence of evidence is not evidence of falsity. The claim was not confirmed or refuted by
            the retrieved search results.
          </span>
        </div>
      </div>

      {/* What we searched */}
      <div className="rounded-[16px] bg-[#E0E5EC] p-4 neu-extruded-sm">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] flex items-center gap-1.5">
          <Search size={13} /> What we searched
        </h4>
        {traces.length > 0 ? (
          <div className="mt-3 flex flex-col gap-2">
            {traces.map((trace, idx) => (
              <div
                key={idx}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 rounded-[12px] bg-[#E0E5EC] px-3 py-2 text-xs neu-inset-sm"
              >
                <code className="text-[#3D4852] font-mono text-[11px] truncate" title={trace.query}>
                  &ldquo;{trace.query}&rdquo;
                </code>
                <span className="text-[10px] text-[#A0AEC0] shrink-0">
                  {trace.results_considered} results evaluated
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-[#A0AEC0] italic">
            Automated queries generated for this statement returned 0 relevant hits.
          </p>
        )}
      </div>

      {/* What is missing */}
      <div className="rounded-[16px] bg-[#E0E5EC] p-4 neu-extruded-sm">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B7280] flex items-center gap-1.5">
          <Info size={13} /> What is missing
        </h4>
        <p className="mt-2 text-xs leading-5 text-[#6B7280]">
          {limitation ||
            'Primary documentation, press release, or authoritative index directly stating or disputing this specific factual claim.'}
        </p>
      </div>
    </div>
  )
}
