'use client'

/**
 * App layout — wraps all protected pages (/board, /profile) with the Navbar.
 *
 * The proxy (proxy.ts) handles server-side redirect for unauthenticated requests.
 * This layout adds a client-side guard as a belt-and-suspenders measure: on mount
 * it calls GET /api/auth/me and redirects to /login if the response is 401.
 * This covers edge cases such as the session cookie expiring mid-session.
 *
 * Requirements: 0.8, 0.9, 0.11
 */

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Navbar from '@/components/Navbar'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()

  useEffect(() => {
    // Client-side session guard — redirect to /login if session is invalid
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then((res) => {
        if (res.status === 401) {
          router.replace('/login?expired=1')
        }
      })
      .catch(() => {
        // Network error — don't redirect; let the user stay and retry
      })
  }, [router])

  return (
    <div className="flex flex-col min-h-screen bg-canvas">
      <Navbar />
      <main className="flex-1 flex flex-col">
        {children}
      </main>
    </div>
  )
}
