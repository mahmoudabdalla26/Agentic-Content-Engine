'use client'

import { useState, useRef, useCallback } from 'react'
import type { PipelineResult, AgentStatuses, GenerateResponse } from '@/types'
import AgentTracker from '@/components/AgentTracker'
import ResultTabs from '@/components/ResultTabs'

// ─── Example Topics ───────────────────────────────────────────
const EXAMPLES = [
    'Why most productivity advice fails in practice',
    'The real cost of building fast',
    'What burnout taught me about leadership',
    'Why "always be learning" is bad advice',
]

const STAGE_TIMINGS = {
    writer: { markDone: 6000 },
    strategist: { markDone: 13000 },
    critic: { markDone: 21000 },
}

export default function HomePage() {
    const [topic, setTopic] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [result, setResult] = useState<PipelineResult | null>(null)
    const [statuses, setStatuses] = useState<AgentStatuses>({
        writer: 'idle',
        strategist: 'idle',
        critic: 'idle',
    })

    const timersRef = useRef<NodeJS.Timeout[]>([])
    const abortRef = useRef<AbortController | null>(null)

    const clearTimers = useCallback(() => {
        timersRef.current.forEach(clearTimeout)
        timersRef.current = []
    }, [])

    const resetAll = useCallback(() => {
        clearTimers()
        abortRef.current?.abort()
        setStatuses({ writer: 'idle', strategist: 'idle', critic: 'idle' })
        setResult(null)
        setError(null)
        setIsLoading(false)
    }, [clearTimers])

    const simulateStages = useCallback(() => {
        setStatuses({ writer: 'running', strategist: 'idle', critic: 'idle' })

        const schedule = (fn: () => void, delay: number) => {
            const t = setTimeout(fn, delay)
            timersRef.current.push(t)
        }

        schedule(() => {
            setStatuses({ writer: 'done', strategist: 'running', critic: 'idle' })
        }, STAGE_TIMINGS.writer.markDone)

        schedule(() => {
            setStatuses({ writer: 'done', strategist: 'done', critic: 'running' })
        }, STAGE_TIMINGS.strategist.markDone)

        schedule(() => {
            setStatuses({ writer: 'done', strategist: 'done', critic: 'done' })
        }, STAGE_TIMINGS.critic.markDone)
    }, [])

    const handleGenerate = useCallback(async () => {
        if (!topic.trim() || isLoading) return

        resetAll()
        setIsLoading(true)
        setError(null)
        simulateStages()

        abortRef.current = new AbortController()

        try {
            const res = await fetch('/api/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ topic: topic.trim() }),
                signal: abortRef.current.signal,
            })

            const data: GenerateResponse = await res.json()

            if (!data.success) {
                throw new Error(data.error ?? 'Unknown error from server')
            }

            clearTimers()
            setStatuses({ writer: 'done', strategist: 'done', critic: 'done' })

            // ✅ الشكل الصحيح المتوافق مع PipelineResult
            setResult({
                draft: data.draft,
                improved: data.improved,
                critique: data.critique,
                meta: data.meta,
                metrics: data.metrics,
            })

        } catch (err: unknown) {
            if (err instanceof Error && err.name === 'AbortError') return
            clearTimers()
            setStatuses({ writer: 'idle', strategist: 'idle', critic: 'idle' })
            setError(
                err instanceof Error ? err.message : 'Something went wrong.'
            )
        } finally {
            setIsLoading(false)
        }
    }, [topic, isLoading, resetAll, simulateStages, clearTimers])

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                handleGenerate()
            }
        },
        [handleGenerate]
    )

    return (
        <div className="min-h-screen flex flex-col">
            <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-10 space-y-8">

                {/* Input */}
                <div className="bg-white rounded-2xl border border-canvas-200 shadow-card overflow-hidden">
                    <div className="px-5 pt-5 pb-4">
                        <label className="block text-[10px] font-mono text-ink-faint uppercase tracking-widest mb-2.5">
                            Content Topic
                        </label>

                        <textarea
                            value={topic}
                            onChange={e => setTopic(e.target.value)}
                            onKeyDown={handleKeyDown}
                            rows={3}
                            maxLength={500}
                            disabled={isLoading}
                            className="w-full bg-transparent text-ink text-[15px]"
                        />
                    </div>

                    <div className="border-t border-canvas-100 mx-5" />

                    <div className="px-5 py-3.5 flex justify-between items-center">
                        <span className="text-[10px] font-mono text-ink-faint">
                            {topic.length}/500
                        </span>

                        <button
                            onClick={handleGenerate}
                            disabled={!topic.trim() || isLoading}
                            className="px-5 py-2 rounded-xl text-sm font-mono font-semibold bg-gemini text-white disabled:opacity-40"
                        >
                            {isLoading ? 'Agents running…' : 'Run Agents →'}
                        </button>
                    </div>
                </div>

                <AgentTracker statuses={statuses} />

                {error && (
                    <div className="bg-white border border-red-200 rounded-xl p-4 shadow-card">
                        <p className="text-red-600 text-sm font-mono">{error}</p>
                    </div>
                )}

                {result && !isLoading && (
                    <>
                        <ResultTabs result={result} />

                        {result.metrics && (
                            <div className="bg-white border border-canvas-200 rounded-xl p-4 shadow-card mt-6">
                                <h3 className="text-xs font-mono font-semibold text-ink-faint uppercase tracking-wider mb-4">
                                    Pipeline Metrics
                                </h3>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                                    <Metric label="Writer" value={result.metrics.writer.estimatedCost} />
                                    <Metric label="Strategist" value={result.metrics.strategist.estimatedCost} />
                                    <Metric label="Critic" value={result.metrics.critic.estimatedCost} />
                                    <Metric label="Total" value={result.metrics.totalCost} bold />
                                </div>

                                <div className="mt-4 pt-3 border-t border-canvas-100 text-center">
                                    <p className="text-[10px] font-mono text-ink-ghost">
                                        Total Latency: {result.metrics.totalLatencyMs}ms
                                    </p>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </main>
        </div>
    )
}

// ─── Metric Subcomponent ─────────────────────────
function Metric({
    label,
    value,
    bold = false,
}: {
    label: string
    value: number
    bold?: boolean
}) {
    return (
        <div>
            <p className="text-[10px] font-mono text-ink-faint">{label}</p>
            <p className={`text-sm ${bold ? 'font-bold text-gemini' : 'font-semibold'}`}>
                ${value.toFixed(6)}
            </p>
        </div>
    )
}
