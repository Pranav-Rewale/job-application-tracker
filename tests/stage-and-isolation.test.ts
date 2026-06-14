/**
 * Property 4: Job creation always assigns Wishlist stage
 * Property 6: Stage transitions are persisted and readable
 * Property 7: User data isolation
 *
 * Validates: Requirements 2.3, 4.1, 4.2, 6.7
 *
 * These are Prisma-layer tests using a separate test.db so they are fast and
 * don't touch the development database.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import * as fc from 'fast-check'
import { execSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import { PrismaClient } from '@prisma/client'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'

// ── Database setup ────────────────────────────────────────────────────────────

// Use a separate DB file from round-trips.test.ts (test.db) to avoid concurrent
// file-lock conflicts when both suites run in parallel under Vitest.
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const TEST_DB_PATH = path.resolve(__dirname, '..', 'stage-isolation.db')
const TEST_DB_URL = `file:${TEST_DB_PATH}`

let prisma: PrismaClient

beforeAll(async () => {
  // Apply all migrations to the test database (creates it if absent).
  execSync('npx prisma migrate deploy --schema prisma/schema.prisma', {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
    stdio: 'pipe',
    cwd: path.resolve(__dirname, '..'),
  })

  // Use better-sqlite3 adapter (same as round-trips.test.ts) — no network socket,
  // so no SocketTimeout / SQLITE_BUSY issues.
  const adapter = new PrismaBetterSqlite3({ url: TEST_DB_URL })
  prisma = new PrismaClient({ adapter })
  await prisma.$connect()
}, 60_000)

afterAll(async () => {
  // Clean up all rows and disconnect
  await prisma.profile.deleteMany()
  await prisma.job.deleteMany()
  await prisma.user.deleteMany()
  await prisma.$disconnect()
})

// ── Stage values ──────────────────────────────────────────────────────────────

const STAGES = ['WISHLIST', 'APPLIED', 'INTERVIEWING', 'OFFER', 'REJECTED'] as const
type Stage = (typeof STAGES)[number]

// ── Arbitraries ───────────────────────────────────────────────────────────────

/** Non-empty string up to maxLen characters. */
const shortString = (maxLen: number) =>
  fc.string({ minLength: 1, maxLength: maxLen })

/** A valid job creation input object (title + company required). */
const jobInputArb = fc.record({
  title:   shortString(200),
  company: shortString(200),
})

// ── Helpers ───────────────────────────────────────────────────────────────────

let emailSeq = 0

/** Create a unique User row and return it. */
async function createTestUser() {
  const idx = ++emailSeq
  return prisma.user.create({
    data: {
      email:        `test-user-${idx}-${Date.now()}@example.com`,
      passwordHash: '$2a$12$placeholderhashjustfortests',
    },
  })
}

/** Create a Job row under the given user, returning the created record. */
async function createTestJob(
  userId: string,
  overrides: { title?: string; company?: string } = {},
) {
  return prisma.job.create({
    data: {
      userId,
      title:   overrides.title   ?? 'Test Job',
      company: overrides.company ?? 'Test Corp',
    },
  })
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Property 4: Job creation always assigns WISHLIST stage', () => {
  it(
    'for any valid job input, the created job has stage === WISHLIST',
    async () => {
      await fc.assert(
        fc.asyncProperty(jobInputArb, async ({ title, company }) => {
          const user = await createTestUser()

          const job = await prisma.job.create({
            data: { userId: user.id, title, company },
          })

          expect(job.stage).toBe('WISHLIST')

          // Clean up so the test DB stays small across many runs.
          await prisma.user.delete({ where: { id: user.id } })
        }),
        { numRuns: 25 },
      )
    },
  )

  it('stage field absent from create data still defaults to WISHLIST', async () => {
    const user = await createTestUser()
    const job = await prisma.job.create({
      data: { userId: user.id, title: 'Engineer', company: 'Acme' },
    })
    expect(job.stage).toBe('WISHLIST')
    await prisma.user.delete({ where: { id: user.id } })
  })
})

