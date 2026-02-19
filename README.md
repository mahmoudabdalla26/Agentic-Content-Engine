# Gemini Content Lab

A production-ready **Multi-Agent AI Pipeline** for LinkedIn content — built with Next.js 14, TypeScript, Tailwind CSS, and the **Google Gemini API**.

Three specialized Gemini agents run sequentially:

```
Topic Input → [Writer Agent] → [Strategist Agent] → [Critic Agent] → Structured Output
```

---

## Architecture

```
gemini-content-lab/
├── app/
│   ├── api/
│   │   └── generate/
│   │       └── route.ts        ← POST endpoint — orchestrates all 3 agents
│   ├── globals.css             ← Fonts + design tokens (editorial warm theme)
│   ├── layout.tsx              ← Root layout + metadata
│   └── page.tsx                ← Main UI with full state machine
│
├── components/
│   ├── AgentTracker.tsx        ← Live pipeline status (idle/running/done per agent)
│   ├── ResultTabs.tsx          ← Draft / Improved / Critique tab switcher
│   └── ScoreArc.tsx            ← Animated SVG arc score display (1–10)
│
├── lib/
│   ├── gemini.ts               ← GoogleGenerativeAI singleton + model factory
│   └── agents.ts               ← Writer, Strategist, Critic — modular agent functions
│                                  Includes 4-strategy JSON parser + runtime validator
│
├── types/
│   └── index.ts                ← All TypeScript interfaces (domain + API + UI)
│
├── .env.local.example          ← Environment variable template
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

---

## Agent Design

### Writer Agent (`lib/agents.ts → runWriterAgent`)
- **Model config:** temperature 0.85, max 700 tokens
- **Task:** Generate hook + body + CTA LinkedIn post
- **Prompt style:** Persona + explicit structure rules + output-only instruction

### Strategist Agent (`runStrategistAgent`)
- **Model config:** temperature 0.7, max 800 tokens
- **Task:** Sharpen hook, improve clarity, add specificity, strengthen CTA
- **Input:** Draft from Writer
- **Prompt style:** Numbered objectives, voice preservation constraint

### Critic Agent (`runCriticAgent`)
- **Model config:** temperature 0.3, max 600 tokens
- **Task:** Return structured JSON critique with score, strengths, weaknesses, suggestions
- **Input:** Improved post from Strategist
- **JSON enforcement:** 
  1. Strict prompt instructions (no markdown blocks, exact schema)
  2. 4-strategy extraction fallback chain
  3. Runtime shape validator with typed field checking

---

## Critic JSON — Robustness Strategy

The Critic Agent uses a 4-strategy parsing pipeline to handle any Gemini output variation:

```
Strategy 1: Direct JSON.parse()              → ideal, model followed instructions
Strategy 2: Strip ```json ... ``` fences     → common Gemini formatting habit  
Strategy 3: Balanced brace extraction        → JSON embedded in prose
Strategy 4: Sanitize trailing commas         → minor JSON formatting issues
```

If all 4 fail, a descriptive error is thrown with the raw output for debugging.

After parsing, a runtime validator checks every field type and array length.

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.local.example .env.local
```

Edit `.env.local`:

```env
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash
```

Get your free Gemini API key at: **https://aistudio.google.com/app/apikey**

### 3. Run locally

```bash
npm run dev
```

Open **http://localhost:3000**

---

## Deploy to Vercel

### Option A — Vercel CLI

```bash
npm install -g vercel
vercel
```

Add environment variable when prompted:
- `GEMINI_API_KEY` = `your_key`
- `GEMINI_MODEL` = `gemini-2.5-flash` (optional)

### Option B — Vercel Dashboard

1. Push to GitHub
2. Import at **vercel.com/new**
3. In **Settings → Environment Variables** add:
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL` (optional)
4. Deploy

> **Note:** The pipeline can take 20–40 seconds for all 3 agents. Vercel Hobby plan has a 10s function timeout — upgrade to Pro (60s) or set `maxDuration = 90` which requires a paid plan.

---

## API Reference

### `POST /api/generate`

**Request:**
```json
{
  "topic": "Why most productivity advice fails"
}
```

**Success response:**
```json
{
  "success": true,
  "draft": "Everyone talks about being more productive...",
  "improved": "The productivity industrial complex has one dirty secret...",
  "critique": {
    "score": 8,
    "strengths": ["Sharp, contrarian hook", "Clear argument progression", "Natural CTA"],
    "weaknesses": ["Body paragraph 2 slightly vague", "Missing a specific example"],
    "suggestions": ["Add one real statistic", "Close with a question not a statement"]
  },
  "meta": {
    "model": "gemini-2.5-flash",
    "timings": {
      "writer": 4200,
      "strategist": 6100,
      "critic": 3800,
      "total": 14100
    }
  }
}
```

**Error response:**
```json
{
  "success": false,
  "error": "Human-readable message",
  "code": "INVALID_INPUT | MISSING_KEY | API_ERROR | PARSE_ERROR | UNKNOWN"
}
```

---

## Cost Estimate (Gemini 2.5 Flash)

Gemini 2.5 Flash has a **free tier** with generous limits.

Paid usage:
- ~2,000 input tokens + ~1,000 output tokens per pipeline run
- ≈ **$0.0003–0.001 per run** (fraction of a cent)

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `GEMINI_API_KEY` | ✅ Yes | — | From Google AI Studio |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Model identifier |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript 5 (strict mode) |
| Styling | Tailwind CSS 3 |
| AI SDK | `@google/generative-ai` |
| Fonts | Playfair Display · Source Sans 3 · IBM Plex Mono |
| Deployment | Vercel |

---

## License

MIT
