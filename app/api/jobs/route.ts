import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { errorResponse, withErrorHandler, createJobSchema } from '@/lib/validators'
import { fetchJobDescription, UrlFetchError } from '@/lib/url-fetcher'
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

async function getHandler(req: NextRequest): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const jobs = await db.job.findMany({
    where: { userId },
    orderBy: { addedAt: 'desc' },
  })

  return Response.json({ jobs: jobs.map(serializeJob) })
}

export const GET = withErrorHandler(getHandler)

async function postHandler(req: NextRequest): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const body = await req.json()
  const result = createJobSchema.safeParse(body)
  if (!result.success) {
    return errorResponse(result.error.issues[0].message, 'VALIDATION_ERROR', 400)
  }

  const { url, text, title, company } = result.data
  let description = ''
  let urlPrecedenceNote: string | undefined

  if (url) {
    if (text) urlPrecedenceNote = 'URL took precedence over provided text'
    try {
      description = await fetchJobDescription(url)
    } catch (err) {
      if (err instanceof UrlFetchError) {
        const status = err.code === 'TIMEOUT' ? 504 : 422
        return errorResponse(err.message, err.code, status)
      }
      throw err
    }
  } else if (text) {
    description = text
  }

  // Auto-derive title from first line of description (up to 200 chars) if not provided
  const finalTitle = title ?? (description.split('\n')[0].slice(0, 200) || 'Untitled Position')
  const finalCompany = company ?? ''

  const job = await db.job.create({
    data: {
      userId,
      title: finalTitle,
      company: finalCompany,
      description,
      sourceUrl: url ?? '',
    },
  })

  return Response.json(
    { job: serializeJob(job), note: urlPrecedenceNote },
    { status: 201 }
  )
}

export const POST = withErrorHandler(postHandler)
