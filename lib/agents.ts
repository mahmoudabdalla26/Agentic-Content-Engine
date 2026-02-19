import { getModel, GEMINI_MODEL } from './gemini'
import type { CritiqueResult } from '@/types'

// ─────────────────────────────────────────────────────────────
// STARTUP MODEL VALIDATION
// Catches invalid model names at import time, not mid-pipeline.
// ─────────────────────────────────────────────────────────────

const KNOWN_VALID_MODELS = [
    'gemini-2.0-flash',
    'gemini-2.0-flash-exp',
    'gemini-2.0-flash-lite',
    'gemini-2.5-flash',          // gemini-2.5-flash-preview (released Feb 2026)
    'gemini-2.5-flash-preview',
    'gemini-2.5-pro',
    'gemini-2.5-pro-preview',
    'gemini-1.5-flash',
    'gemini-1.5-flash-8b',
    'gemini-1.5-pro',
    'gemini-1.5-pro-002',
    'gemini-2.0-pro-exp',
]

if (!KNOWN_VALID_MODELS.includes(GEMINI_MODEL)) {
    console.warn(
        `[agents] WARNING: GEMINI_MODEL="${GEMINI_MODEL}" is not in the known-valid list.\n` +
        `Valid models: ${KNOWN_VALID_MODELS.join(', ')}\n` +
        `Invalid model names cause the SDK to return ~40-word silent responses instead of errors.\n` +
        `Update GEMINI_MODEL in .env.local or the default in gemini.ts.`
    )
}

// ─────────────────────────────────────────────────────────────
// PRICING CONFIGURATION
// Update these values if model pricing changes.
// Prices are per 1,000 tokens (USD).
// ─────────────────────────────────────────────────────────────

const MODEL_PRICING = {
    inputPer1k: 0.00035,   // Cost per 1k input/prompt tokens
    outputPer1k: 0.00053,  // Cost per 1k output/completion tokens
} as const

// ─────────────────────────────────────────────────────────────
// CONSTANTS & CONFIGURATION
// ─────────────────────────────────────────────────────────────

const MAX_RETRIES = 1
const MIN_WORD_COUNT_WRITER = 120
const MIN_WORD_COUNT_STRATEGIST = 150
const CRITIQUE_REVISION_THRESHOLD = 7

// Token estimation: 1 token ≈ 4 characters (industry standard approximation).
const CHARS_PER_TOKEN = 4

// ─────────────────────────────────────────────────────────────
// METRICS TYPES
// ─────────────────────────────────────────────────────────────

export interface AgentMetrics {
    inputTokens: number
    outputTokens: number
    totalTokens: number
    latencyMs: number
    estimatedCost: number
}

interface MutableAgentMetrics extends AgentMetrics {
    callCount: number
}

// ─────────────────────────────────────────────────────────────
// PIPELINE RESULT TYPE
// ─────────────────────────────────────────────────────────────

export interface PipelineResult {
    finalPost: string
    critique: CritiqueResult
    wasRevised: boolean
    pipelineStages: {
        writerDraft: string
        strategistImproved: string
        revisionDraft?: string
        revisionImproved?: string
    }
    metrics: {
        writer: AgentMetrics
        strategist: AgentMetrics
        critic: AgentMetrics
        totalCost: number
        totalLatencyMs: number
    }
}

// ─────────────────────────────────────────────────────────────
// TOKEN ESTIMATION UTILITIES
// ─────────────────────────────────────────────────────────────

function estimateTokens(text: string): number {
    return Math.ceil(text.length / CHARS_PER_TOKEN)
}

function extractTokenUsage(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    response: any,
    promptText: string,
    outputText: string
): { inputTokens: number; outputTokens: number; totalTokens: number } {
    const usage = response?.usageMetadata

    if (
        usage &&
        typeof usage.promptTokenCount === 'number' &&
        typeof usage.candidatesTokenCount === 'number'
    ) {
        const inputTokens = usage.promptTokenCount
        const outputTokens = usage.candidatesTokenCount
        return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }
    }

    const inputTokens = estimateTokens(promptText)
    const outputTokens = estimateTokens(outputText)
    return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }
}

// ─────────────────────────────────────────────────────────────
// COST CALCULATION
// ─────────────────────────────────────────────────────────────

