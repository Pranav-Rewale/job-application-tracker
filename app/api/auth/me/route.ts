import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { errorResponse, withErrorHandler } from '@/lib/validators'

async function handler(req: NextRequest): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  return Response.json({ user: { id: user.id, email: user.email } })
}

export const GET = withErrorHandler(handler)
