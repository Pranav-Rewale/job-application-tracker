import { NextRequest } from 'next/server'
import { generateKit, GeminiError } from '@/lib/gemini'
import { errorResponse, withErrorHandler } from '@/lib/validators'
import { z } from 'zod'

const generateSchema = z.object({
  jobDescription: z.string(),
  userProfile: z.string(),
})

async function handler(req: NextRequest): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  const body = await req.json()
  const result = generateSchema.safeParse(body)
  if (!result.success) {
    return errorResponse('Invalid request body', 'VALIDATION_ERROR', 400)
  }

  try {
    const kit = await generateKit(result.data.jobDescription, result.data.userProfile)
    return Response.json({ kit })
  } catch (err) {
    if (err instanceof GeminiError) {
      // All Gemini failures map to 503.
      // TIMEOUT keeps its code; GEMINI_ERROR and PARSE_ERROR both surface as GEMINI_ERROR.
      const code = err.code === 'TIMEOUT' ? 'TIMEOUT' : 'GEMINI_ERROR'
      return errorResponse(err.message, code, 503)
    }
    throw err
  }
}

export const POST = withErrorHandler(handler)