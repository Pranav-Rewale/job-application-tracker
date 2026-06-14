// Force Node.js runtime — native CJS modules (pdf-parse, mammoth) require it
export const runtime = 'nodejs'

import { NextRequest } from 'next/server'
import { errorResponse, withErrorHandler } from '@/lib/validators'

const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5 MB
const MAX_TEXT_CHARS = 20_000

async function parsePdf(buffer: Buffer): Promise<string> {
  // pdf-parse v2 uses a class-based API: new PDFParse({ data, verbosity }).getText()
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PDFParse } = require('pdf-parse') as {
    PDFParse: new (opts: { data: Buffer; verbosity: number }) => {
      getText: (opts?: Record<string, unknown>) => Promise<{ text: string }>
    }
  }
  const parser = new PDFParse({ data: buffer, verbosity: 0 })
  const result = await parser.getText()
  return result.text ?? ''
}

async function parseDocx(buffer: Buffer): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mammoth = require('mammoth') as {
    extractRawText: (opts: { buffer: Buffer }) => Promise<{ value: string }>
  }
  const result = await mammoth.extractRawText({ buffer })
  return result.value ?? ''
}

async function handler(req: NextRequest): Promise<Response> {
  const userId = req.headers.get('x-user-id')
  if (!userId) return errorResponse('Unauthorized', 'UNAUTHORIZED', 401)

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return errorResponse('Invalid form data', 'VALIDATION_ERROR', 400)
  }

  const file = formData.get('file')
  if (!file || !(file instanceof File)) {
    return errorResponse('No file provided', 'VALIDATION_ERROR', 400)
  }

  if (file.size > MAX_FILE_BYTES) {
    return errorResponse('File must be 5 MB or smaller', 'VALIDATION_ERROR', 400)
  }

  const name = file.name.toLowerCase()
  const isPdf = name.endsWith('.pdf') || file.type === 'application/pdf'
  const isDocx =
    name.endsWith('.docx') ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

  if (!isPdf && !isDocx) {
    return errorResponse(
      'Only PDF and DOCX files are supported',
      'VALIDATION_ERROR',
      400,
    )
  }

  let text: string
  try {
    const buffer = Buffer.from(await file.arrayBuffer())
    text = isPdf ? await parsePdf(buffer) : await parseDocx(buffer)
  } catch (err) {
    console.error('[parse-resume] extraction error:', err)
    return errorResponse(
      'Could not extract text from the file. Try pasting the content manually.',
      'PARSE_ERROR',
      422,
    )
  }

  // Normalise whitespace — collapse 3+ consecutive newlines to 2
  text = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

  if (!text) {
    return errorResponse(
      'The file appears to contain no readable text. Try pasting the content manually.',
      'PARSE_ERROR',
      422,
    )
  }

  if (text.length > MAX_TEXT_CHARS) {
    text = text.slice(0, MAX_TEXT_CHARS)
  }

  return Response.json({ text })
}

export const POST = withErrorHandler(handler)