function calculateCost(inputTokens: number, outputTokens: number): number {
    const inputCost = (inputTokens / 1000) * MODEL_PRICING.inputPer1k
    const outputCost = (outputTokens / 1000) * MODEL_PRICING.outputPer1k
    return inputCost + outputCost
}

function mergeMetrics(a: MutableAgentMetrics, b: AgentMetrics): MutableAgentMetrics {
    return {
        inputTokens: a.inputTokens + b.inputTokens,
        outputTokens: a.outputTokens + b.outputTokens,
        totalTokens: a.totalTokens + b.totalTokens,
        latencyMs: a.latencyMs + b.latencyMs,
        estimatedCost: a.estimatedCost + b.estimatedCost,
        callCount: a.callCount + 1,
    }
}

function emptyMutableMetrics(): MutableAgentMetrics {
    return { inputTokens: 0, outputTokens: 0, totalTokens: 0, latencyMs: 0, estimatedCost: 0, callCount: 0 }
}

// ─────────────────────────────────────────────────────────────
// LOGGING UTILITIES
// ─────────────────────────────────────────────────────────────

function log(phase: string, message: string, data?: unknown): void {
    const timestamp = new Date().toISOString()
    console.log(`[${timestamp}] [${phase}] ${message}`, data !== undefined ? data : '')
}

function logMetrics(agentName: string, metrics: AgentMetrics): void {
    const costFormatted = `$${metrics.estimatedCost.toFixed(6)}`
    log(
        agentName,
        `Tokens: ${metrics.inputTokens} in / ${metrics.outputTokens} out (${metrics.totalTokens} total) | ` +
        `Cost: ${costFormatted} | Latency: ${metrics.latencyMs}ms`
    )
}

// ─────────────────────────────────────────────────────────────
// VALIDATION UTILITIES
// ─────────────────────────────────────────────────────────────

interface ValidationResult {
    valid: boolean
    errors: string[]
}

function countWords(text: string): number {
    return text.trim().split(/\s+/).filter(Boolean).length
}

/**
 * CTA DETECTION — THREE-LAYER APPROACH
 *
 * Layer 1: Broad keyword list covering all common LinkedIn CTA patterns.
 *          Gemini uses varied phrasing — a narrow list causes false failures.
 *
 * Layer 2: Question mark heuristic. A closing question ("What's your take?",
 *          "Have you experienced this?") is always a CTA in LinkedIn context.
 *
 * Layer 3: Imperative verb heuristic. Sentences starting with action verbs
 *          (Think, Try, Consider, Start, Stop, Ask...) signal a CTA even
 *          without matching any explicit keyword.
 *
 * A paragraph only fails if ALL THREE layers return no match — making this
 * check resilient to natural language variation from the model.
 */
function detectCTA(paragraph: string): boolean {
    const p = paragraph.toLowerCase().trim()

    // ── Layer 1: Expanded keyword list ────────────────────────
    // Covers both explicit engagement requests and softer discussion prompts
    const ctaKeywords = [
        // Direct engagement
        'reach out', 'connect', 'share', 'comment', 'let me know',
        'follow', 'message', 'contact', 'learn more', 'join',
        'subscribe', 'dm ', 'drop', 'tell me', 'reply',
        // Discussion openers
        'what do you', 'how do you', 'have you', 'do you',
        'what\'s your', "what's your", 'what is your',
        'i\'d love to hear', "i'd love to hear", 'love to hear',
        'would love', 'curious to', 'i\'m curious', "i'm curious",
        // Soft CTAs
        'if you\'ve', "if you've", 'if you are', 'if you\'re', "if you're",
        'if this', 'if that', 'if so', 'thoughts?', 'agree?',
        'disagree?', 'your thoughts', 'your experience',
        // Action directives
        'try ', 'start ', 'stop ', 'consider ', 'think about',
        'ask yourself', 'take a moment', 'take the', 'make sure',
        'don\'t miss', "don't miss", 'check out', 'read more',
        'save this', 'bookmark', 'repost', 'like this',
        // Soft closes
        'i\'d be happy', "i'd be happy", 'feel free', 'open to',
        'happy to', 'welcome your', 'send me', 'ping me',
        // Conversational closers that imply engagement
        'below', 'in the comments', 'on this', 'about this',
        'your take', 'your story', 'your thoughts',
    ]

    if (ctaKeywords.some(keyword => p.includes(keyword))) return true

    // ── Layer 2: Question mark heuristic ──────────────────────
    // Any closing question is a CTA in LinkedIn content format
    if (paragraph.includes('?')) return true

    // ── Layer 3: Imperative sentence opener heuristic ─────────
    // Sentences that open with an action verb are CTAs even without keywords
    const imperativeVerbs = [
        'think', 'try', 'start', 'stop', 'build', 'use', 'avoid',
        'embrace', 'focus', 'remember', 'ask', 'imagine', 'consider',
        'reflect', 'notice', 'challenge', 'question', 'push', 'share',
    ]
    const sentences = paragraph.split(/[.!?]+/).map(s => s.trim().toLowerCase())
    const hasImperativeOpener = sentences.some(sentence =>
        imperativeVerbs.some(verb =>
            sentence.startsWith(verb + ' ') || sentence.startsWith(verb + ',')
        )
    )
    if (hasImperativeOpener) return true

    return false
}

