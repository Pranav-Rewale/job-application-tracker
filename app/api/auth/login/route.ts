import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { verifyPassword, signToken, buildSessionCookieHeader } from '@/lib/auth'
import { loginSchema, errorResponse, withErrorHandler } from '@/lib/validators'

async function handler(req: NextRequest): Promise<Response> {
  const body = await req.json()
  const result = loginSchema.safeParse(body)
  if (!result.success) {
    return errorResponse('Invalid credentials', 'UNAUTHORIZED', 401)
  }
  const { email, password } = result.data

  const user = await db.user.findUnique({ where: { email } })
  const valid = user ? await verifyPassword(password, user.passwordHash) : false
  if (!user || !valid) {
    return errorResponse('Invalid credentials', 'UNAUTHORIZED', 401)
  }

  const token = await signToken(user.id)

  return Response.json(
    { user: { id: user.id, email: user.email } },
    {
      status: 200,
      headers: { 'Set-Cookie': buildSessionCookieHeader(token) },
    }
  )
}

export const POST = withErrorHandler(handler)
