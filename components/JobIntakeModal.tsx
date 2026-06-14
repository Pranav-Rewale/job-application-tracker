'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Job } from '@/types/domain';

// ─── Props ────────────────────────────────────────────────────────────────────

interface JobIntakeModalProps {
  onCreated: (job: Job) => void;
  onClose: () => void;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_TEXT_CHARS = 50_000;

// ─── Spinner ──────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <svg
      className="animate-spin h-4 w-4 text-current"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * JobIntakeModal
 *
 * Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.8
 *
 * Behaviour:
 *  - URL input and textarea are shown simultaneously.
 *  - Typing into the URL field clears the textarea; typing into the textarea
 *    clears the URL field — so only one source is active at a time.
 *  - If somehow both are non-empty on submit, URL takes precedence and the user
 *    is informed (Req 2.7).
 *  - If both empty, show validation message without making a request (Req 2.6).
 *  - If text > 50 000 chars, reject with length error (Req 2.8).
 *  - On URL fetch failure, show error and offer "Paste text instead" (Req 2.5).
 *  - Escape / backdrop click → onClose().
 */
export default function JobIntakeModal({ onCreated, onClose }: JobIntakeModalProps) {
  const [urlValue, setUrlValue] = useState('');
  const [textValue, setTextValue] = useState('');

  // Which field was most recently touched; '' means neither
  const [activeInput, setActiveInput] = useState<'url' | 'text' | ''>('');

  // Submission state
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Error/info messages
  const [validationMsg, setValidationMsg] = useState('');
  const [urlFetchError, setUrlFetchError] = useState('');
  const [urlPrecedenceInfo, setUrlPrecedenceInfo] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);

  // ── Keyboard: Escape closes ──────────────────────────────────────────────

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // ── Input handlers ───────────────────────────────────────────────────────