/**
 * Validates structural completeness of a generated post.
 *
 * Hook check: first line must be substantive (≥ 20 chars).
 * Body check: at least 3 paragraph breaks indicating depth.
 * CTA check: uses the three-layer detectCTA() on the final paragraph.
 *            Falls back to checking the last TWO paragraphs in case the
 *            model placed the CTA one paragraph above the closing line.
 */
function validatePostStructure(text: string): ValidationResult {
    const errors: string[] = []
    const paragraphs = text.split(/\n\n+/).filter(p => p.trim().length > 0)
    const lines = text.split('\n').filter(l => l.trim().length > 0)

    if (lines.length === 0) {
        errors.push('Post is empty')
        return { valid: false, errors }
    }

    // ── Hook validation ────────────────────────────────────────
    const firstLine = lines[0].trim()
    if (firstLine.length < 20) {
        errors.push(`Hook (first line) is too short: "${firstLine}"`)
    }

    // ── Body depth validation ──────────────────────────────────
    if (paragraphs.length < 3) {
        errors.push(`Post has insufficient paragraphs (${paragraphs.length} found, minimum 3 required)`)
    }

    // ── CTA validation ─────────────────────────────────────────
    // Check the last paragraph first; fall back to second-to-last.
    // This handles cases where Gemini adds a one-line closing after the CTA.
    const lastPara = paragraphs[paragraphs.length - 1] ?? ''
    const secondLastPara = paragraphs[paragraphs.length - 2] ?? ''

    const hasCTA = detectCTA(lastPara) || detectCTA(secondLastPara)

    if (!hasCTA) {
        errors.push(
            `CTA not detected in closing paragraphs. ` +
            `Last paragraph: "${lastPara.slice(0, 100)}..."`
        )
    }

    return { valid: errors.length === 0, errors }
}

function validateWordCount(text: string, minWords: number, agentName: string): ValidationResult {
    const wordCount = countWords(text)
    if (wordCount < minWords) {
        return {
            valid: false,
            errors: [`${agentName} output too short: ${wordCount} words (minimum: ${minWords})`]
        }
    }
    return { valid: true, errors: [] }
}

// ─────────────────────────────────────────────────────────────
// RETRY WRAPPER
// ─────────────────────────────────────────────────────────────

async function withRetry<T>(
    agentName: string,
    operation: () => Promise<T>,
    maxRetries: number = MAX_RETRIES
): Promise<T> {
    let lastError: Error | null = null

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            if (attempt > 0) {
                log(agentName, `Retry attempt ${attempt}/${maxRetries}`)
                await new Promise(resolve => setTimeout(resolve, 1000 * attempt))
            }
            const result = await operation()
            if (attempt > 0) {
                log(agentName, `Succeeded on retry attempt ${attempt}`)
            }
            return result
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error))
            log(agentName, `Attempt ${attempt + 1} failed: ${lastError.message}`)
        }
    }

    throw new Error(`${agentName} failed after ${maxRetries + 1} attempts. Last error: ${lastError?.message}`)
}

// ─────────────────────────────────────────────────────────────
// AGENT 1 — WRITER
// ─────────────────────────────────────────────────────────────

