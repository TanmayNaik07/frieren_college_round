'use client'

import React from 'react'
import { X, BookOpen, Globe, ShieldCheck, AlertCircle, RefreshCw, FileSearch, HelpCircle } from 'lucide-react'

interface MethodologyDialogProps {
  isOpen: boolean
  onClose: () => void
}

export function MethodologyDialog({ isOpen, onClose }: MethodologyDialogProps) {
  if (!isOpen) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="methodology-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm animate-fade-in"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-[28px] bg-[#E0E5EC] p-6 lg:p-8 neu-extruded shadow-2xl animate-scale-up">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#A0AEC0]/20 pb-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-[14px] bg-[#E0E5EC] neu-inset text-[#6C63FF]">
              <BookOpen size={20} />
            </span>
            <div>
              <h2 id="methodology-title" className="font-display text-xl font-bold text-[#3D4852]">
                Auditing Methodology
              </h2>
              <p className="text-xs text-[#6B7280]">
                Principles, rules, and transparency for evidence-grounded review.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close methodology modal"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-[#E0E5EC] text-[#6B7280] neu-extruded-sm transition-all hover:text-[#DC2626] hover:neu-inset-sm active:neu-inset"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="mt-5 flex-1 overflow-y-auto pr-2 flex flex-col gap-6 text-sm text-[#3D4852]">
          {/* Section: Web Evidence Mode */}
          <div className="rounded-[20px] bg-[#E0E5EC] p-5 neu-inset">
            <div className="flex items-center gap-2 text-[#6C63FF] font-bold">
              <Globe size={18} />
              <h3 className="font-display text-base">Web Evidence Mode</h3>
            </div>
            <p className="mt-2 text-xs leading-6 text-[#6B7280]">
              In Web Evidence mode, claims extracted from an AI-generated answer are evaluated against
              real-time sources retrieved from the open web using an integrated search provider.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-[14px] bg-[#E0E5EC] p-3 neu-extruded-sm flex flex-col gap-1">
                <span className="font-bold text-[#3D4852] flex items-center gap-1.5">
                  <FileSearch size={14} className="text-[#6C63FF]" /> Retrieval at audit time
                </span>
                <span className="text-[#6B7280] leading-5">
                  Sources are queried live during the audit. Web pages change over time, and findings
                  reflect what was accessible at the retrieval timestamp.
                </span>
              </div>

              <div className="rounded-[14px] bg-[#E0E5EC] p-3 neu-extruded-sm flex flex-col gap-1">
                <span className="font-bold text-[#3D4852] flex items-center gap-1.5">
                  <HelpCircle size={14} className="text-[#D97706]" /> Search is not exhaustive
                </span>
                <span className="text-[#6B7280] leading-5">
                  Web search engines do not index the entire internet. Absence of evidence is not
                  evidence of falsity; missing evidence yields &ldquo;Insufficient evidence&rdquo;, never
                  &ldquo;Contradicted&rdquo;.
                </span>
              </div>

              <div className="rounded-[14px] bg-[#E0E5EC] p-3 neu-extruded-sm flex flex-col gap-1">
                <span className="font-bold text-[#3D4852] flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-[#059669]" /> Exact substring verification
                </span>
                <span className="text-[#6B7280] leading-5">
                  Every quoted passage must be verified server-side as an exact substring of the
                  retrieved plain text. Hallucinated or approximate quotes are discarded.
                </span>
              </div>

              <div className="rounded-[14px] bg-[#E0E5EC] p-3 neu-extruded-sm flex flex-col gap-1">
                <span className="font-bold text-[#3D4852] flex items-center gap-1.5">
                  <RefreshCw size={14} className="text-[#7C3AED]" /> Heuristic independence
                </span>
                <span className="text-[#6B7280] leading-5">
                  Source independence grouping is an approximate heuristic combining registrable domain
                  boundaries, syndication wire markers, and textual similarity.
                </span>
              </div>
            </div>
          </div>

          {/* Section: Verdict Derivation */}
          <div className="rounded-[20px] bg-[#E0E5EC] p-5 neu-extruded-sm">
            <h3 className="font-display text-base font-bold text-[#3D4852]">
              Deterministic Verdict Rules
            </h3>
            <ul className="mt-3 flex flex-col gap-2.5 text-xs leading-5 text-[#6B7280]">
              <li className="flex items-start gap-2">
                <span className="font-bold text-[#059669] shrink-0">Supported:</span>
                <span>
                  Corroborated by 2+ independent sources or a single source with explicit limitation.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-[#DC2626] shrink-0">Contradicted:</span>
                <span>
                  Direct factual conflict identified in reliable retrieved source text.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-[#7C3AED] shrink-0">Ambiguous (Conflicting):</span>
                <span>
                  Independent sources disagree with evidence on both sides. Both perspectives are
                  displayed side by side.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-[#D97706] shrink-0">Insufficient evidence:</span>
                <span>
                  No relevant web evidence was returned, or retrieval errors prevented evaluation.
                </span>
              </li>
            </ul>
          </div>

          {/* Section: Caveats */}
          <div className="rounded-[18px] bg-[#FFFBEB] p-4 border border-[#FDE68A] text-xs leading-5 text-[#92400E] flex items-start gap-3">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">Important Caveat:</strong>
              Second Opinion audits statements against evidence, but does not claim to establish absolute
              ground truth. Source reliability is not scored in this version.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-5 border-t border-[#A0AEC0]/20 pt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[14px] bg-[#6C63FF] px-6 py-2.5 text-xs font-bold text-white neu-extruded-sm hover:bg-[#8B84FF] transition-all"
          >
            Understood
          </button>
        </div>
      </div>
    </div>
  )
}
