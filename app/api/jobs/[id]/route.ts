import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { patchJobSchema, errorResponse, withErrorHandler } from '@/lib/validators'
import type { Job, Kit } from '@/types/domain'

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

function serializeKit(kit: {
  id: string
  jobId: string
  coverLetter: string
  resumeBullets: string
  interviewQuestions: string
  companyBrief: string
  generatedAt: Date
}): Kit {
  return {
    id: kit.id,
    jobId: kit.jobId,
    coverLetter: kit.coverLetter,
    resumeBullets: JSON.parse(kit.resumeBullets),
    interviewQuestions: JSON.parse(kit.interviewQuestions),
    companyBrief: kit.companyBrief,
    generatedAt: kit.generatedAt.toISOString(),
  }
}

async function getHandler(
  req: NextRequest,
  ctx?: unknown
): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const { id } = await (ctx as { params: Promise<{ id: string }> }).params

  const job = await db.job.findUnique({
    where: { id },
    include: { kit: true },
  })

  if (!job || job.userId !== userId) {
    return errorResponse('Not found', 'NOT_FOUND', 404)
  }

  return Response.json({
    job: serializeJob(job),
    kit: job.kit ? serializeKit(job.kit) : null,
  })
}

export const GET = withErrorHandler(getHandler)

async function patchHandler(req: NextRequest, ctx?: unknown): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const { id } = await (ctx as { params: Promise<{ id: string }> }).params
  const body = await req.json()
  const result = patchJobSchema.safeParse(body)
  if (!result.success) {
    return errorResponse(result.error.issues[0].message, 'VALIDATION_ERROR', 400)
  }

  const job = await db.job.findUnique({ where: { id } })
  if (!job || job.userId !== userId) {
    return errorResponse('Not found', 'NOT_FOUND', 404)
  }

  const updated = await db.job.update({
    where: { id },
    data: result.data,
  })

  return Response.json({ job: serializeJob(updated) })
}

export const PATCH = withErrorHandler(patchHandler)

async function deleteHandler(req: NextRequest, ctx?: unknown): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const { id } = await (ctx as { params: Promise<{ id: string }> }).params

  const job = await db.job.findUnique({ where: { id } })
  if (!job || job.userId !== userId) {
    return errorResponse('Not found', 'NOT_FOUND', 404)
  }

  await db.job.delete({ where: { id } })
  return new Response(null, { status: 204 })
}

export const DELETE = withErrorHandler(deleteHandler)
