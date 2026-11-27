'use client'

import React from 'react'
import { Check, LoaderCircle, Search, FileText, Globe, ShieldCheck } from 'lucide-react'

export type PipelineStage = 'extracting' | 'searching' | 'retrieving' | 'evaluating'

interface PipelineProgressProps {
  currentStage: PipelineStage
  isMock?: boolean
}

export function PipelineProgress({ currentStage, isMock = false }: PipelineProgressProps) {
  const stages: { id: PipelineStage; label: string; icon: React.ReactNode }[] = [
    {
      id: 'extracting',
      label: 'Extracting claims',
      icon: <FileText size={16} />,
    },
    {
      id: 'searching',
      label: 'Searching queries',
      icon: <Search size={16} />,
    },
    {
      id: 'retrieving',
      label: 'Retrieving sources',
      icon: <Globe size={16} />,
    },
    {
      id: 'evaluating',
      label: 'Evaluating passages',
      icon: <ShieldCheck size={16} />,
    },
  ]

  const stageOrder: PipelineStage[] = ['extracting', 'searching', 'retrieving', 'evaluating']
  const currentIndex = stageOrder.indexOf(currentStage)

  return (
    <div className="rounded-[24px] bg-[#E0E5EC] p-6 neu-extruded animate-fade-in flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#6C63FF]">
            Audit in progress
          </span>
          <h3 className="font-display text-lg font-bold text-[#3D4852] mt-0.5">
            Running Web Evidence pipeline
          </h3>
        </div>
        {isMock && (
          <span className="rounded-full bg-[#E0E5EC] px-3 py-1 text-xs font-semibold text-[#6B7280] neu-inset-sm">
            Sample mode (Simulated)
          </span>
        )}
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {stages.map((stage, idx) => {
          const isDone = idx < currentIndex
          const isCurrent = idx === currentIndex
          const isPending = idx > currentIndex

          return (
            <div
              key={stage.id}
              className={`rounded-[18px] p-4 transition-all duration-300 flex flex-col gap-2 ${
                isCurrent
                  ? 'bg-[#E0E5EC] neu-inset-deep'
                  : isDone
                    ? 'bg-[#E0E5EC] neu-inset-sm opacity-80'
                    : 'bg-[#E0E5EC] neu-extruded-sm opacity-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`grid size-7 place-items-center rounded-full text-xs font-bold ${
                    isDone
                      ? 'bg-[#059669] text-white'
                      : isCurrent
                        ? 'bg-[#6C63FF] text-white animate-pulse-soft'
                        : 'bg-[#E0E5EC] text-[#A0AEC0] neu-inset'
                  }`}
                >
                  {isDone ? <Check size={14} /> : isCurrent ? <LoaderCircle size={14} className="animate-spin" /> : idx + 1}
                </span>
                <span className="text-[#A0AEC0]">{stage.icon}</span>
              </div>
              <span className="text-xs font-bold text-[#3D4852] mt-1">
                {stage.label} {isMock && <span className="text-[10px] font-normal text-[#A0AEC0]">(Simulated)</span>}
              </span>
              <span className="text-[10px] text-[#6B7280]">
                {isDone ? 'Completed' : isCurrent ? 'Processing…' : 'Waiting'}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
