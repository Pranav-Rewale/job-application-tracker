import Link from 'next/link'
import ProfileEditor from '@/components/ProfileEditor'

/**
 * Profile page — Server Component (no 'use client').
 *
 * Protected via middleware.ts (same rule as all /(app) routes).
 * Renders the ProfileEditor client component which fetches and saves
 * the user's profile text via /api/profile.
 *
 * Requirements: 7.5, 7.6
 */
export default function ProfilePage() {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="max-w-2xl mx-auto px-6 py-10">
        {/* Back link */}
        <Link
          href="/board"
          className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary transition-colors mb-8"
        >
          {/* Left-pointing chevron */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M10 12L6 8l4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back to board
        </Link>

        {/* Page heading — 20px / weight 600 / -0.4px letter-spacing per design spec */}
        <h1
          className="text-text-primary font-semibold mb-6"
          style={{ fontSize: '20px', letterSpacing: '-0.4px' }}
        >
          Your Profile
        </h1>

        <ProfileEditor />
      </div>
    </div>
  )
}
