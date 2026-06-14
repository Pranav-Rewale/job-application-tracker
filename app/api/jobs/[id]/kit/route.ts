import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { generateKit, GeminiError } from '@/lib/gemini'
import { errorResponse, withErrorHandler } from '@/lib/validators'
import type { Kit } from '@/types/domain'

function serializeKit(kit: {
  id: string
  jobId: string
  coverLetter: string
  resumeBullets: string
  interviewQuestions: string
  companyBrief: string
  generatedAt: Date
  updatedAt: Date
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

async function handler(req: NextRequest, ctx?: unknown): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const { id } = await (ctx as { params: Promise<{ id: string }> }).params

  // Ownership check + load job
  const job = await db.job.findUnique({
    where: { id },
    include: { kit: true, user: { include: { profile: true } } },
  })

  if (!job || job.userId !== userId) {
    return errorResponse('Not found', 'NOT_FOUND', 404)
  }

  // Require profile before generating (Requirement 8.8)
  if (!job.user.profile) {
    return Response.json(
      { error: 'No profile saved', code: 'NO_PROFILE' },
      { status: 428 }
    )
  }

  const jobDescription = job.description
  const userProfile = job.user.profile.content

  try {
    const kitOutput = await generateKit(jobDescription, userProfile)

    // Upsert kit record (replace if already exists)
    const savedKit = await db.kit.upsert({
      where: { jobId: id },
      create: {
        jobId: id,
        coverLetter: kitOutput.coverLetter,
        resumeBullets: JSON.stringify(kitOutput.resumeBullets),
        interviewQuestions: JSON.stringify(kitOutput.interviewQuestions),
        companyBrief: kitOutput.companyBrief,
      },
      update: {
        coverLetter: kitOutput.coverLetter,
        resumeBullets: JSON.stringify(kitOutput.resumeBullets),
        interviewQuestions: JSON.stringify(kitOutput.interviewQuestions),
        companyBrief: kitOutput.companyBrief,
      },
    })

    return Response.json({ kit: serializeKit(savedKit) })
  } catch (err) {
    if (err instanceof GeminiError) {
      const status = err.code === 'TIMEOUT' ? 504 : 503
      return errorResponse(err.message, err.code, status)
    }
    throw err
  }
}

export const POST = withErrorHandler(handler)