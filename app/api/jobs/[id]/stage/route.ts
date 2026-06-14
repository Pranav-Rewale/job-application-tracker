import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { stageSchema, errorResponse, withErrorHandler } from '@/lib/validators'
import type { Job } from '@/types/domain'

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

async function patchHandler(req: NextRequest, ctx?: unknown): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const { id } = await (ctx as { params: Promise<{ id: string }> }).params
  const body = await req.json()
  const result = stageSchema.safeParse(body)
  if (!result.success) {
    return errorResponse('Invalid stage', 'VALIDATION_ERROR', 400)
  }

  const job = await db.job.findUnique({ where: { id } })
  if (!job || job.userId !== userId) {
    return errorResponse('Not found', 'NOT_FOUND', 404)
  }

  const updated = await db.job.update({
    where: { id },
    data: { stage: result.data.stage },
  })

  return Response.json({ job: serializeJob(updated) })
}

export const PATCH = withErrorHandler(patchHandler)