  const handleUrlChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setUrlValue(val);
    if (val) {
      // URL is being filled — clear textarea so they're mutually exclusive
      setTextValue('');
      setActiveInput('url');
    } else {
      setActiveInput('');
    }
    // Clear any stale messages when the user edits
    setValidationMsg('');
    setUrlFetchError('');
    setUrlPrecedenceInfo('');
  }, []);

  const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setTextValue(val);
    if (val) {
      // Text is being filled — clear URL so they're mutually exclusive
      setUrlValue('');
      setActiveInput('text');
    } else {
      setActiveInput('');
    }
    setValidationMsg('');
    setUrlFetchError('');
    setUrlPrecedenceInfo('');
  }, []);

  // ── "Paste text instead" — clears URL error state, focuses textarea ──────

  const handlePasteInstead = useCallback(() => {
    setUrlValue('');
    setUrlFetchError('');
    setValidationMsg('');
    setUrlPrecedenceInfo('');
    setActiveInput('text');
    setTimeout(() => textareaRef.current?.focus(), 0);
  }, []);

  // ── Submit ────────────────────────────────────────────────────────────────

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();

      const trimmedUrl = urlValue.trim();
      const trimmedText = textValue.trim();

      // Req 2.6 — both empty
      if (!trimmedUrl && !trimmedText) {
        setValidationMsg('Please enter a job posting URL or paste the job description text.');
        return;
      }

      // Req 2.8 — text too long (only relevant when text is the source)
      if (!trimmedUrl && trimmedText.length > MAX_TEXT_CHARS) {
        setValidationMsg(
          `Pasted text exceeds the 50,000-character limit (${trimmedText.length.toLocaleString()} chars). Please shorten it.`,
        );
        return;
      }

      // Req 2.7 — both non-empty: URL takes precedence
      if (trimmedUrl && trimmedText) {
        setUrlPrecedenceInfo('Both a URL and text were provided — the URL will be used as the content source.');
      } else {
        setUrlPrecedenceInfo('');
      }

      setValidationMsg('');
      setUrlFetchError('');

      try {
        if (trimmedUrl) {
          // ── URL path: fetch URL first, then create job ─────────────────

          setFetchingUrl(true);

          let fetchedText = '';
          try {
            const fetchRes = await fetch('/api/fetch-url', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: trimmedUrl }),
            });

            if (!fetchRes.ok) {
              const data = await fetchRes.json().catch(() => ({}));
              throw new Error(
                data?.error ?? `URL fetch failed (HTTP ${fetchRes.status})`,
              );
            }

            const fetchData = await fetchRes.json();
            fetchedText = fetchData.text ?? '';
          } catch (err) {
            const message =
              err instanceof Error
                ? err.message
                : 'The URL could not be retrieved or processed.';
            setUrlFetchError(message);
            return;
          } finally {
            setFetchingUrl(false);
          }

          // Create job with url + fetched text
          setSubmitting(true);
          try {
            const createRes = await fetch('/api/jobs', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: trimmedUrl, text: fetchedText }),
            });

            if (!createRes.ok) {
              const data = await createRes.json().catch(() => ({}));
              throw new Error(data?.error ?? `Failed to create job (HTTP ${createRes.status})`);
            }

            const { job } = await createRes.json();
            onCreated(job);
            onClose();
          } finally {
            setSubmitting(false);
          }
        } else {
          // ── Text-only path ─────────────────────────────────────────────

          setSubmitting(true);
          try {
            const createRes = await fetch('/api/jobs', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text: trimmedText }),
            });

            if (!createRes.ok) {
              const data = await createRes.json().catch(() => ({}));
              throw new Error(data?.error ?? `Failed to create job (HTTP ${createRes.status})`);
            }

            const { job } = await createRes.json();
            onCreated(job);
            onClose();
          } finally {
            setSubmitting(false);
          }
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'An unexpected error occurred.';
        setValidationMsg(message);
      }
    },
    [urlValue, textValue, onCreated, onClose],
  );

  // ── Derived state ─────────────────────────────────────────────────────────

  const isBusy = fetchingUrl || submitting;

  // Character count warning for textarea
  const textCharCount = textValue.length;
  const textOverLimit = textCharCount > MAX_TEXT_CHARS;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(1,1,2,0.72)' }}
      onClick={(e) => {
        // Close only when clicking the backdrop itself, not the panel
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Add a job"
    >
      {/* Panel */}
      <div
        className="w-full max-w-lg bg-surface-2 border border-border rounded-card p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-text-primary tracking-tight">
            Add a job
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close"
            className="p-1 rounded text-text-tertiary hover:text-text-secondary transition-colors disabled:opacity-40"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {/* URL input */}
          <div className="mb-4">
            <label
              htmlFor="job-url"
              className="block mb-1.5 text-sm font-medium text-text-secondary"
            >
              Job posting URL
            </label>
            <div className="relative flex items-center">
              <input
                ref={urlInputRef}
                id="job-url"
                type="url"
                value={urlValue}
                onChange={handleUrlChange}
                disabled={isBusy}
                placeholder="https://example.com/jobs/…"
                autoComplete="off"
                aria-describedby={urlFetchError ? 'url-fetch-error' : undefined}
                className={[
                  'w-full rounded-input border bg-surface-2 px-3 py-2 text-sm text-text-primary',
                  'placeholder:text-text-tertiary',
                  'outline-none transition-[border-color,box-shadow]',
                  'focus:ring-2 focus:ring-accent-focus focus:ring-offset-0 focus:border-accent-focus',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
                  urlFetchError ? 'border-error' : 'border-border',
                ].join(' ')}
              />
              {fetchingUrl && (
                <span className="absolute right-3 text-text-secondary">
                  <Spinner />
                </span>
              )}
            </div>

            {/* URL fetch error + paste-instead offer */}
            {urlFetchError && (
              <div id="url-fetch-error" role="alert" className="mt-2">
                <p className="text-xs text-error">{urlFetchError}</p>
                <button
                  type="button"
                  onClick={handlePasteInstead}
                  className="mt-1.5 text-xs font-medium text-accent hover:text-accent-hover transition-colors underline"
                >
                  Paste text instead
                </button>
              </div>
            )}
          </div>

          {/* Divider with "or" */}
          <div className="flex items-center gap-3 mb-4">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-text-tertiary select-none">or</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          {/* Text paste area */}
          <div className="mb-5">
            <label
              htmlFor="job-text"
              className="block mb-1.5 text-sm font-medium text-text-secondary"
            >
              Paste job description
            </label>
            <textarea
              ref={textareaRef}
              id="job-text"
              value={textValue}
              onChange={handleTextChange}
              disabled={isBusy}
              rows={6}
              placeholder="Paste the full job posting text here…"
              aria-describedby={textOverLimit ? 'text-char-error' : undefined}
              className={[
                'w-full rounded-input border bg-surface-2 px-3 py-2 text-sm text-text-primary',
                'placeholder:text-text-tertiary resize-y min-h-[96px]',
                'outline-none transition-[border-color,box-shadow]',
                'focus:ring-2 focus:ring-accent-focus focus:ring-offset-0 focus:border-accent-focus',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                textOverLimit ? 'border-error' : 'border-border',
              ].join(' ')}
            />

            {/* Character counter */}
            <div className="flex justify-end mt-1">
              <span
                id={textOverLimit ? 'text-char-error' : undefined}
                role={textOverLimit ? 'alert' : undefined}
                className={[
                  'text-xs tabular-nums',
                  textOverLimit ? 'text-error' : 'text-text-tertiary',
                ].join(' ')}
              >
                {textCharCount > 0
                  ? `${textCharCount.toLocaleString()} / ${MAX_TEXT_CHARS.toLocaleString()}`
                  : null}
                {textOverLimit && ' — exceeds 50,000-character limit'}
              </span>
            </div>
          </div>

          {/* URL precedence info (Req 2.7) */}
          {urlPrecedenceInfo && (
            <p className="mb-3 text-xs text-text-secondary" role="status">
              {urlPrecedenceInfo}
            </p>
          )}

          {/* General validation / network error */}
          {validationMsg && (
            <p className="mb-3 text-xs text-error" role="alert">
              {validationMsg}
            </p>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              className={[
                'rounded-button border border-border bg-surface-3 px-4 py-2 text-sm font-medium text-text-primary',
                'hover:bg-surface-4 transition-colors',
                'focus:outline-none focus:ring-2 focus:ring-accent-focus focus:ring-offset-2 focus:ring-offset-surface-2',
                'disabled:opacity-50 disabled:cursor-not-allowed',
              ].join(' ')}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isBusy || textOverLimit}
              className={[
                'flex items-center gap-2 rounded-button bg-accent px-4 py-2 text-sm font-semibold text-white',
                'hover:bg-accent-hover transition-colors',
                'focus:outline-none focus:ring-2 focus:ring-accent-focus focus:ring-offset-2 focus:ring-offset-surface-2',
                'disabled:opacity-60 disabled:cursor-not-allowed',
              ].join(' ')}
            >
              {isBusy && <Spinner />}
              {fetchingUrl ? 'Fetching URL…' : submitting ? 'Adding job…' : 'Add job'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