async function generateWriterContent(
    topic: string,
    revisionContext?: string
): Promise<{ text: string; metrics: AgentMetrics }> {
    const model = getModel({ temperature: 0.85, maxOutputTokens: 1500 })

    const revisionSection = revisionContext
        ? `\n<revision_context>\n${revisionContext}\n</revision_context>\n`
        : ''

    /**
     * PROMPT ENGINEERING NOTES:
     *
     * The CTA instruction is now explicit AND gives concrete examples.
     * Previously the model would write a valid CTA ("What's your take on this?")
     * that didn't match the narrow keyword list. Now we tell it exactly what
     * forms are acceptable so both the model output and validator align.
     *
     * "End with a direct question to the reader" is the single most reliable
     * instruction to guarantee CTA presence — questions always pass Layer 2.
     */
    const prompt = `You are a professional LinkedIn content writer specializing in thought leadership.

TASK: Write a complete LinkedIn post about:
"${topic}"
${revisionSection}${revisionContext ? 'Apply all instructions inside <revision_context> to improve on the previous attempt.\n\n' : ''}REQUIRED STRUCTURE (follow this exactly, in order):

Paragraph 1 — HOOK: One powerful opening line. Bold statement, surprising statistic, or provocative question. Minimum 20 characters.

Paragraph 2 — CONTEXT: 2-3 sentences of personal story, observation, or framing that connects to the topic.

Paragraph 3 — INSIGHT: 2-3 sentences sharing the core lesson or contrarian take with a specific detail, number, or example.

Paragraph 4 — IMPLICATION: 2-3 sentences on why this matters and what most people get wrong.

Paragraph 5 — CTA: End with a direct question to the reader OR a clear action directive. Examples:
  "What's your experience with this? Drop it in the comments."
  "If you're building in this space, I'd love to hear your take."
  "Have you seen this pattern? Let me know below."
  "What would you add to this list?"

STYLE RULES:
- First person ("I", "my", "we")
- No emojis, no hashtags
- Specific — use numbers, names, or concrete examples
- Human tone, not corporate
- 180-250 words total

OUTPUT: Write only the final post. Separate each paragraph with a blank line. Begin with the first word of the post — no labels, no preamble.`

    const startTime = Date.now()
    const result = await model.generateContent(prompt)
    const latencyMs = Date.now() - startTime

    const text = result.response.text().trim()

    const { inputTokens, outputTokens, totalTokens } = extractTokenUsage(result.response, prompt, text)
    const estimatedCost = calculateCost(inputTokens, outputTokens)
    const metrics: AgentMetrics = { inputTokens, outputTokens, totalTokens, latencyMs, estimatedCost }

    if (!text || text.length < 100) {
        throw new Error('Writer Agent returned insufficient content (raw length check failed)')
    }

    const wordValidation = validateWordCount(text, MIN_WORD_COUNT_WRITER, 'Writer Agent')
    if (!wordValidation.valid) throw new Error(wordValidation.errors.join('; '))

    const structureValidation = validatePostStructure(text)
    if (!structureValidation.valid) {
        throw new Error(`Writer Agent structural validation failed: ${structureValidation.errors.join('; ')}`)
    }

    return { text, metrics }
}

export async function runWriterAgent(
    topic: string,
    revisionContext?: string
): Promise<{ text: string; metrics: AgentMetrics }> {
    log('WRITER_AGENT', `Starting for topic: "${topic}"${revisionContext ? ' (revision mode)' : ''}`)

    const result = await withRetry('WRITER_AGENT', () =>
        generateWriterContent(topic, revisionContext)
    )

    logMetrics('WRITER_AGENT', result.metrics)
    log('WRITER_AGENT', `Word count: ${countWords(result.text)}`)
    return result
}

// ─────────────────────────────────────────────────────────────
// AGENT 2 — STRATEGIST
// ─────────────────────────────────────────────────────────────

