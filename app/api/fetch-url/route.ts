import { NextRequest } from 'next/server'
import { fetchJobDescription, UrlFetchError } from '@/lib/url-fetcher'
import { fetchUrlSchema, errorResponse, withErrorHandler } from '@/lib/validators'

async function handler(req: NextRequest): Promise<Response> {
  const body = await req.json()
  const result = fetchUrlSchema.safeParse(body)
  if (!result.success) {
    return errorResponse('Invalid URL', 'VALIDATION_ERROR', 400)
  }

  try {
    const text = await fetchJobDescription(result.data.url)
    return Response.json({ text })
  } catch (err) {
    if (err instanceof UrlFetchError) {
      const status = err.code === 'TIMEOUT' ? 504 : 422
      return errorResponse(err.message, err.code, status)
    }
    throw err
  }
}

export const POST = withErrorHandler(handler)
