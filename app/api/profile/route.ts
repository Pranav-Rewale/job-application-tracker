import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { profileSchema, errorResponse, withErrorHandler } from '@/lib/validators'
import type { UserProfile } from '@/types/domain'

function serializeProfile(profile: { content: string; updatedAt: Date }): UserProfile {
  return {
    content: profile.content,
    updatedAt: profile.updatedAt.toISOString(),
  }
}

async function getHandler(req: NextRequest): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const profile = await db.profile.findUnique({ where: { userId } })
  return Response.json({ profile: profile ? serializeProfile(profile) : null })
}

async function putHandler(req: NextRequest): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const body = await req.json()
  const result = profileSchema.safeParse(body)
  if (!result.success) {
    return errorResponse(result.error.issues[0].message, 'VALIDATION_ERROR', 400)
  }

  const profile = await db.profile.upsert({
    where: { userId },
    create: { userId, content: result.data.content },
    update: { content: result.data.content },
  })

  return Response.json({ profile: serializeProfile(profile) })
}

export const GET = withErrorHandler(getHandler)
export const PUT = withErrorHandler(putHandler)