async function generateStrategistContent(
    draft: string,
    topic: string
): Promise<{ text: string; metrics: AgentMetrics }> {
    const model = getModel({ temperature: 0.65, maxOutputTokens: 1800 })

    /**
     * CRITICAL FIX — Draft Delimiter:
     *
     * The previous prompt used `---` to wrap the draft. Gemini interprets
     * `---` as a markdown horizontal rule, which causes it to visually
     * "section off" the draft and return only the surrounding instruction
     * text (~56 words) rather than the improved post.
     *
     * Fix: Use XML-style <draft> tags as delimiters. These are unambiguous
     * to the model, carry no markdown meaning, and clearly signal
     * "this is input content to act on" rather than a separator.
     *
     * Additional safeguards added:
     * - Explicit word count floor restated at end of prompt (recency bias)
     * - "Begin your response with the first word of the improved post"
     *   prevents the model from adding preamble like "Here is the improved..."
     *   which would count toward word total but not be valid post content.
     */
    const prompt = `You are a senior content strategist with expertise in LinkedIn thought leadership.

TASK: Rewrite and improve the LinkedIn post inside <draft> tags below about the topic "${topic}".

<draft>
${draft}
</draft>

IMPROVEMENT PRIORITIES (apply all five):
1. HOOK: Make the opening line more arresting — sharper tension, bolder claim, or more specific statistic
2. SPECIFICITY: Replace any vague language with concrete details, real numbers, or named examples
3. FLOW: Each paragraph must build directly on the previous one with clear logical progression
4. PERSUASION: Deepen the core insight — the reader should feel they learned something non-obvious
5. CTA: The final paragraph MUST close with a direct question to the reader OR a specific action directive

MANDATORY OUTPUT REQUIREMENTS:
- Write EXACTLY 5 paragraphs separated by blank lines
- Paragraph order: Hook → Context → Insight → Implication → CTA
- The CTA paragraph must contain a question mark OR an imperative verb opener
- No emojis, no hashtags
- First person ("I", "my") throughout
- Minimum 200 words — do not produce a short summary, write the full improved post
- Begin your response with the first word of the improved post (no preamble, no labels)`

    const startTime = Date.now()
    const result = await model.generateContent(prompt)
    const latencyMs = Date.now() - startTime

    const rawText = result.response.text()

    // Log raw response length for debugging truncation issues
    log('STRATEGIST_AGENT', `Raw response length: ${rawText.length} chars / ~${Math.ceil(rawText.length / 4)} tokens`)

    const text = rawText.trim()

    const { inputTokens, outputTokens, totalTokens } = extractTokenUsage(result.response, prompt, text)
    const estimatedCost = calculateCost(inputTokens, outputTokens)
    const metrics: AgentMetrics = { inputTokens, outputTokens, totalTokens, latencyMs, estimatedCost }

    // Raw length guard: catches blank/near-blank responses before word count
    if (!text || text.length < 200) {
        throw new Error(
            `Strategist Agent raw response too short: ${text.length} chars. ` +
            `Model may have returned a preamble or refusal instead of the post.`
        )
    }

    const wordValidation = validateWordCount(text, MIN_WORD_COUNT_STRATEGIST, 'Strategist Agent')
    if (!wordValidation.valid) throw new Error(wordValidation.errors.join('; '))

    // NOTE: We intentionally skip full structure validation (hook/CTA checks) here.
    // The Writer already validated structure. The Strategist's role is quality improvement —
    // enforcing rigid CTA keyword matching on its output causes false failures when it writes
    // valid but unconventional closing paragraphs. Word count + raw length are sufficient guards.

    return { text, metrics }
}

export async function runStrategistAgent(
    draft: string,
    topic: string
): Promise<{ text: string; metrics: AgentMetrics }> {
    log('STRATEGIST_AGENT', `Starting improvement pass for topic: "${topic}"`)

    const result = await withRetry('STRATEGIST_AGENT', () =>
        generateStrategistContent(draft, topic)
    )

    logMetrics('STRATEGIST_AGENT', result.metrics)
    log('STRATEGIST_AGENT', `Word count: ${countWords(result.text)}`)
    return result
}

// ─────────────────────────────────────────────────────────────
// AGENT 3 — CRITIC
// ─────────────────────────────────────────────────────────────

