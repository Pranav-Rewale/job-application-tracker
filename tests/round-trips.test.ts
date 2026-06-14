/**
 * Property 5: Job round-trip preserves all fields exactly
 * Property 8: User Profile round-trip preserves text exactly
 *
 * Validates: Requirements 6.4, 7.8
 *
 * Requirement 6.4 — FOR ALL Jobs, writing a Job to the Job_Store and then reading it back
 *   SHALL produce an equivalent Job with identical field values and Stage (round-trip property).
 * Requirement 7.8 — FOR ALL User_Profile values, writing the User_Profile to the Profile_Store
 *   and then reading it back SHALL produce identical text (round-trip property).
 *
 * Uses a separate test.db SQLite database so it never touches dev.db.
 * Runs `prisma migrate deploy` before the suite and disconnects after.
 *
 * Prisma 7 requires a driver adapter — this file uses @prisma/adapter-better-sqlite3.
 */

// Feature: job-application-tracker, Property 5: Job round-trip
// Feature: job-application-tracker, Property 8: User Profile round-trip

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import * as fc from 'fast-check'
import { execSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import { PrismaClient } from '@prisma/client'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'

// ── Test database setup ───────────────────────────────────────────────────────
// Use a dedicated test.db so we never pollute dev.db.
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const TEST_DB_PATH = path.resolve(__dirname, '..', 'test.db')
const TEST_DB_URL = `file:${TEST_DB_PATH}`

// Create a Prisma client that points at test.db directly.
// Prisma 7 requires a driver adapter — we use PrismaBetterSqlite3 for SQLite.
const adapter = new PrismaBetterSqlite3({ url: TEST_DB_URL })
const prisma = new PrismaClient({ adapter })

// ── Stage values ──────────────────────────────────────────────────────────────
const STAGES = ['WISHLIST', 'APPLIED', 'INTERVIEWING', 'OFFER', 'REJECTED'] as const
type Stage = (typeof STAGES)[number]

// ── Arbitraries ───────────────────────────────────────────────────────────────

/** Generates a printable ASCII string within the given length bounds.
 *  Using grapheme-ascii keeps tests fast while still covering all valid input
 *  characters for the constrained text fields.
 */
function asciiString(min: number, max: number) {
  return fc.string({ minLength: min, maxLength: max, unit: 'grapheme-ascii' })
}

/** Arbitrary for a valid Job input record (all constrained string fields + stage). */
const jobInputArbitrary = fc.record({
  title:       asciiString(1, 200),
  company:     asciiString(1, 200),
  location:    asciiString(0, 200),
  salary:      asciiString(0, 100),
  sourceUrl:   asciiString(0, 2048),
  notes:       asciiString(0, 10000),
  description: asciiString(0, 20000),
  stage:       fc.constantFrom(...STAGES),
})

/** Arbitrary for a profile content string — full unicode per spec, 1–20,000 chars. */
const profileContentArbitrary = fc.string({ minLength: 1, maxLength: 20000 })

// ── Lifecycle ─────────────────────────────────────────────────────────────────

beforeAll(async () => {
  // Deploy migrations to test.db.
  execSync(
    `npx prisma migrate deploy --schema prisma/schema.prisma`,
    {
      env: { ...process.env, DATABASE_URL: TEST_DB_URL },
      stdio: 'pipe',
      cwd: path.resolve(__dirname, '..'),
    },
  )

  // Clean any leftover data from a previous interrupted run.
  await prisma.profile.deleteMany()
  await prisma.job.deleteMany()
  await prisma.user.deleteMany()
}, 60_000)

afterAll(async () => {
  // Clean up all test data and disconnect.
  await prisma.profile.deleteMany()
  await prisma.job.deleteMany()
  await prisma.user.deleteMany()
  await prisma.$disconnect()
})

// ── Helper: create a test user ────────────────────────────────────────────────

let _testUserId: string | null = null

async function getOrCreateTestUser(): Promise<string> {
  if (_testUserId) return _testUserId
  const user = await prisma.user.create({
    data: {
      email: `round-trip-test-${Date.now()}@test.local`,
      passwordHash: 'hash-not-used-in-tests',
    },
  })
  _testUserId = user.id
  return user.id
}

// ─────────────────────────────────────────────────────────────────────────────
// Property 5: Job round-trip
// ─────────────────────────────────────────────────────────────────────────────

describe('Property 5: Job round-trip preserves all fields exactly', () => {
  it(
    'writing then reading back a Job via Prisma returns identical field values',
    async () => {
      const userId = await getOrCreateTestUser()

      await fc.assert(
        fc.asyncProperty(jobInputArbitrary, async (input) => {
          // Write
          const created = await prisma.job.create({
            data: {
              userId,
              title:       input.title,
              company:     input.company,
              location:    input.location,
              salary:      input.salary,
              sourceUrl:   input.sourceUrl,
              notes:       input.notes,
              description: input.description,
              stage:       input.stage as Stage,
            },
          })

          // Read back
          const found = await prisma.job.findUnique({
            where: { id: created.id },
          })

          expect(found).not.toBeNull()

          // Assert every constrained field is preserved verbatim.
          expect(found!.title).toBe(input.title)
          expect(found!.company).toBe(input.company)
          expect(found!.location).toBe(input.location)
          expect(found!.salary).toBe(input.salary)
          expect(found!.sourceUrl).toBe(input.sourceUrl)
          expect(found!.notes).toBe(input.notes)
          expect(found!.description).toBe(input.description)
          expect(found!.stage).toBe(input.stage)

          // Timestamps should be valid Dates and the addedAt ISO string
          // must equal that of the created record.
          expect(found!.addedAt).toBeInstanceOf(Date)
          expect(found!.updatedAt).toBeInstanceOf(Date)
          expect(found!.addedAt.toISOString()).toBe(created.addedAt.toISOString())

          // Clean up after each run so rows don't accumulate.
          await prisma.job.delete({ where: { id: created.id } })
        }),
        { numRuns: 20 },
      )
    },
    60_000,
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// Property 8: User Profile round-trip
// ─────────────────────────────────────────────────────────────────────────────

describe('Property 8: User Profile round-trip preserves text exactly', () => {
  it(
    'writing then reading back a Profile via Prisma returns character-for-character identical content',
    async () => {
      const userId = await getOrCreateTestUser()

      await fc.assert(
        fc.asyncProperty(profileContentArbitrary, async (content) => {
          // Write (upsert, same pattern as the PUT /api/profile route)
          await prisma.profile.upsert({
            where:  { userId },
            create: { userId, content },
            update: { content },
          })

          // Read back
          const found = await prisma.profile.findUnique({
            where: { userId },
          })

          expect(found).not.toBeNull()
          // Character-for-character equality as required by Requirement 7.8
          expect(found!.content).toBe(content)
        }),
        { numRuns: 20 },
      )
    },
    60_000,
  )
})
