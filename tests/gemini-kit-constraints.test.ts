/**
 * Property 9: Generated kit always satisfies structural constraints
 * Validates: Requirements 8.2, 8.5
 *
 * Requirement 8.2 — Kit_Generator requests exactly 5 interview questions and 3–8 resume bullets
 * Requirement 8.5 — System produces exactly 5 interview questions
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as fc from 'fast-check'

// ── Shared mock spy ───────────────────────────────────────────────────────────
// We expose a single `generateContent` spy so individual tests can change its
// return value via mockResolvedValue / mockRejectedValue.

const generateContent = vi.fn()

vi.mock('@google/genai', () => {
  // The mock must use a class so `new GoogleGenAI(...)` works correctly.
  class MockGoogleGenAI {
    models = { generateContent }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(_opts: any) {}
  }
  return { GoogleGenAI: MockGoogleGenAI }
})

// Import generateKit AFTER the mock is set up
import { generateKit, GeminiError } from '../lib/gemini'

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Build a valid KitOutput-shaped object ready to be JSON-serialised. */
function makeValidKit(bulletCount: number = 5, questionCount: number = 5) {
  return {
    coverLetter: 'Cover letter text.',
    resumeBullets: Array.from({ length: bulletCount }, (_, i) => `Bullet ${i + 1}`),
    interviewQuestions: Array.from({ length: questionCount }, (_, i) => `Question ${i + 1}?`),
    companyBrief: 'Company brief text.',
  }
}

/** Set the spy to return a specific kit JSON for the next N calls. */
function mockKit(kit: ReturnType<typeof makeValidKit>) {
  generateContent.mockResolvedValue({ text: JSON.stringify(kit) })
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Property 9: kit structural constraints', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.GEMINI_API_KEY = 'test-key'
  })

  // ──────────────────────────────────────────────────────────────────────────
  // Happy-path property: for any non-empty job description and profile, a valid
  // JSON response is parsed and returned as a KitOutput satisfying the constraints.
  // ──────────────────────────────────────────────────────────────────────────
  it('Property 9a: parsed kit has exactly 5 interview questions for any non-empty inputs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        async (jobDescription, userProfile) => {
          generateContent.mockResolvedValue({ text: JSON.stringify(makeValidKit(5, 5)) })

          const kit = await generateKit(jobDescription, userProfile)

          expect(kit.interviewQuestions).toHaveLength(5)
        },
      ),
      { numRuns: 25 },
    )
  })

  it('Property 9b: parsed kit has between 3 and 8 resume bullets for any non-empty inputs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        fc.integer({ min: 3, max: 8 }),
        async (jobDescription, userProfile, bulletCount) => {
          generateContent.mockResolvedValue({ text: JSON.stringify(makeValidKit(bulletCount, 5)) })

          const kit = await generateKit(jobDescription, userProfile)

          expect(kit.resumeBullets.length).toBeGreaterThanOrEqual(3)
          expect(kit.resumeBullets.length).toBeLessThanOrEqual(8)
        },
      ),
      { numRuns: 25 },
    )
  })

  it('Property 9c: parsed kit contains non-empty strings for all fields for any non-empty inputs', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        async (jobDescription, userProfile) => {
          generateContent.mockResolvedValue({ text: JSON.stringify(makeValidKit(5, 5)) })

          const kit = await generateKit(jobDescription, userProfile)

          expect(kit.coverLetter.trim()).not.toBe('')
          expect(kit.companyBrief.trim()).not.toBe('')
          kit.resumeBullets.forEach(b => expect(b.trim()).not.toBe(''))
          kit.interviewQuestions.forEach(q => expect(q.trim()).not.toBe(''))
        },
      ),
      { numRuns: 25 },
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // Validation-failure path: out-of-range counts must trigger GeminiError with
  // code 'PARSE_ERROR'. generateKit retries once at temperature 0.4 — both
  // attempts return invalid data so the error must propagate to the caller.
  // ──────────────────────────────────────────────────────────────────────────
  it('Property 9d: wrong number of interview questions (not 5) throws GeminiError with code PARSE_ERROR', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          fc.integer({ min: 0, max: 4 }),
          fc.integer({ min: 6, max: 10 }),
        ),
        async (questionCount) => {
          generateContent.mockResolvedValue({
            text: JSON.stringify(makeValidKit(5, questionCount)),
          })

          await expect(
            generateKit('some job description', 'some profile'),
          ).rejects.toSatisfy(
            (err: unknown) =>
              err instanceof GeminiError && err.code === 'PARSE_ERROR',
          )

          // Retry must have occurred: generateContent is called twice
          expect(generateContent).toHaveBeenCalledTimes(2)
          generateContent.mockClear()
        },
      ),
      { numRuns: 20 },
    )
  })

  it('Property 9e: resume bullet count outside 3–8 throws GeminiError with code PARSE_ERROR', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          fc.integer({ min: 0, max: 2 }),
          fc.integer({ min: 9, max: 15 }),
        ),
        async (bulletCount) => {
          generateContent.mockResolvedValue({
            text: JSON.stringify(makeValidKit(bulletCount, 5)),
          })

          await expect(
            generateKit('some job description', 'some profile'),
          ).rejects.toSatisfy(
            (err: unknown) =>
              err instanceof GeminiError && err.code === 'PARSE_ERROR',
          )

          expect(generateContent).toHaveBeenCalledTimes(2)
          generateContent.mockClear()
        },
      ),
      { numRuns: 20 },
    )
  })

  // ──────────────────────────────────────────────────────────────────────────
  // Edge cases — specific named examples
  // ──────────────────────────────────────────────────────────────────────────
  it('exactly 4 interview questions throws GeminiError (PARSE_ERROR)', async () => {
    mockKit(makeValidKit(5, 4))

    await expect(
      generateKit('Software Engineer at Acme', 'Experienced engineer'),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof GeminiError && err.code === 'PARSE_ERROR',
    )
  })

  it('exactly 2 resume bullets (below min) throws GeminiError (PARSE_ERROR)', async () => {
    mockKit(makeValidKit(2, 5))

    await expect(
      generateKit('Software Engineer at Acme', 'Experienced engineer'),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof GeminiError && err.code === 'PARSE_ERROR',
    )
  })

  it('exactly 9 resume bullets (above max) throws GeminiError (PARSE_ERROR)', async () => {
    mockKit(makeValidKit(9, 5))

    await expect(
      generateKit('Software Engineer at Acme', 'Experienced engineer'),
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof GeminiError && err.code === 'PARSE_ERROR',
    )
  })

  it('valid kit with boundary values (3 bullets, 5 questions) succeeds', async () => {
    mockKit(makeValidKit(3, 5))

    const kit = await generateKit('Software Engineer at Acme', 'Experienced engineer')
    expect(kit.resumeBullets).toHaveLength(3)
    expect(kit.interviewQuestions).toHaveLength(5)
  })

  it('valid kit with boundary values (8 bullets, 5 questions) succeeds', async () => {
    mockKit(makeValidKit(8, 5))

    const kit = await generateKit('Software Engineer at Acme', 'Experienced engineer')
    expect(kit.resumeBullets).toHaveLength(8)
    expect(kit.interviewQuestions).toHaveLength(5)
  })
})