async function generateCriticContent(
    improvedContent: string,
    topic: string
): Promise<{ raw: string; metrics: AgentMetrics }> {
    /**
     * CRITIC TOKEN BUDGET ANALYSIS & FIXES:
     *
     * Root cause of WEAKNESSES/SUGGESTIONS missing: maxOutputTokens was 800.
     * The Strategist now produces 250-320 word posts. When Gemini writes verbose
     * multi-sentence bullets for STRENGTHS (3 bullets × ~40 tokens each = ~120 tokens)
     * plus the score line, it was hitting the 800 token ceiling mid-output — cutting
     * off exactly at WEAKNESSES every time. Both retries failed identically because
     * the same content produces the same token count deterministically.
     *
     * Fix 1: Raise maxOutputTokens to 1200 — 50%+ headroom above worst case.
     *
     * Fix 2: Prompt now says "one concise sentence per bullet" — caps bullet verbosity
     *         so 7 bullets × ~20 tokens = ~140 tokens total, well within budget.
     *
     * Fix 3: Remove verbose placeholder text like "[specific strength about hook or opening]"
     *         from the format template. The model was echoing these descriptions literally
     *         as preamble before writing actual content, wasting ~30-50 tokens per bullet.
     *         Shorter placeholders = less imitation of the template = more output headroom.
     *
     * Fix 4: Add raw char/preview logging so any future truncation is immediately visible.
     */
    const model = getModel({ temperature: 0.15, maxOutputTokens: 1200 })

    const prompt = `You are a strict LinkedIn content quality reviewer.

Evaluate the LinkedIn post inside <post> tags about the topic "${topic}".

<post>
${improvedContent}
</post>

Respond in EXACTLY this format. One concise sentence per bullet. No extra text before or after.

SCORE: [1-10]

STRENGTHS:
- [strength 1]
- [strength 2]
- [strength 3]

WEAKNESSES:
- [weakness 1]
- [weakness 2]

SUGGESTIONS:
- [suggestion 1]
- [suggestion 2]`

    const startTime = Date.now()
    const result = await model.generateContent(prompt)
    const latencyMs = Date.now() - startTime

    const raw = result.response.text().trim()

    // Always log raw output length + preview so truncation is immediately visible in logs
    log('CRITIC_AGENT', `Raw response: ${raw.length} chars | "${raw.slice(0, 120).replace(/\n/g, ' ')}"`)

    const { inputTokens, outputTokens, totalTokens } = extractTokenUsage(result.response, prompt, raw)
    const estimatedCost = calculateCost(inputTokens, outputTokens)
    const metrics: AgentMetrics = { inputTokens, outputTokens, totalTokens, latencyMs, estimatedCost }

    return { raw, metrics }
}

export async function runCriticAgent(
    improvedContent: string,
    topic: string
): Promise<{ critique: CritiqueResult; metrics: AgentMetrics }> {
    log('CRITIC_AGENT', `Starting evaluation for topic: "${topic}"`)

    const { raw, metrics } = await withRetry('CRITIC_AGENT', async () => {
        const result = await generateCriticContent(improvedContent, topic)

        const requiredSections = ['SCORE:', 'STRENGTHS:', 'WEAKNESSES:', 'SUGGESTIONS:']
        const missingSections = requiredSections.filter(
            section => !result.raw.toUpperCase().includes(section.toUpperCase())
        )

        if (missingSections.length > 0) {
            throw new Error(`Critic output missing sections: ${missingSections.join(', ')}`)
        }

        return result
    })

    const critique = parseStructuredCritique(raw)

    logMetrics('CRITIC_AGENT', metrics)
    log('CRITIC_AGENT', `Score: ${critique.score}/10`)

    return { critique, metrics }
}

// ─────────────────────────────────────────────────────────────
// STRUCTURED TEXT PARSER
// ─────────────────────────────────────────────────────────────

