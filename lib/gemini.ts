import { GoogleGenAI } from '@google/genai'

// ── Types ──────────────────────────────────────────────────────────────────

export interface KitOutput {
  coverLetter: string
  resumeBullets: string[]
  interviewQuestions: string[]
  companyBrief: string
}

export type GeminiErrorCode = 'GEMINI_ERROR' | 'TIMEOUT' | 'PARSE_ERROR'

export class GeminiError extends Error {
  constructor(
    message: string,
    public readonly code: GeminiErrorCode,
  ) {
    super(message)
    this.name = 'GeminiError'
  }
}

// ── Prompt builder ─────────────────────────────────────────────────────────

export function buildKitPrompt(jobDescription: string, userProfile: string): string {
  return `
You are an expert job application coach. Generate a complete application kit for the following job.

## Job Description
${jobDescription || '(not provided)'}

## Candidate Background
${userProfile || '(not provided)'}

Respond with a JSON object matching this exact schema:
{
  "coverLetter": "<string, max 500 words>",
  "resumeBullets": ["<bullet 1>", ..., "<bullet N>"],  // 3–8 items
  "interviewQuestions": ["<q1>", "<q2>", "<q3>", "<q4>", "<q5>"],  // exactly 5
  "companyBrief": "<string, max 750 words>"
}

Rules:
- coverLetter: professional tone, tailored to the job and candidate
- resumeBullets: start each with an action verb, quantify achievements
- interviewQuestions: predict what the interviewer will ask, not what to ask them
- companyBrief: summarise company mission, culture, products, and relevant news
- Return ONLY the JSON object, no markdown fences, no extra keys
`.trim()
}

// ── Validation ─────────────────────────────────────────────────────────────

function validateKitOutput(raw: unknown): KitOutput {
  if (typeof raw !== 'object' || raw === null) {
    throw new GeminiError('Response is not a JSON object', 'PARSE_ERROR')
  }

  const obj = raw as Record<string, unknown>

  if (typeof obj.coverLetter !== 'string' || obj.coverLetter.trim() === '') {
    throw new GeminiError('coverLetter is missing or empty', 'PARSE_ERROR')
  }

  if (typeof obj.companyBrief !== 'string' || obj.companyBrief.trim() === '') {
    throw new GeminiError('companyBrief is missing or empty', 'PARSE_ERROR')
  }

  if (!Array.isArray(obj.resumeBullets)) {
    throw new GeminiError('resumeBullets is not an array', 'PARSE_ERROR')
  }
  if (obj.resumeBullets.length < 3 || obj.resumeBullets.length > 8) {
    throw new GeminiError(
      `resumeBullets must have 3–8 items, got ${obj.resumeBullets.length}`,
      'PARSE_ERROR',
    )
  }
  if (obj.resumeBullets.some((b: unknown) => typeof b !== 'string' || (b as string).trim() === '')) {
    throw new GeminiError('resumeBullets contains an empty or non-string entry', 'PARSE_ERROR')
  }

  if (!Array.isArray(obj.interviewQuestions)) {
    throw new GeminiError('interviewQuestions is not an array', 'PARSE_ERROR')
  }
  if (obj.interviewQuestions.length !== 5) {
    throw new GeminiError(
      `interviewQuestions must have exactly 5 items, got ${obj.interviewQuestions.length}`,
      'PARSE_ERROR',
    )
  }
  if (obj.interviewQuestions.some((q: unknown) => typeof q !== 'string' || (q as string).trim() === '')) {
    throw new GeminiError('interviewQuestions contains an empty or non-string entry', 'PARSE_ERROR')
  }

  return {
    coverLetter: obj.coverLetter,
    resumeBullets: obj.resumeBullets as string[],
    interviewQuestions: obj.interviewQuestions as string[],
    companyBrief: obj.companyBrief,
  }
}

// ── Core API call ──────────────────────────────────────────────────────────

async function callGemini(
  prompt: string,
  temperature: number,
  signal: AbortSignal,
): Promise<KitOutput> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new GeminiError('GEMINI_API_KEY is not configured', 'GEMINI_ERROR')
  }

  const ai = new GoogleGenAI({ apiKey })

  let responseText: string
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature,
      },
    })

    // Check if the AbortController already fired while the request was in flight
    if (signal.aborted) {
      throw new GeminiError('Request timed out', 'TIMEOUT')
    }

    responseText = response.text ?? ''
  } catch (err) {
    if (signal.aborted) {
      throw new GeminiError('Request timed out', 'TIMEOUT')
    }
    if (err instanceof GeminiError) {
      throw err
    }
    const message = err instanceof Error ? err.message : String(err)
    throw new GeminiError(`Gemini API error: ${message}`, 'GEMINI_ERROR')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(responseText)
  } catch {
    throw new GeminiError(`Failed to parse Gemini response as JSON: ${responseText.slice(0, 200)}`, 'PARSE_ERROR')
  }

  return validateKitOutput(parsed)
}

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Generate an application kit by calling the Gemini API.
 * Retries once with a lower temperature (0.4) on validation failure.
 * Throws `GeminiError` with code 'GEMINI_ERROR' | 'TIMEOUT' | 'PARSE_ERROR'.
 */
export async function generateKit(
  jobDescription: string,
  userProfile: string,
): Promise<KitOutput> {
  const TIMEOUT_MS = 60_000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  const prompt = buildKitPrompt(jobDescription, userProfile)

  try {
    // First attempt at temperature 0.7
    try {
      return await callGemini(prompt, 0.7, controller.signal)
    } catch (firstErr) {
      if (controller.signal.aborted) {
        throw new GeminiError('Request timed out', 'TIMEOUT')
      }
      // Only retry on parse/validation errors, not API or timeout errors
      if (firstErr instanceof GeminiError && firstErr.code === 'PARSE_ERROR') {
        // Retry once at lower temperature
        return await callGemini(prompt, 0.4, controller.signal)
      }
      throw firstErr
    }
  } finally {
    clearTimeout(timer)
  }
}
