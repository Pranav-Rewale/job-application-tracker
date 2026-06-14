import { buildClearCookieHeader } from '@/lib/auth'
import { withErrorHandler } from '@/lib/validators'
import { NextRequest } from 'next/server'

async function handler(_req: NextRequest): Promise<Response> {
  return Response.json(
    {},
    { headers: { 'Set-Cookie': buildClearCookieHeader() } }
  )
}

export const POST = withErrorHandler(handler)
