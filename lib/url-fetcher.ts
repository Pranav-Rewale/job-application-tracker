import fetch from 'node-fetch'
import { JSDOM } from 'jsdom'
import { Readability } from '@mozilla/readability'

export class UrlFetchError extends Error {
  constructor(public code: 'URL_FETCH_ERROR' | 'TIMEOUT', message: string) {
    super(message)
    this.name = 'UrlFetchError'
  }
}

export async function fetchJobDescription(url: string): Promise<string> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 30_000)

  try {
    const response = await fetch(url, {
      signal: controller.signal as any,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; JobTrackerBot/1.0)',
      },
    })

    if (!response.ok) {
      throw new UrlFetchError('URL_FETCH_ERROR', `Failed to fetch URL: HTTP ${response.status}`)
    }

    const html = await response.text()
    const dom = new JSDOM(html, { url })
    const reader = new Readability(dom.window.document)
    const article = reader.parse()

    const text = article?.textContent ?? dom.window.document.body.textContent ?? ''
    const cleaned = text.replace(/\s+/g, ' ').trim()

    if (!cleaned) {
      throw new UrlFetchError('URL_FETCH_ERROR', 'Could not extract text content from URL')
    }

    return cleaned.slice(0, 50_000)
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new UrlFetchError('TIMEOUT', 'URL fetch timed out after 30 seconds')
    }
    if (err instanceof UrlFetchError) throw err
    throw new UrlFetchError('URL_FETCH_ERROR', `Failed to process URL: ${(err as Error).message}`)
  } finally {
    clearTimeout(timeoutId)
  }
}
