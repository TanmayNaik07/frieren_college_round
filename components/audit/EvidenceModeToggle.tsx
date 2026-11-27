'use client'

import React from 'react'
import { FileText, Globe } from 'lucide-react'

export type EvidenceMode = 'provided_sources' | 'web'

interface EvidenceModeToggleProps {
  mode: EvidenceMode
  onChange: (mode: EvidenceMode) => void
  disabled?: boolean
}

export function EvidenceModeToggle({ mode, onChange, disabled }: EvidenceModeToggleProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Evidence collection mode"
      className="inline-flex rounded-[18px] bg-[#E0E5EC] p-1.5 neu-inset"
    >
      <button
        type="button"
        role="radio"
        aria-checked={mode === 'provided_sources'}
        disabled={disabled}
        onClick={() => onChange('provided_sources')}
        className={`inline-flex items-center gap-2 rounded-[14px] px-5 py-2.5 text-xs font-bold transition-all duration-300 ${
          mode === 'provided_sources'
            ? 'bg-[#E0E5EC] text-[#6C63FF] neu-extruded-sm'
            : 'text-[#6B7280] hover:text-[#3D4852]'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <FileText size={15} />
        <span>Provided sources</span>
      </button>

      <button
        type="button"
        role="radio"
        aria-checked={mode === 'web'}
        disabled={disabled}
        onClick={() => onChange('web')}
        className={`inline-flex items-center gap-2 rounded-[14px] px-5 py-2.5 text-xs font-bold transition-all duration-300 ${
          mode === 'web'
            ? 'bg-[#6C63FF] text-white neu-extruded-sm'
            : 'text-[#6B7280] hover:text-[#3D4852]'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <Globe size={15} />
        <span>Web evidence</span>
      </button>
    </div>
  )
}
