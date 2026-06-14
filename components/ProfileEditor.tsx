'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '@/components/ToastProvider'

const MAX_CHARS = 20_000
const ACCEPTED_TYPES = '.pdf,.docx'
const MAX_FILE_MB = 5

type LoadState = 'idle' | 'loading' | 'error' | 'ready'
type SaveState = 'idle' | 'saving' | 'error'
type ParseState = 'idle' | 'parsing' | 'error'

export default function ProfileEditor() {
  const { showSuccess, showError } = useToast()

  const [content, setContent] = useState('')
  const [loadState, setLoadState] = useState<LoadState>('idle')
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null)
  const [parseState, setParseState] = useState<ParseState>('idle')
  const [parseErrorMsg, setParseErrorMsg] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)

  const contentRef = useRef(content)
  contentRef.current = content
  const fileInputRef = useRef<HTMLInputElement>(null)

  // ── Load profile on mount ──────────────────────────────────────────────────
  const loadProfile = useCallback(async () => {
    setLoadState('loading')
    try {
      const res = await fetch('/api/profile')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: { profile: { content: string; updatedAt: string } | null } =
        await res.json()
      setContent(data.profile?.content ?? '')
      setLoadState('ready')
    } catch {
      setLoadState('error')
    }
  }, [])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  // ── Parse resume file ──────────────────────────────────────────────────────
  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return

      // Client-side size check
      if (file.size > MAX_FILE_MB * 1024 * 1024) {
        showError(`File must be ${MAX_FILE_MB} MB or smaller.`)
        e.target.value = ''
        return
      }

      setFileName(file.name)
      setParseState('parsing')
      setParseErrorMsg(null)

      try {
        const form = new FormData()
        form.append('file', file)

        const res = await fetch('/api/profile/parse-resume', {
          method: 'POST',
          body: form,
        })

        const data = await res.json().catch(() => ({}))

        if (!res.ok) {
          throw new Error(data?.error ?? `Failed to parse file (${res.status})`)
        }

        // Append extracted text to current content with a separator if content exists
        const extracted: string = data.text ?? ''
        setContent((prev) => {
          if (prev.trim()) {
            const joined = prev.trimEnd() + '\n\n' + extracted
            return joined.slice(0, MAX_CHARS)
          }
          return extracted.slice(0, MAX_CHARS)
        })

        setParseState('idle')
        showSuccess(`Text extracted from ${file.name}. Review and save below.`)
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not parse the file.'
        setParseState('error')
        setParseErrorMsg(msg)
        showError(msg)
      } finally {
        // Reset input so the same file can be re-selected if needed
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    },
    [showSuccess, showError],
  )

  // ── Save profile ───────────────────────────────────────────────────────────
  const saveProfile = useCallback(
    async (text: string) => {
      if (text.length < 1) {
        showError('Profile cannot be empty.')
        return
      }
      if (text.length > MAX_CHARS) {
        showError(`Profile must be ${MAX_CHARS.toLocaleString()} characters or fewer.`)
        return
      }

      setSaveState('saving')
      setSaveErrorMsg(null)

      try {
        const res = await fetch('/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: text }),
        })

        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data?.error ?? `HTTP ${res.status}`)
        }

        setSaveState('idle')
        showSuccess('Profile saved.')
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not save profile. Please try again.'
        setSaveState('error')
        setSaveErrorMsg(msg)
        showError('Profile save failed.')
      }
    },
    [showSuccess, showError],
  )

  const handleSave = () => saveProfile(contentRef.current)
  const handleRetry = () => saveProfile(contentRef.current)

  // ── Derived helpers ────────────────────────────────────────────────────────
  const charCount = content.length
  const isOverLimit = charCount > MAX_CHARS
  const isSaving = saveState === 'saving'
  const isParsing = parseState === 'parsing'
  const saveDisabled = isSaving || isOverLimit || isParsing

  // ── Render: loading ────────────────────────────────────────────────────────
  if (loadState === 'loading' || loadState === 'idle') {
    return (
      <div className="flex items-center gap-3 px-1 py-8 text-text-secondary text-sm">
        <span
          className="inline-block h-4 w-4 rounded-full border-2 border-border border-t-accent animate-spin"
          aria-hidden
        />
        Loading profile…
      </div>
    )
  }

  // ── Render: load error ─────────────────────────────────────────────────────
  if (loadState === 'error') {
    return (
      <div role="alert" className="rounded-card border border-border bg-surface-2 p-6 text-sm">
        <p className="mb-3 text-error">Could not load your profile. Please try again.</p>
        <button
          type="button"
          onClick={loadProfile}
          className="rounded-button bg-surface-3 border border-border px-4 py-2 text-sm text-text-primary transition-colors hover:bg-surface-4 focus:outline-none focus:ring-2 focus:ring-accent-focus focus:ring-offset-2 focus:ring-offset-canvas"
        >
          Retry
        </button>
      </div>
    )
  }

  // ── Render: ready ──────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-5">

      {/* ── File upload section ── */}
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-text-secondary">
          Upload Resume (PDF or DOCX)
        </p>

        {/* Drop-zone / file button */}
        <label
          htmlFor="resume-file"
          className={[
            'flex flex-col items-center justify-center gap-2 cursor-pointer',
            'rounded-card border-2 border-dashed px-6 py-8 text-center',
            'transition-colors',
            isParsing
              ? 'border-accent/40 bg-accent/5 cursor-wait'
              : 'border-border hover:border-accent/50 hover:bg-surface-2',
          ].join(' ')}
        >
          {isParsing ? (
            <>
              <span
                className="inline-block h-6 w-6 rounded-full border-2 border-border border-t-accent animate-spin"
                aria-hidden
              />
              <span className="text-sm text-text-secondary">
                Extracting text from <span className="text-text-primary">{fileName}</span>…
              </span>
            </>
          ) : (
            <>
              {/* Upload icon */}
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-text-tertiary"
                aria-hidden
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span className="text-sm text-text-secondary">
                <span className="text-accent font-medium">Click to upload</span>
                {' '}or drag &amp; drop
              </span>
              <span className="text-xs text-text-tertiary">
                PDF or DOCX · max {MAX_FILE_MB} MB · text will be extracted and placed below
              </span>
            </>
          )}
        </label>

        <input
          ref={fileInputRef}
          id="resume-file"
          type="file"
          accept={ACCEPTED_TYPES}
          disabled={isParsing || isSaving}
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Upload resume file (PDF or DOCX)"
        />

        {/* Parse error */}
        {parseState === 'error' && parseErrorMsg && (
          <p role="alert" className="text-xs text-error">
            {parseErrorMsg}
          </p>
        )}
      </div>

      {/* Divider */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-text-tertiary select-none">or type / paste below</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      {/* ── Textarea section ── */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="profile-content"
          className="text-sm font-medium text-text-secondary"
        >
          Background &amp; Resume
        </label>

        <textarea
          id="profile-content"
          value={content}
          onChange={(e) => {
            setContent(e.target.value)
            if (saveState === 'error') {
              setSaveState('idle')
              setSaveErrorMsg(null)
            }
          }}
          disabled={isSaving || isParsing}
          aria-describedby="profile-char-count"
          rows={14}
          placeholder="Paste your resume, skills, and experience here. This will be used to tailor your application materials."
          className={[
            'w-full resize-y rounded-input border bg-surface-2 px-3 py-2.5',
            'text-sm text-text-primary placeholder:text-text-tertiary',
            'outline-none transition-[box-shadow,border-color]',
            'focus:ring-2 focus:ring-accent-focus focus:ring-offset-0 focus:border-accent-focus',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            isOverLimit ? 'border-error' : 'border-border',
          ].join(' ')}
        />

        {/* Character counter */}
        <p
          id="profile-char-count"
          className={['self-end text-xs tabular-nums', isOverLimit ? 'text-error' : 'text-text-tertiary'].join(' ')}
          aria-live="polite"
          aria-atomic="true"
        >
          {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()}
        </p>
      </div>

      {/* Over-limit message */}
      {isOverLimit && (
        <p role="alert" className="text-xs text-error">
          Profile must be {MAX_CHARS.toLocaleString()} characters or fewer (
          {(charCount - MAX_CHARS).toLocaleString()} over limit).
        </p>
      )}

      {/* Inline save error + retry */}
      {saveState === 'error' && saveErrorMsg && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-input border border-error/30 bg-error/5 px-3 py-2.5 text-sm"
        >
          <span className="flex-1 text-error">{saveErrorMsg}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="shrink-0 rounded-button bg-surface-3 border border-border px-3 py-1 text-xs text-text-primary transition-colors hover:bg-surface-4 focus:outline-none focus:ring-2 focus:ring-accent-focus focus:ring-offset-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Save button */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saveDisabled}
          className={[
            'rounded-button bg-accent px-5 py-2 text-sm font-semibold text-white',
            'transition-colors hover:bg-accent-hover',
            'focus:outline-none focus:ring-2 focus:ring-accent-focus focus:ring-offset-2 focus:ring-offset-canvas',
            'disabled:opacity-60 disabled:cursor-not-allowed',
          ].join(' ')}
        >
          {isSaving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  )
}
