import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { jwtVerify } from 'jose'

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'dev-secret-change-in-production'
)

async function verifyToken(token: string): Promise<{ userId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    if (!payload.sub) return null
    return { userId: payload.sub as string }
  } catch {
    return null
  }
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Public routes — skip auth check
  const publicPaths = ['/login', '/register', '/api/auth/login', '/api/auth/register']
  if (publicPaths.some(p => pathname === p || pathname.startsWith(p + '/'))) {
    return NextResponse.next()
  }

  // Only protect /api/* and /(app) routes — let other paths through
  const isProtectedApi = pathname.startsWith('/api/')
  const isProtectedPage = pathname.startsWith('/board') || pathname.startsWith('/profile')

  if (!isProtectedApi && !isProtectedPage) {
    return NextResponse.next()
  }

  const token = request.cookies.get('session_token')?.value
  const payload = token ? await verifyToken(token) : null

  if (!payload) {
    if (isProtectedApi) {
      return NextResponse.json({ error: 'Unauthorized', code: 'UNAUTHORIZED' }, { status: 401 })
    }
    // Page redirect — detect if token existed but was invalid (expired)
    const loginUrl = new URL('/login', request.url)
    if (token) loginUrl.searchParams.set('expired', '1')
    return NextResponse.redirect(loginUrl)
  }

  // Forward userId in request header for API routes to read
  // Use NextResponse.next({ request: { headers } }) so the header is available upstream
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-user-id', payload.userId)

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })

  // Rolling sessions are handled by individual API route handlers (they re-sign the token
  // with setSessionCookie). The proxy just passes the existing cookie through.

  return response
}

export const config = {
  matcher: [
    '/board/:path*',
    '/profile/:path*',
    '/api/:path*',
  ],
}
