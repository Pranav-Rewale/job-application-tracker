'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

interface AuthFormProps {
  mode: 'login' | 'register'
}

interface FieldErrors {
  email?: string
  password?: string
  form?: string
}

export default function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const isLogin = mode === 'login'
  const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register'

  /** Client-side validation before hitting the network */
  function validate(): FieldErrors {
    const errs: FieldErrors = {}
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!email) {
      errs.email = 'Email is required'
    } else if (!emailRe.test(email)) {
      errs.email = 'Enter a valid email address'
    } else if (email.length > 254) {
      errs.email = 'Email must be 254 characters or fewer'
    }
    if (!password) {
      errs.password = 'Password is required'
    } else if (!isLogin && password.length < 8) {
      errs.password = 'Password must be at least 8 characters'
    } else if (!isLogin && password.length > 128) {
      errs.password = 'Password must be 128 characters or fewer'
    }
    return errs
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErrors({})

    const clientErrors = validate()
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors)
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })

      if (res.ok) {
        router.push('/board')
        return
      }

      const data = await res.json().catch(() => ({ error: 'An unexpected error occurred' }))
      const message: string = data?.error ?? 'An unexpected error occurred'

      if (res.status === 409) {
        // Email already in use — field-level
        setErrors({ email: message })
      } else if (res.status === 400) {
        // Validation error — map to field if we can, otherwise form-level
        const lower = message.toLowerCase()
        if (lower.includes('email')) {
          setErrors({ email: message })
        } else if (lower.includes('password')) {
          setErrors({ password: message })
        } else {
          setErrors({ form: message })
        }
      } else {
        // 401, 500, etc. — form-level for login, field-level not applicable
        setErrors({ form: message })
      }
    } catch {
      setErrors({ form: 'Network error — please try again' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full max-w-sm">
      {/* Card panel */}
      <div
        className="rounded-card border border-border bg-surface-2 px-8 py-10"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <h1 className="mb-8 text-xl font-semibold tracking-tight text-text-primary">
          {isLogin ? 'Sign in' : 'Create account'}
        </h1>

        <form onSubmit={handleSubmit} noValidate>
          {/* Email field */}
          <div className="mb-5">
            <label
              htmlFor="email"
              className="mb-1.5 block text-sm font-medium text-text-secondary"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'email-error' : undefined}
              className={[
                'w-full rounded-input border bg-surface-2 px-3 py-2 text-sm text-text-primary',
                'placeholder:text-text-tertiary',
                'outline-none transition-[box-shadow,border-color]',
                'focus:ring-2 focus:ring-accent-focus focus:ring-offset-0 focus:border-accent-focus',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                errors.email ? 'border-error' : 'border-border',
              ].join(' ')}
              placeholder="you@example.com"
            />
            {errors.email && (
              <p id="email-error" className="mt-1.5 text-xs text-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>

          {/* Password field */}
          <div className="mb-6">
            <label
              htmlFor="password"
              className="mb-1.5 block text-sm font-medium text-text-secondary"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'password-error' : undefined}
              className={[
                'w-full rounded-input border bg-surface-2 px-3 py-2 text-sm text-text-primary',
                'placeholder:text-text-tertiary',
                'outline-none transition-[box-shadow,border-color]',
                'focus:ring-2 focus:ring-accent-focus focus:ring-offset-0 focus:border-accent-focus',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                errors.password ? 'border-error' : 'border-border',
              ].join(' ')}
              placeholder={isLogin ? '••••••••' : 'Min. 8 characters'}
            />
            {errors.password && (
              <p id="password-error" className="mt-1.5 text-xs text-error" role="alert">
                {errors.password}
              </p>
            )}
          </div>

          {/* Form-level error (login mismatch, network, etc.) */}
          {errors.form && (
            <p className="mb-4 text-sm text-error" role="alert">
              {errors.form}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting}
            className={[
              'w-full rounded-button bg-accent px-4 py-2.5 text-sm font-semibold text-white',
              'transition-colors hover:bg-accent-hover',
              'focus:outline-none focus:ring-2 focus:ring-accent-focus focus:ring-offset-2 focus:ring-offset-surface-2',
              'disabled:opacity-60 disabled:cursor-not-allowed',
            ].join(' ')}
          >
            {submitting
              ? isLogin
                ? 'Signing in…'
                : 'Creating account…'
              : isLogin
              ? 'Sign in'
              : 'Create account'}
          </button>
        </form>

        {/* Switch link */}
        <p className="mt-6 text-center text-sm text-text-secondary">
          {isLogin ? (
            <>
              Don&apos;t have an account?{' '}
              <Link href="/register" className="text-accent hover:text-accent-hover underline">
                Register
              </Link>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <Link href="/login" className="text-accent hover:text-accent-hover underline">
                Sign in
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  )
}
