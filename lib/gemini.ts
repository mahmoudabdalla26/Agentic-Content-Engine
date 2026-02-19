import { GoogleGenerativeAI, GenerativeModel } from '@google/generative-ai'

// ─── Validate API Key at module load ─────────────────────────────────────────
if (!process.env.GEMINI_API_KEY) {
  throw new Error(
    '[Gemini] Missing GEMINI_API_KEY environment variable.\n' +
    'Copy .env.local.example → .env.local and add your key from:\n' +
    'https://aistudio.google.com/app/apikey'
  )
}

// ─── Client Singleton ─────────────────────────────────────────────────────────
const client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)

/**
 * VALID MODEL NAMES (as of Feb 2026):
 *   gemini-2.0-flash      ← recommended (fastest, best output quality)
 *   gemini-2.0-flash-exp  ← experimental variant
 *   gemini-1.5-flash      ← stable fallback
 *   gemini-1.5-pro        ← highest quality, slower & more expensive
 *
 * ❌ 'gemini-2.5-flash' does NOT exist in the SDK.
 *    Invalid model names cause the SDK to return near-empty responses (~40 words)
 *    silently instead of throwing an error — exactly the "output too short: 41 words"
 *    failure seen in logs. Always verify model names against the SDK release notes.
 */
/**
 * Model priority: .env.local GEMINI_MODEL value takes precedence.
 * Default fallback is gemini-2.0-flash (stable, widely available).
 * gemini-2.5-flash is also valid if set in .env.local.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash'

// ─── Model Factory ────────────────────────────────────────────────────────────
// Returns a configured GenerativeModel instance.
// Each agent call gets its own instance to allow different generation configs.

export function getModel(options?: {
  temperature?: number
  maxOutputTokens?: number
}): GenerativeModel {
  return client.getGenerativeModel({
    model: GEMINI_MODEL,
    generationConfig: {
      temperature: options?.temperature ?? 0.7,
      // Default raised from 800 → 2048 so agents without explicit maxOutputTokens
      // never hit a silent truncation floor.
      maxOutputTokens: options?.maxOutputTokens ?? 2048,
      candidateCount: 1,
    },
  })
}

export default client
