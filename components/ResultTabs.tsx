'use client'

import { useState } from 'react'
import type { PipelineResult, ActiveTab } from '@/types'
import ScoreArc from './ScoreArc'

interface ResultTabsProps {
    result: PipelineResult
}

const TABS: { id: ActiveTab; label: string; agentTag: string; color: string }[] = [
    { id: 'draft', label: 'Draft', agentTag: 'Writer Agent', color: '#059669' },
    { id: 'improved', label: 'Improved', agentTag: 'Strategist Agent', color: '#D97706' },
    { id: 'critique', label: 'Critique', agentTag: 'Critic Agent', color: '#DC2626' },
]

function CopyButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false)

    const handleCopy = async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    return (
        <button
            onClick={handleCopy}
            className="text-xs font-mono px-3 py-1.5 rounded-lg border border-canvas-200 text-ink-mid hover:text-ink hover:border-canvas-300 hover:bg-canvas-100 transition-all duration-150"
        >
            {copied ? '✓ Copied' : 'Copy'}
        </button>
    )
}

function PostPanel({
    content,
    agentTag,
    color,
}: {
    content: string
    agentTag: string
    color: string
}) {
    const safeContent = typeof content === 'string' ? content : ''

    return (
        <div className="animate-slide-up">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <span
                        className="text-[10px] font-mono font-semibold px-2 py-1 rounded-md uppercase tracking-wider"
                        style={{
                            color,
                            backgroundColor: `${color}12`,
                            border: `1px solid ${color}25`,
                        }}
                    >
                        {agentTag}
                    </span>
                    <span className="text-xs text-ink-faint font-mono">Output</span>
                </div>
                <CopyButton text={safeContent} />
            </div>

            <div className="bg-white rounded-xl border border-canvas-200 p-5 shadow-card">
                <p className="text-ink leading-relaxed whitespace-pre-wrap text-[15px] font-sans">
                    {safeContent}
                </p>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-ink-faint font-mono">
                <span>{safeContent.split(/\s+/).filter(Boolean).length} words</span>
                <span>{safeContent.length} characters</span>
            </div>
        </div>
    )
}

function CritiquePanel({ result }: { result: PipelineResult }) {
    const { critique, metrics } = result

    return (
        <div className="animate-slide-up space-y-6">
            {/* Score */}
            <div className="bg-white rounded-xl border border-canvas-200 p-6 shadow-card flex justify-center">
                <ScoreArc score={critique.score} />
            </div>

            {/* Strengths / Weaknesses / Suggestions */}
            <div className="grid gap-4 sm:grid-cols-3">
                {/* Strengths */}
                <div className="bg-white rounded-xl border border-agent-writerBorder p-4 shadow-card">
                    <h4 className="text-xs font-mono font-semibold text-agent-writer uppercase tracking-widest mb-3">
                        Strengths
                    </h4>
                    <ul className="space-y-2">
                        {critique.strengths.map((item, i) => (
                            <li key={i} className="text-xs text-ink-light leading-relaxed flex items-start gap-2">
                                <span className="text-agent-writer mt-0.5 text-[10px]">●</span>
                                {item}
                            </li>
                        ))}
                    </ul>
                </div>

                {/* Weaknesses */}
                <div className="bg-white rounded-xl border border-agent-criticBorder p-4 shadow-card">
                    <h4 className="text-xs font-mono font-semibold text-agent-critic uppercase tracking-widest mb-3">
                        Weaknesses
                    </h4>
                    <ul className="space-y-2">
                        {critique.weaknesses.map((item, i) => (
                            <li key={i} className="text-xs text-ink-light leading-relaxed flex items-start gap-2">
                                <span className="text-agent-critic mt-0.5 text-[10px]">●</span>
                                {item}
                            </li>
                        ))}
                    </ul>
                </div>

                {/* Suggestions */}
                <div className="bg-white rounded-xl border border-agent-strategistBorder p-4 shadow-card">
                    <h4 className="text-xs font-mono font-semibold text-agent-strategist uppercase tracking-widest mb-3">
                        Suggestions
                    </h4>
                    <ul className="space-y-2">
                        {critique.suggestions.map((item, i) => (
                            <li key={i} className="text-xs text-ink-light leading-relaxed flex items-start gap-2">
                                <span className="text-agent-strategist mt-0.5 text-[10px]">→</span>
                                {item}
                            </li>
                        ))}
                    </ul>
                </div>
            </div>

            {/* ── Metrics Footer (NEW — replaces meta) ───────────────── */}
            {metrics && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-[10px] font-mono text-ink-faint bg-canvas-50 px-4 py-3 rounded-xl border border-canvas-200">

                    <div className="flex flex-wrap gap-3">
                        <span>Writer: ${metrics.writer.estimatedCost.toFixed(6)}</span>
                        <span>Strategist: ${metrics.strategist.estimatedCost.toFixed(6)}</span>
                        <span>Critic: ${metrics.critic.estimatedCost.toFixed(6)}</span>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <span className="font-semibold text-gemini">
                            Total: ${metrics.totalCost.toFixed(6)}
                        </span>
                        <span>
                            Latency: {(metrics.totalLatencyMs / 1000).toFixed(2)}s
                        </span>
                    </div>
                </div>
            )}
        </div>
    )
}

export default function ResultTabs({ result }: ResultTabsProps) {
    const [activeTab, setActiveTab] = useState<ActiveTab>('improved')

    return (
        <div className="w-full animate-slide-up">
            {/* Tabs */}
            <div className="flex gap-1 mb-6 border-b border-canvas-200">
                {TABS.map((tab) => {
                    const isActive = activeTab === tab.id
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`relative pb-3 pt-1 px-4 text-sm font-mono font-medium transition-all duration-200 ${isActive ? 'text-ink' : 'text-ink-faint hover:text-ink-mid'
                                }`}
                        >
                            {tab.label}
                            {isActive && (
                                <span
                                    className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full"
                                    style={{ backgroundColor: tab.color }}
                                />
                            )}
                        </button>
                    )
                })}
            </div>

            {/* Panels */}
            {activeTab === 'draft' && (
                <PostPanel
                    content={result.draft}
                    agentTag={TABS[0].agentTag}
                    color={TABS[0].color}
                />
            )}

            {activeTab === 'improved' && (
                <PostPanel
                    content={result.improved}
                    agentTag={TABS[1].agentTag}
                    color={TABS[1].color}
                />
            )}

            {activeTab === 'critique' && <CritiquePanel result={result} />}
        </div>
    )
}
