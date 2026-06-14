import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword, signToken, buildSessionCookieHeader } from '@/lib/auth'
import { registerSchema, errorResponse, withErrorHandler } from '@/lib/validators'

async function handler(req: NextRequest): Promise<Response> {
  const body = await req.json()
  const result = registerSchema.safeParse(body)
  if (!result.success) {
    return errorResponse(result.error.issues[0].message, 'VALIDATION_ERROR', 400)
  }
  const { email, password } = result.data

  const existing = await db.user.findUnique({ where: { email } })
  if (existing) {
    return errorResponse('Email already in use', 'CONFLICT', 409)
  }

  const passwordHash = await hashPassword(password)
  const user = await db.user.create({ data: { email, passwordHash } })

  const token = await signToken(user.id)

  return Response.json(
    { user: { id: user.id, email: user.email } },
    {
      status: 201,
      headers: { 'Set-Cookie': buildSessionCookieHeader(token) },
    }
  )
}

export const POST = withErrorHandler(handler)
