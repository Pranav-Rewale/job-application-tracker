import { z } from 'zod'
import type { NextRequest } from 'next/server'

// Auth schemas
export const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
})

export const loginSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
})

// Job schemas
export const createJobSchema = z.object({
  url: z.string().url().optional().or(z.literal('')),
  text: z.string().max(50000).optional(),
  title: z.string().min(1).max(200).optional(),
  company: z.string().min(1).max(200).optional(),
}).refine(data => data.url || data.text, {
  error: 'Either URL or text must be provided',
})

export const patchJobSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  company: z.string().min(1).max(200).optional(),
  location: z.string().max(200).optional(),
  salary: z.string().max(100).optional(),
  sourceUrl: z.string().max(2048).optional().refine(
    val => !val || val === '' || (() => { try { new URL(val); return true } catch { return false } })(),
    { error: 'sourceUrl must be a valid URL or empty string' }
  ),
  notes: z.string().max(10000).optional(),
})

export const stageSchema = z.object({
  stage: z.enum(['WISHLIST', 'APPLIED', 'INTERVIEWING', 'OFFER', 'REJECTED']),
})

export const profileSchema = z.object({
  content: z.string().min(1).max(20000),
})

export const fetchUrlSchema = z.object({
  url: z.string().url(),
})

// Error response helper
export function errorResponse(message: string, code: string, status: number) {
  return Response.json({ error: message, code }, { status })
}

// withErrorHandler wraps async route handlers and catches unhandled errors
export function withErrorHandler(
  handler: (req: NextRequest, ctx?: unknown) => Promise<Response>
) {
  return async (req: NextRequest, ctx?: unknown): Promise<Response> => {
    try {
      return await handler(req, ctx)
    } catch (err) {
      console.error('[API Error]', err)
      return errorResponse('Internal server error', 'INTERNAL_ERROR', 500)
    }
  }
}
