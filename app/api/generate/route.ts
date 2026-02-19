import { NextRequest, NextResponse } from 'next/server'
import { runContentPipeline, GEMINI_MODEL } from '@/lib/agents'
import type { GenerateRequest } from '@/types'

// Allow up to 90 seconds — Gemini chains can take time
export const maxDuration = 90
export const runtime = 'nodejs'

export async function POST(req: NextRequest): Promise<NextResponse> {
    // ── 1. Parse Request Body ────────────────────────────────────
    let body: GenerateRequest

    try {
        body = await req.json()
    } catch {
        return NextResponse.json(
            {
                success: false,
                error: 'Request body must be valid JSON.',
                code: 'INVALID_INPUT',
            },
            { status: 400 }
        )
    }

    // ── 2. Validate Input ────────────────────────────────────────
    const topic = typeof body?.topic === 'string' ? body.topic.trim() : ''

    if (!topic || topic.length < 3 || topic.length > 500) {
        return NextResponse.json(
            {
                success: false,
                error: 'Topic must be between 3 and 500 characters.',
                code: 'INVALID_INPUT',
            },
            { status: 400 }
        )
    }

    // ── 3. Check API Key ─────────────────────────────────────────
    if (!process.env.GEMINI_API_KEY) {
        console.error('[API] GEMINI_API_KEY is not set')
        return NextResponse.json(
            {
                success: false,
                error: 'Server configuration error: Gemini API key is missing.',
                code: 'MISSING_KEY',
            },
            { status: 500 }
        )
    }

    // ── 4. Run Full Content Pipeline ─────────────────────────────
    try {
        console.log(`[Pipeline] Running full pipeline for topic: "${topic}"`)

        const result = await runContentPipeline(topic)

        console.log(
            `[Pipeline] Done | Score: ${result.critique.score}/10 | Cost: $${result.metrics.totalCost.toFixed(6)}`
        )

        return NextResponse.json({
            success: true,
            draft: result.pipelineStages.writerDraft,
            improved: result.finalPost,
            critique: result.critique,
            wasRevised: result.wasRevised,
            metrics: result.metrics, // 🔥 هنا الـ cost
            meta: {
                model: GEMINI_MODEL,
            },
        })
    } catch (error: unknown) {
        const message =
            error instanceof Error ? error.message : 'Unknown error'

        console.error('[Pipeline] Error:', message)

        return NextResponse.json(
            {
                success: false,
                error: 'Agent pipeline failed. Please try again.',
                code: 'UNKNOWN',
            },
            { status: 500 }
        )
    }
}

export async function GET(): Promise<NextResponse> {
    return NextResponse.json(
        { error: 'Use POST /api/generate' },
        { status: 405 }
    )
}