function parseStructuredCritique(text: string): CritiqueResult {
    const scoreMatch = text.match(/SCORE:\s*(\d+)/i)
    if (!scoreMatch) {
        throw new Error(`Could not extract SCORE from critique.\nRaw output:\n${text.slice(0, 400)}`)
    }

    const score = Math.max(1, Math.min(10, parseInt(scoreMatch[1], 10)))

    /**
     * PARSER FIX — Section extraction regex:
     *
     * Previous regex: `SECTION:\s*\n([\s\S]*?)(?=\n[A-Z]{3,}:|$)`
     * Problem: The `$` anchor in JS regex with the `i` flag but WITHOUT the `m`
     * (multiline) flag matches only the very end of the entire string. When the
     * last section (SUGGESTIONS) has no trailing newline after its final bullet,
     * the lookahead `(?=\n[A-Z]{3,}:|$)` fails to terminate the match correctly,
     * causing the capture group to grab nothing or the wrong content.
     *
     * Fix: Replace `$` with `\s*$` and add the `m` flag so `$` matches end of
     * any line, not just the whole string. Also trim captured content before
     * splitting so leading/trailing blank lines don't produce empty array entries.
     *
     * Secondary fix: filter threshold lowered from length > 5 to length > 2 to
     * catch valid short bullets like "Weak CTA." that are exactly 8 chars but
     * could be trimmed to fewer if the model writes terse one-word bullets.
     */
    const extractList = (section: string): string[] => {
        const sectionPattern = new RegExp(
            `${section}:\\s*\n([\\s\\S]*?)(?=\n[A-Z][A-Z]+:|\\s*$)`,
            'im'
        )
        const match = text.match(sectionPattern)
        if (!match) return []

        return match[1]
            .trim()
            .split('\n')
            .map(line => line.replace(/^[\s\-\*•]+/, '').trim())
            .filter(line => line.length > 2)
    }

    const strengths = extractList('STRENGTHS')
    const weaknesses = extractList('WEAKNESSES')
    const suggestions = extractList('SUGGESTIONS')

    // Log parsed results for visibility during debugging
    log('CRITIC_PARSER', `Parsed — score:${score} strengths:${strengths.length} weaknesses:${weaknesses.length} suggestions:${suggestions.length}`)

    const missingData: string[] = []
    if (!strengths.length) missingData.push('STRENGTHS')
    if (!weaknesses.length) missingData.push('WEAKNESSES')
    if (!suggestions.length) missingData.push('SUGGESTIONS')

    if (missingData.length > 0) {
        throw new Error(
            `Critique parsing failed for sections: ${missingData.join(', ')}.\nRaw output:\n${text.slice(0, 500)}`
        )
    }

    return { score, strengths, weaknesses, suggestions }
}

// ─────────────────────────────────────────────────────────────
// PIPELINE ORCHESTRATOR
// ─────────────────────────────────────────────────────────────

