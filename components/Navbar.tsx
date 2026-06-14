'use client'

/**
 * Navbar — top navigation bar rendered on all protected (app) pages.
 *
 * Design spec:
 *   - bg-surface-1, 1px border-b border-border, h-14
 *   - Brand mark "Job Tracker" in text-accent (lavender-blue #5e6ad2), font-semibold
 *   - Nav links to /board and /profile; active link uses text-text-primary, inactive text-text-secondary
 *   - Logout button calls POST /api/auth/logout then router.push('/login')
 *
 * Requirements: 0.8, 0.9, 0.11
 */

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'

export default function Navbar() {
  const pathname = usePathname()
  const router = useRouter()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      // Always redirect regardless of fetch result — the session cookie is
      // cleared server-side; any network error just means we redirect without
      // a confirmed clear, which is the safe fallback.
      router.push('/login')
    }
  }

  function navLinkClass(href: string) {
    const isActive = pathname === href || pathname.startsWith(href + '/')
    return [
      'text-sm transition-colors',
      isActive
        ? 'text-text-primary font-medium'
        : 'text-text-secondary hover:text-text-primary',
    ].join(' ')
  }

  return (
    <header className="h-14 bg-surface-1 border-b border-border flex items-center px-6 shrink-0">
      {/* Brand mark */}
      <Link
        href="/board"
        className="text-accent font-semibold text-base tracking-tight mr-8 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
      >
        Job Tracker
      </Link>

      {/* Nav links */}
      <nav className="flex items-center gap-6 flex-1" aria-label="Main navigation">
        <Link href="/board" className={navLinkClass('/board')}>
          Board
        </Link>
        <Link href="/profile" className={navLinkClass('/profile')}>
          Profile
        </Link>
      </nav>

      {/* Logout */}
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className="text-sm text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded px-2 py-1"
        aria-label="Log out"
      >
        {loggingOut ? 'Logging out…' : 'Log out'}
      </button>
    </header>
  )
}
