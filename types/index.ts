// ─── Core Domain Types ────────────────────────────────────────────────────────

export interface CritiqueResult {
    score: number         // 1–10
    strengths: string[]
    weaknesses: string[]
    suggestions: string[]
}

// ─── Cost & Metrics Types ─────────────────────────────────────────────────────

export interface AgentMetrics {
    inputTokens: number
    outputTokens: number
    totalTokens: number
    latencyMs: number
    estimatedCost: number
}

export interface PipelineMetrics {
    writer: AgentMetrics
    strategist: AgentMetrics
    critic: AgentMetrics
    totalCost: number
    totalLatencyMs: number
}

// ─── Pipeline Result (Updated) ────────────────────────────────────────────────

export interface PipelineResult {
    draft: string
    improved: string
    critique: CritiqueResult

    meta?: {
        model: string
        timings: {
            writer: number
            strategist: number
            critic: number
            total: number
        }
    }

    metrics?: PipelineMetrics   // ✅ الجديد
}

// ─── API Contract ─────────────────────────────────────────────────────────────

export interface GenerateRequest {
    topic: string
}

export interface GenerateSuccess extends PipelineResult {
    success: true
}

export interface GenerateFailure {
    success: false
    error: string
    code: 'INVALID_INPUT' | 'MISSING_KEY' | 'API_ERROR' | 'PARSE_ERROR' | 'UNKNOWN'
}

export type GenerateResponse = GenerateSuccess | GenerateFailure

// ─── UI State Types ───────────────────────────────────────────────────────────

export type AgentKey = 'writer' | 'strategist' | 'critic'
export type AgentStatus = 'idle' | 'running' | 'done' | 'error'

export type AgentStatuses = Record<AgentKey, AgentStatus>

export type ActiveTab = 'draft' | 'improved' | 'critique'

export interface TabConfig {
    id: ActiveTab
    label: string
    agentLabel: string
    icon: string
}

// ─── Agent Config ─────────────────────────────────────────────────────────────

export interface AgentConfig {
    key: AgentKey
    name: string
    role: string
    color: string
    bgColor: string
    borderColor: string
    icon: string
    step: number
}