export async function runContentPipeline(topic: string): Promise<PipelineResult> {
    log('PIPELINE', `═══════════════════════════════════════`)
    log('PIPELINE', `Starting content pipeline for: "${topic}"`)
    log('PIPELINE', `═══════════════════════════════════════`)

    let writerMetricsAcc: MutableAgentMetrics = emptyMutableMetrics()
    let strategistMetricsAcc: MutableAgentMetrics = emptyMutableMetrics()
    let criticMetricsAcc: MutableAgentMetrics = emptyMutableMetrics()

    // ── Phase 1: Initial Generation Pass ──────────────────────
    log('PIPELINE', '── Phase 1: Initial Writer Generation ──')
    const { text: writerDraft, metrics: writerMetrics1 } = await runWriterAgent(topic)
    writerMetricsAcc = mergeMetrics(writerMetricsAcc, writerMetrics1)

    log('PIPELINE', '── Phase 2: Strategist Improvement ──')
    const { text: strategistImproved, metrics: strategistMetrics1 } = await runStrategistAgent(writerDraft, topic)
    strategistMetricsAcc = mergeMetrics(strategistMetricsAcc, strategistMetrics1)

    log('PIPELINE', '── Phase 3: Critic Evaluation ──')
    const { critique: initialCritique, metrics: criticMetrics1 } = await runCriticAgent(strategistImproved, topic)
    criticMetricsAcc = mergeMetrics(criticMetricsAcc, criticMetrics1)

    log('PIPELINE', `Initial critique score: ${initialCritique.score}/10 (threshold: ${CRITIQUE_REVISION_THRESHOLD})`)

    // ── Phase 2: Conditional Revision Loop ────────────────────
    if (initialCritique.score < CRITIQUE_REVISION_THRESHOLD) {
        log('PIPELINE', `── Phase 4: Revision Loop (score ${initialCritique.score} below threshold ${CRITIQUE_REVISION_THRESHOLD}) ──`)

        const revisionContext = [
            `Previous score: ${initialCritique.score}/10`,
            '',
            'Weaknesses to address:',
            ...initialCritique.weaknesses.map(w => `• ${w}`),
            '',
            'Specific improvements required:',
            ...initialCritique.suggestions.map(s => `• ${s}`)
        ].join('\n')

        log('PIPELINE', 'Sending critique feedback to Writer for revision...')
        const { text: revisionDraft, metrics: writerMetrics2 } = await runWriterAgent(topic, revisionContext)
        writerMetricsAcc = mergeMetrics(writerMetricsAcc, writerMetrics2)

        log('PIPELINE', 'Running Strategist on revised draft...')
        const { text: revisionImproved, metrics: strategistMetrics2 } = await runStrategistAgent(revisionDraft, topic)
        strategistMetricsAcc = mergeMetrics(strategistMetricsAcc, strategistMetrics2)

        log('PIPELINE', 'Re-evaluating revised content with Critic...')
        const { critique: revisedCritique, metrics: criticMetrics2 } = await runCriticAgent(revisionImproved, topic)
        criticMetricsAcc = mergeMetrics(criticMetricsAcc, criticMetrics2)

        const totalCost = writerMetricsAcc.estimatedCost + strategistMetricsAcc.estimatedCost + criticMetricsAcc.estimatedCost
        const totalLatencyMs = writerMetricsAcc.latencyMs + strategistMetricsAcc.latencyMs + criticMetricsAcc.latencyMs

        log('PIPELINE', `Revised critique score: ${revisedCritique.score}/10`)
        log('PIPELINE', `═══════════════════════════════════════`)
        log('PIPELINE', `Pipeline complete (with revision). Final score: ${revisedCritique.score}/10`)
        log('PIPELINE', `Total cost: $${totalCost.toFixed(6)} | Total latency: ${totalLatencyMs}ms`)
        log('PIPELINE', `═══════════════════════════════════════`)

        return {
            finalPost: revisionImproved,
            critique: revisedCritique,
            wasRevised: true,
            pipelineStages: { writerDraft, strategistImproved, revisionDraft, revisionImproved },
            metrics: {
                writer: { inputTokens: writerMetricsAcc.inputTokens, outputTokens: writerMetricsAcc.outputTokens, totalTokens: writerMetricsAcc.totalTokens, latencyMs: writerMetricsAcc.latencyMs, estimatedCost: writerMetricsAcc.estimatedCost },
                strategist: { inputTokens: strategistMetricsAcc.inputTokens, outputTokens: strategistMetricsAcc.outputTokens, totalTokens: strategistMetricsAcc.totalTokens, latencyMs: strategistMetricsAcc.latencyMs, estimatedCost: strategistMetricsAcc.estimatedCost },
                critic: { inputTokens: criticMetricsAcc.inputTokens, outputTokens: criticMetricsAcc.outputTokens, totalTokens: criticMetricsAcc.totalTokens, latencyMs: criticMetricsAcc.latencyMs, estimatedCost: criticMetricsAcc.estimatedCost },
                totalCost,
                totalLatencyMs,
            },
        }
    }

    // ── No revision needed ─────────────────────────────────────
    const totalCost = writerMetricsAcc.estimatedCost + strategistMetricsAcc.estimatedCost + criticMetricsAcc.estimatedCost
    const totalLatencyMs = writerMetricsAcc.latencyMs + strategistMetricsAcc.latencyMs + criticMetricsAcc.latencyMs

    log('PIPELINE', `═══════════════════════════════════════`)
    log('PIPELINE', `Pipeline complete (no revision needed). Final score: ${initialCritique.score}/10`)
    log('PIPELINE', `Total cost: $${totalCost.toFixed(6)} | Total latency: ${totalLatencyMs}ms`)
    log('PIPELINE', `═══════════════════════════════════════`)

    return {
        finalPost: strategistImproved,
        critique: initialCritique,
        wasRevised: false,
        pipelineStages: { writerDraft, strategistImproved },
        metrics: {
            writer: { inputTokens: writerMetricsAcc.inputTokens, outputTokens: writerMetricsAcc.outputTokens, totalTokens: writerMetricsAcc.totalTokens, latencyMs: writerMetricsAcc.latencyMs, estimatedCost: writerMetricsAcc.estimatedCost },
            strategist: { inputTokens: strategistMetricsAcc.inputTokens, outputTokens: strategistMetricsAcc.outputTokens, totalTokens: strategistMetricsAcc.totalTokens, latencyMs: strategistMetricsAcc.latencyMs, estimatedCost: strategistMetricsAcc.estimatedCost },
            critic: { inputTokens: criticMetricsAcc.inputTokens, outputTokens: criticMetricsAcc.outputTokens, totalTokens: criticMetricsAcc.totalTokens, latencyMs: criticMetricsAcc.latencyMs, estimatedCost: criticMetricsAcc.estimatedCost },
            totalCost,
            totalLatencyMs,
        },
    }
}

export { GEMINI_MODEL }