describe('Property 6: Stage transitions are persisted and readable', () => {
  it(
    'for any pair of distinct stages (S1, S2), updating to S2 then reading back returns S2',
    async () => {
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(fc.constantFrom(...STAGES), fc.constantFrom(...STAGES))
            .filter(([a, b]) => a !== b),
          async ([_s1, s2]) => {
            const user = await createTestUser()
            const job  = await createTestJob(user.id)

            // Transition to s2
            await prisma.job.update({
              where: { id: job.id },
              data:  { stage: s2 as Stage },
            })

            // Read back and assert
            const refreshed = await prisma.job.findUnique({ where: { id: job.id } })
            expect(refreshed?.stage).toBe(s2)

            await prisma.user.delete({ where: { id: user.id } })
          },
        ),
        { numRuns: 25 },
      )
    },
  )

  it('stage update from WISHLIST to REJECTED is persisted', async () => {
    const user = await createTestUser()
    const job  = await createTestJob(user.id)

    await prisma.job.update({ where: { id: job.id }, data: { stage: 'REJECTED' } })

    const refreshed = await prisma.job.findUnique({ where: { id: job.id } })
    expect(refreshed?.stage).toBe('REJECTED')

    await prisma.user.delete({ where: { id: user.id } })
  })

  it('all five stages can be set and read back correctly', async () => {
    const user = await createTestUser()
    const job  = await createTestJob(user.id)

    for (const stage of STAGES) {
      await prisma.job.update({ where: { id: job.id }, data: { stage } })
      const refreshed = await prisma.job.findUnique({ where: { id: job.id } })
      expect(refreshed?.stage).toBe(stage)
    }

    await prisma.user.delete({ where: { id: user.id } })
  })
})

describe('Property 7: User data isolation', () => {
  it(
    'findUnique with wrong userId returns null (ownership enforced at DB layer)',
    async () => {
      await fc.assert(
        fc.asyncProperty(jobInputArb, async ({ title, company }) => {
          const user1 = await createTestUser()
          const user2 = await createTestUser()

          const job = await prisma.job.create({
            data: { userId: user1.id, title, company },
          })

          // Attempting to find the job scoped to user2 must return null.
          const result = await prisma.job.findUnique({
            where: { id: job.id, userId: user2.id },
          })

          expect(result).toBeNull()

          await prisma.user.delete({ where: { id: user1.id } })
          await prisma.user.delete({ where: { id: user2.id } })
        }),
        { numRuns: 25 },
      )
    },
  )

  it('findMany scoped to user2 returns empty array when user2 has no jobs', async () => {
    const user1 = await createTestUser()
    const user2 = await createTestUser()

    // Create several jobs under user1.
    await Promise.all(
      Array.from({ length: 3 }, (_, i) =>
        prisma.job.create({
          data: { userId: user1.id, title: `Job ${i}`, company: 'Corp' },
        }),
      ),
    )

    // User2 should see an empty list.
    const jobs = await prisma.job.findMany({ where: { userId: user2.id } })
    expect(jobs).toHaveLength(0)

    await prisma.user.delete({ where: { id: user1.id } })
    await prisma.user.delete({ where: { id: user2.id } })
  })

  it('jobs created under user1 are not visible in user2 findMany', async () => {
    const user1 = await createTestUser()
    const user2 = await createTestUser()

    await fc.assert(
      fc.asyncProperty(
        fc.array(jobInputArb, { minLength: 1, maxLength: 5 }),
        async (inputs) => {
          // Create jobs under user1
          const created = await Promise.all(
            inputs.map(({ title, company }) =>
              prisma.job.create({ data: { userId: user1.id, title, company } }),
            ),
          )

          // user2 must not see any of those jobs
          const user2Jobs = await prisma.job.findMany({ where: { userId: user2.id } })
          const user2JobIds = new Set(user2Jobs.map(j => j.id))

          for (const job of created) {
            expect(user2JobIds.has(job.id)).toBe(false)
          }

          // Clean up created jobs between property runs
          await prisma.job.deleteMany({ where: { userId: user1.id } })
        },
      ),
      { numRuns: 25 },
    )

    await prisma.user.delete({ where: { id: user1.id } })
    await prisma.user.delete({ where: { id: user2.id } })
  })

  it('correct owner can still read their own job', async () => {
    const user1 = await createTestUser()
    const job   = await createTestJob(user1.id)

    // findUnique scoped to the correct owner must return the job.
    const result = await prisma.job.findUnique({
      where: { id: job.id, userId: user1.id },
    })

    expect(result).not.toBeNull()
    expect(result?.id).toBe(job.id)

    await prisma.user.delete({ where: { id: user1.id } })
  })
})
