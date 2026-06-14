// @vitest-environment jsdom

/**
 * Property 3: Each job appears in exactly one column matching its stage,
 * and column header counts are exact.
 *
 * Validates: Requirements 1.2, 1.3
 */

import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import * as fc from 'fast-check'
import '@testing-library/jest-dom'

import { STAGE_ORDER, STAGE_LABELS } from '@/types/domain'
import type { Job } from '@/types/domain'
import { ToastProvider } from '@/components/ToastProvider'
import KanbanBoard from '@/components/KanbanBoard'

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>()
  return {
    ...actual,
    DndContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    DragOverlay: () => null,
  }
})

vi.mock('@dnd-kit/sortable', () => ({
  sortableKeyboardCoordinates: vi.fn(),
}))

vi.mock('@/components/JobIntakeModal', () => ({
  default: () => null,
}))

vi.mock('@/components/JobDetailDrawer', () => ({
  default: () => null,
}))

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Wrap component in ToastProvider (required by KanbanBoard's useToast). */
function renderBoard(jobs: Job[]) {
  return render(
    <ToastProvider>
      <KanbanBoard initialJobs={jobs} />
    </ToastProvider>
  )
}

// ─── Arbitraries ─────────────────────────────────────────────────────────────

/**
 * Build a Job whose title and company are derived from its UUID, guaranteeing
 * that every job in a run has a globally unique aria-label
 * (`"job-<uuidPrefix> at co-<uuidMiddle>"`). This avoids ambiguity in
 * `within()` queries when two jobs happen to share the same generated strings.
 */
const jobArbitrary: fc.Arbitrary<Job> = fc
  .record({
    id: fc.uuid(),
    stage: fc.constantFrom(...STAGE_ORDER),
  })
  .map(({ id, stage }) => ({
    id,
    // Slice the uuid to create deterministic, unique title/company labels.
    // UUID format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
    title: `job-${id.slice(0, 8)}`,   // e.g. "job-3f2504e0"
    company: `co-${id.slice(9, 17)}`, // e.g. "co-5c451d4d"
    stage,
    location: '',
    salary: '',
    sourceUrl: '',
    notes: '',
    description: '',
    addedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }))

/**
 * Up to 50 jobs with unique IDs. Because title/company are derived from the
 * UUID, uniqueArray on id also implies unique aria-labels.
 */
const jobListArbitrary = fc.uniqueArray(jobArbitrary, {
  maxLength: 50,
  selector: (job) => job.id,
})

// ─── Property Tests ───────────────────────────────────────────────────────────

describe('KanbanBoard rendering invariants', () => {
  /**
   * **Validates: Requirements 1.2, 1.3**
   *
   * For any arbitrary list of jobs:
   *   1. Each job card appears in exactly one column — the column whose stage
   *      matches the job's stage (no leakage into other columns).
   *   2. Each column's count badge text equals the exact number of job cards
   *      rendered in that column.
   */
  it(
    'each job appears in exactly one column matching its stage; counts are exact',
    { timeout: 60_000 },
    () => {
      fc.assert(
        fc.property(jobListArbitrary, (jobs) => {
          const { unmount } = renderBoard(jobs)

          try {
            for (const stage of STAGE_ORDER) {
              const stageLabel = STAGE_LABELS[stage]
              const jobsInStage = jobs.filter((j) => j.stage === stage)
              const expectedCount = jobsInStage.length

              // ── 1. Verify the count badge ──────────────────────────────
              // StageColumn renders: aria-label="{n} job(s) in {STAGE_LABEL}"
              const plural = expectedCount !== 1 ? 's' : ''
              const badgeAriaLabel = `${expectedCount} job${plural} in ${stageLabel}`
              const countBadge = screen.getByLabelText(badgeAriaLabel)
              expect(countBadge).toBeInTheDocument()
              expect(countBadge.textContent).toBe(String(expectedCount))

              // ── 2. Locate the column container ─────────────────────────
              // DOM structure produced by StageColumn:
              //   <div class="flex flex-col ...">         ← column root
              //     <div class="flex items-center ...">   ← header row
              //       <span>{label}</span>
              //       <span aria-label="…">{n}</span>    ← countBadge
              //     </div>
              //     <div ref={setNodeRef}>                ← card list
              //       <button aria-label="…" />           ← JobCard
              //     </div>
              //   </div>
              //
              // badge.parentElement  = header row div
              // badge.parentElement.parentElement = column root
              const headerRow = countBadge.parentElement as HTMLElement
              const columnRoot = headerRow?.parentElement as HTMLElement
              expect(columnRoot).not.toBeNull()

              const withinColumn = within(columnRoot)

              // ── 3. Each expected job card appears in this column ───────
              for (const job of jobsInStage) {
                const cardAriaLabel = `${job.title} at ${job.company}`
                const card = withinColumn.getByLabelText(cardAriaLabel)
                expect(card).toBeInTheDocument()
              }

              // ── 4. No card from another stage appears in this column ───
              const jobsOutsideStage = jobs.filter((j) => j.stage !== stage)
              for (const job of jobsOutsideStage) {
                const cardAriaLabel = `${job.title} at ${job.company}`
                const leakedCards = withinColumn.queryAllByLabelText(cardAriaLabel)
                expect(leakedCards).toHaveLength(0)
              }
            }
          } finally {
            unmount()
          }
        }),
        { numRuns: 30, seed: 42 }
      )
    }
  )
})
