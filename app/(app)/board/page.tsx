import { db } from '@/lib/db'
import { getSessionUserId } from '@/lib/auth'
import KanbanBoard from '@/components/KanbanBoard'
import type { Job } from '@/types/domain'

/**
 * Board page — Server Component (no 'use client').
 *
 * Reads the authenticated user's ID from the session cookie via
 * getSessionUserId(), then fetches all their jobs directly from Prisma.
 * Passes the serialized jobs to the client-side KanbanBoard as initialJobs.
 *
 * Requirements: 1.5, 1.6, 1.7, 6.2, 6.3
 */

function serializeJob(job: {
  id: string
  title: string
  company: string
  location: string
  salary: string
  sourceUrl: string
  notes: string
  description: string
  stage: string
  addedAt: Date
  updatedAt: Date
}): Job {
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    salary: job.salary,
    sourceUrl: job.sourceUrl,
    notes: job.notes,
    description: job.description,
    stage: job.stage as Job['stage'],
    addedAt: job.addedAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  }
}

export default async function BoardPage() {
  let jobs: Job[] = []
  let fetchError = false

  const userId = await getSessionUserId()

  if (!userId) {
    // Middleware should have redirected before we get here, but guard anyway.
    fetchError = true
  } else {
    try {
      const rawJobs = await db.job.findMany({
        where: { userId },
        orderBy: { addedAt: 'desc' },
      })
      jobs = rawJobs.map(serializeJob)
    } catch {
      fetchError = true
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      {fetchError && (
        <div
          role="alert"
          className="mx-4 mt-4 px-4 py-3 rounded-card border border-error/40 bg-error/10 text-error text-sm"
        >
          Jobs could not be loaded. Your board is shown empty — you can still use the
          application, but previously saved jobs may not be visible.
        </div>
      )}
      <KanbanBoard initialJobs={jobs} />
    </div>
  )
}
