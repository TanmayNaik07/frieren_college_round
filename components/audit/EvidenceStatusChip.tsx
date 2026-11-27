'use client'

import React from 'react'
import {
  Layers,
  FileCheck,
  Split,
  SearchX,
  WifiOff,
} from 'lucide-react'
import type { EvidenceStatus } from '@/types/audit'

interface EvidenceStatusChipProps {
  status?: EvidenceStatus
  className?: string
}

export function EvidenceStatusChip({ status, className = '' }: EvidenceStatusChipProps) {
  if (!status) return null

  const config: Record<
    EvidenceStatus,
    { label: string; icon: React.ReactNode; style: string }
  > = {
    corroborated: {
      label: 'Corroborated',
      icon: <Layers size={12} className="shrink-0" />,
      style: 'bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]',
    },
    single_source: {
      label: 'Single source',
      icon: <FileCheck size={12} className="shrink-0" />,
      style: 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]',
    },
    conflicting: {
      label: 'Conflicting',
      icon: <Split size={12} className="shrink-0" />,
      style: 'bg-[#FAF5FF] text-[#7C3AED] border-[#E9D5FF]',
    },
    no_evidence_found: {
      label: 'No evidence found',
      icon: <SearchX size={12} className="shrink-0" />,
      // Neutral / amber as strictly required (never red)
      style: 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]',
    },
    retrieval_failed: {
      label: 'Retrieval failed',
      icon: <WifiOff size={12} className="shrink-0" />,
      style: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    },
  }

  const current = config[status]
  if (!current) return null

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${current.style} ${className}`}
      title={`Evidence Status: ${current.label}`}
    >
      {current.icon}
      <span>{current.label}</span>
    </span>
  )
}
