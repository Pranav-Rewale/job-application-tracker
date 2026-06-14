'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { Job, Kit } from '@/types/domain';
import { useToast } from '@/components/ToastProvider';

// ─── Kit tab ──────────────────────────────────────────────────────────────────

type KitState =
  | { status: 'idle' }
  | { status: 'generating' }
  | { status: 'success'; kit: Kit }
  | { status: 'error'; message: string };

/** Minimum ms to show the spinner (prevents flash on fast responses). */
const MIN_SPINNER_MS = 400;

interface CopyState {
  coverLetter: boolean;
  resumeBullets: boolean;
  interviewQuestions: boolean;
  companyBrief: boolean;
}

type CopyKey = keyof CopyState;

/** Render a single kit output panel with a label and copy button. */
function KitPanel({
  label,
  copied,
  onCopy,
  children,
}: {
  label: string;
  copied: boolean;
  onCopy: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      {/* Panel header */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-text-secondary uppercase tracking-wide">
          {label}
        </span>
        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? 'Copied!' : `Copy ${label}`}
          className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-button border border-border bg-surface-3 text-text-secondary hover:text-text-primary hover:bg-surface-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
        >
          {copied ? (
            <>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              Copied!
            </>
          ) : (
            <>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              Copy
            </>
          )}
        </button>
      </div>

      {/* Panel body */}
      <div className="bg-surface-2 border border-border rounded-input px-3 py-3 overflow-y-auto max-h-[240px]">
        {children}
      </div>
    </div>
  );
}

/** The full Kit tab panel. */
function KitTabPanel({
  jobId,
  initialKit,
  onKitGenerated,
}: {
  jobId: string;
  initialKit: Kit | null;
  onKitGenerated: (kit: Kit) => void;
}) {
  const { showSuccess } = useToast();

  // Derive initial state from prop
  const [kitState, setKitState] = useState<KitState>(
    initialKit ? { status: 'success', kit: initialKit } : { status: 'idle' },
  );
  const [retryCount, setRetryCount] = useState(0);
  const [copyState, setCopyState] = useState<CopyState>({
    coverLetter: false,
    resumeBullets: false,
    interviewQuestions: false,
    companyBrief: false,
  });

  // Keep displayed kit in sync when the parent re-passes an updated kit
  useEffect(() => {
    if (initialKit) {
      setKitState({ status: 'success', kit: initialKit });
    }
  }, [initialKit]);

  // ── Generate ────────────────────────────────────────────────────────────

  const handleGenerate = useCallback(
    async (isRetry = false) => {
      setKitState({ status: 'generating' });
      if (isRetry) {
        setRetryCount((c) => c + 1);
      }

      const startTime = Date.now();

      try {
        const [res] = await Promise.all([
          fetch(`/api/jobs/${jobId}/kit`, { method: 'POST' }),
          // Enforce minimum spinner duration
          new Promise<void>((resolve) =>
            setTimeout(resolve, MIN_SPINNER_MS),
          ),
        ]);

        // Enforce minimum even if fetch resolved before the timer
        const elapsed = Date.now() - startTime;
        if (elapsed < MIN_SPINNER_MS) {
          await new Promise<void>((resolve) =>
            setTimeout(resolve, MIN_SPINNER_MS - elapsed),
          );
        }

        if (res.status === 428) {
          // No profile saved
          setKitState({
            status: 'error',
            message: 'NO_PROFILE',
          });
          return;
        }

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(
            data.error ?? `Generation failed (${res.status})`,
          );
        }

        const data = await res.json();
        const kit: Kit = data.kit;
        setKitState({ status: 'success', kit });
        onKitGenerated(kit);
        showSuccess('Kit generated successfully!');
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Kit generation failed.';
        setKitState({ status: 'error', message });
      }
    },
    [jobId, onKitGenerated, showSuccess],
  );

  // ── Copy to clipboard ────────────────────────────────────────────────────

  const handleCopy = useCallback((key: CopyKey, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {
      // Silently ignore clipboard errors (permission denied etc.)
    });
    setCopyState((prev) => ({ ...prev, [key]: true }));
    setTimeout(() => {
      setCopyState((prev) => ({ ...prev, [key]: false }));
    }, 2000);
  }, []);

  // ── Render ───────────────────────────────────────────────────────────────

  const isGenerating = kitState.status === 'generating';
  const canRetry = retryCount < 3;

  // No-profile state
  if (
    kitState.status === 'error' &&
    kitState.message === 'NO_PROFILE'
  ) {
    return (
      <div className="flex flex-col items-center gap-4 px-5 py-12 text-center">
        <p className="text-sm text-text-secondary leading-relaxed">
          Please save your profile before generating a kit.
        </p>
        <a
          href="/profile"
          className="text-sm font-medium text-accent hover:text-accent-hover transition-colors underline underline-offset-2"
        >
          Go to Profile →
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 px-5 py-5">
      {/* Generate / Regenerate button */}
      <button
        type="button"
        onClick={() => handleGenerate(false)}
        disabled={isGenerating}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-accent hover:bg-accent-hover text-white rounded-button transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
      >
        {isGenerating ? (
          <>
            {/* Spinner */}
            <svg
              className="animate-spin"
              xmlns="http://www.w3.org/2000/svg"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
            Generating your kit…
          </>
        ) : kitState.status === 'success' ? (
          'Regenerate Kit'
        ) : (
          'Generate Kit'
        )}
      </button>

      {/* Error state */}
      {kitState.status === 'error' && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-input border border-error/30 bg-error/5 px-4 py-3"
        >
          <p className="text-sm text-error leading-snug">{kitState.message}</p>
          {canRetry ? (
            <button
              type="button"
              onClick={() => handleGenerate(true)}
              className="self-start px-3 py-1.5 text-xs font-semibold border border-error/40 text-error rounded-button hover:bg-error/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
            >
              Retry ({3 - retryCount} attempt{3 - retryCount !== 1 ? 's' : ''} left)
            </button>
          ) : (
            <p className="text-xs text-text-tertiary">
              Maximum retry attempts reached. Please try again later.
            </p>
          )}
        </div>
      )}

      {/* Kit output panels */}
      {kitState.status === 'success' && (
        <div className="flex flex-col gap-5">
          {/* Cover Letter */}
          <KitPanel
            label="Cover Letter"
            copied={copyState.coverLetter}
            onCopy={() =>
              handleCopy('coverLetter', kitState.kit.coverLetter)
            }
          >
            <p className="font-mono text-[13px] text-text-primary leading-relaxed whitespace-pre-wrap">
              {kitState.kit.coverLetter}
            </p>
          </KitPanel>

          {/* Resume Bullets */}
          <KitPanel
            label="Resume Bullets"
            copied={copyState.resumeBullets}
            onCopy={() =>
              handleCopy(
                'resumeBullets',
                kitState.kit.resumeBullets
                  .map((b) => `• ${b}`)
                  .join('\n'),
              )
            }
          >
            <ul className="font-mono text-[13px] text-text-primary leading-relaxed list-none space-y-1.5">
              {kitState.kit.resumeBullets.map((bullet, i) => (
                <li key={i} className="flex gap-2">
                  <span className="shrink-0 text-text-tertiary select-none">•</span>
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </KitPanel>

          {/* Interview Questions */}
          <KitPanel
            label="Interview Questions"
            copied={copyState.interviewQuestions}
            onCopy={() =>
              handleCopy(
                'interviewQuestions',
                kitState.kit.interviewQuestions
                  .map((q, i) => `${i + 1}. ${q}`)
                  .join('\n'),
              )
            }
          >
            <ol className="font-mono text-[13px] text-text-primary leading-relaxed list-none space-y-1.5">
              {kitState.kit.interviewQuestions.map((q, i) => (
                <li key={i} className="flex gap-2">
                  <span className="shrink-0 text-text-tertiary select-none tabular-nums">
                    {i + 1}.
                  </span>
                  <span>{q}</span>
                </li>
              ))}
            </ol>
          </KitPanel>

          {/* Company Brief */}
          <KitPanel
            label="Company Brief"
            copied={copyState.companyBrief}
            onCopy={() =>
              handleCopy('companyBrief', kitState.kit.companyBrief)
            }
          >
            <p className="font-mono text-[13px] text-text-primary leading-relaxed whitespace-pre-wrap">
              {kitState.kit.companyBrief}
            </p>
          </KitPanel>
        </div>
      )}
    </div>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

export interface JobDetailDrawerProps {
  job: Job;
  kit: Kit | null;
  onClose: () => void;
  onJobUpdate: (updated: Job) => void;
  onJobDelete: (jobId: string) => void;
  onKitGenerated: (kit: Kit) => void;
}

// ─── Tab type ─────────────────────────────────────────────────────────────────

type Tab = 'details' | 'kit';

// ─── Form state ───────────────────────────────────────────────────────────────

interface FormFields {
  title: string;
  company: string;
  location: string;
  salary: string;
  sourceUrl: string;
  notes: string;
}

type FormAction =
  | { type: 'SET_FIELD'; field: keyof FormFields; value: string }
  | { type: 'RESET'; fields: FormFields };

function formReducer(state: FormFields, action: FormAction): FormFields {
  switch (action.type) {
    case 'SET_FIELD':
      return { ...state, [action.field]: action.value };
    case 'RESET':
      return action.fields;
    default:
      return state;
  }
}

function jobToFields(job: Job): FormFields {
  return {
    title: job.title,
    company: job.company,
    location: job.location,
    salary: job.salary,
    sourceUrl: job.sourceUrl,
    notes: job.notes,
  };
}

// ─── Validation ───────────────────────────────────────────────────────────────

interface FieldErrors {
  title?: string;
  company?: string;
  location?: string;
  salary?: string;
  sourceUrl?: string;
  notes?: string;
}

function validateFields(fields: FormFields): FieldErrors {
  const errors: FieldErrors = {};

  if (!fields.title.trim()) {
    errors.title = 'Title is required.';
  } else if (fields.title.length > 200) {
    errors.title = 'Title must be 200 characters or fewer.';
  }

  if (!fields.company.trim()) {
    errors.company = 'Company is required.';
  } else if (fields.company.length > 200) {
    errors.company = 'Company must be 200 characters or fewer.';
  }

  if (fields.location.length > 200) {
    errors.location = 'Location must be 200 characters or fewer.';
  }

  if (fields.salary.length > 100) {
    errors.salary = 'Salary must be 100 characters or fewer.';
  }

  if (fields.sourceUrl.length > 2048) {
    errors.sourceUrl = 'URL must be 2048 characters or fewer.';
  } else if (fields.sourceUrl.trim()) {
    try {
      new URL(fields.sourceUrl.trim());
    } catch {
      errors.sourceUrl = 'URL must be a valid URL (e.g. https://example.com).';
    }
  }

  if (fields.notes.length > 10000) {
    errors.notes = 'Notes must be 10,000 characters or fewer.';
  }

  return errors;
}

// ─── Delete confirmation dialog ───────────────────────────────────────────────

interface DeleteDialogProps {
  jobTitle: string;
  jobCompany: string;
  isDeleting: boolean;
  deleteError: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

function DeleteDialog({
  jobTitle,
  jobCompany,
  isDeleting,
  deleteError,
  onConfirm,
  onCancel,
}: DeleteDialogProps) {
  // Trap focus inside dialog
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    confirmRef.current?.focus();
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      className="absolute inset-0 z-10 flex items-center justify-center bg-[rgba(1,1,2,0.72)] rounded-[inherit]"
    >
      <div className="mx-4 w-full max-w-sm bg-surface-2 border border-border rounded-card p-6 flex flex-col gap-4">
        <h2
          id="delete-dialog-title"
          className="text-base font-semibold text-text-primary leading-snug"
          style={{ letterSpacing: '-0.2px' }}
        >
          Delete job?
        </h2>
        <p className="text-sm text-text-secondary leading-relaxed">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-text-primary">{jobTitle}</span>
          {' '}at{' '}
          <span className="font-semibold text-text-primary">{jobCompany}</span>?
          This action cannot be undone.
        </p>

        {deleteError && (
          <p role="alert" className="text-sm text-error">
            {deleteError}
          </p>
        )}

        <div className="flex gap-3 justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="px-4 py-2 text-sm font-semibold bg-surface-3 border border-border rounded-button text-text-primary hover:bg-surface-4 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 text-sm font-semibold bg-error/10 text-error border border-error/30 rounded-button hover:bg-error/20 transition-colors disabled:opacity-50"
          >
            {isDeleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function JobDetailDrawer({
  job,
  kit,
  onClose,
  onJobUpdate,
  onJobDelete,
  onKitGenerated,
}: JobDetailDrawerProps) {
  const { showError } = useToast();

  const [activeTab, setActiveTab] = useState<Tab>('details');
  const [fields, dispatchForm] = useReducer(formReducer, jobToFields(job));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // When job prop changes (e.g. external update), sync form
  const prevJobIdRef = useRef(job.id);
  useEffect(() => {
    if (job.id !== prevJobIdRef.current) {
      prevJobIdRef.current = job.id;
      dispatchForm({ type: 'RESET', fields: jobToFields(job) });
      setFieldErrors({});
      setSaveError(null);
      setIsDirty(false);
      setShowDeleteDialog(false);
    }
  }, [job]);

  // ─── Escape key handler ─────────────────────────────────────────────────

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (showDeleteDialog) {
          setShowDeleteDialog(false);
        } else {
          onClose();
        }
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, showDeleteDialog]);

  // ─── Field change ────────────────────────────────────────────────────────

  const handleFieldChange = useCallback(
    (field: keyof FormFields, value: string) => {
      dispatchForm({ type: 'SET_FIELD', field, value });
      setIsDirty(true);
      // Clear error for this field on change
      setFieldErrors((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
      setSaveError(null);
    },
    []
  );

  // ─── Save handler ────────────────────────────────────────────────────────

  const handleSave = useCallback(async () => {
    const errors = validateFields(fields);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    setFieldErrors({});

    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: fields.title,
          company: fields.company,
          location: fields.location,
          salary: fields.salary,
          sourceUrl: fields.sourceUrl,
          notes: fields.notes,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Save failed (${res.status})`);
      }

      const data = await res.json();
      onJobUpdate(data.job);
      setIsDirty(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save changes.';
      setSaveError(message);
      // Preserve unsaved changes — do not reset form
    } finally {
      setIsSaving(false);
    }
  }, [fields, job.id, onJobUpdate]);

  // ─── Delete handler ──────────────────────────────────────────────────────

  const handleDeleteConfirm = useCallback(async () => {
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: 'DELETE',
      });

      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Delete failed (${res.status})`);
      }

      onJobDelete(job.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete job.';
      setDeleteError(message);
      setIsDeleting(false);
      // Show error toast as well (Req 5.4)
      showError(message);
    }
  }, [job.id, onJobDelete, showError]);

  // ─── Backdrop click ──────────────────────────────────────────────────────

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) {
        onClose();
      }
    },
    [onClose]
  );

  // ─── Field display helper (show em dash for empty read-only fields) ───────

  // (used in description read-only area below)
  const emDash = '—';

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-40"
      aria-label="Close drawer"
      onClick={handleBackdropClick}
    >
      {/* Drawer panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Job details: ${job.title} at ${job.company}`}
        onClick={(e) => e.stopPropagation()}
        className="fixed inset-y-0 right-0 z-40 w-[420px] max-w-full bg-surface-1 border-l border-border flex flex-col shadow-none"
      >
        {/* Delete confirmation dialog rendered over drawer */}
        {showDeleteDialog && (
          <DeleteDialog
            jobTitle={job.title}
            jobCompany={job.company}
            isDeleting={isDeleting}
            deleteError={deleteError}
            onConfirm={handleDeleteConfirm}
            onCancel={() => {
              setShowDeleteDialog(false);
              setDeleteError(null);
            }}
          />
        )}

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border shrink-0">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2
              className="text-base font-semibold text-text-primary truncate leading-snug"
              style={{ letterSpacing: '-0.2px' }}
            >
              {job.title}
            </h2>
            <p className="text-sm text-text-secondary truncate">{job.company}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="shrink-0 p-1.5 rounded text-text-tertiary hover:text-text-secondary hover:bg-surface-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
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

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Job detail sections"
          className="flex gap-0 border-b border-border shrink-0 px-5"
        >
          {(['details', 'kit'] as Tab[]).map((tab) => (
            <button
              key={tab}
              role="tab"
              type="button"
              aria-selected={activeTab === tab}
              aria-controls={`tab-panel-${tab}`}
              id={`tab-${tab}`}
              onClick={() => setActiveTab(tab)}
              className={[
                'px-3 py-3 text-sm font-medium capitalize transition-colors border-b-2 -mb-px',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1',
                activeTab === tab
                  ? 'text-text-primary border-accent'
                  : 'text-text-secondary border-transparent hover:text-text-primary',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {tab === 'details' ? 'Details' : 'Kit'}
            </button>
          ))}
        </div>

        {/* Tab panels */}
        <div className="flex-1 overflow-y-auto">
          {/* Details tab */}
          <div
            role="tabpanel"
            id="tab-panel-details"
            aria-labelledby="tab-details"
            hidden={activeTab !== 'details'}
            className="flex flex-col gap-5 px-5 py-5"
          >
            {/* Title */}
            <FormField
              label="Job Title"
              htmlFor="field-title"
              error={fieldErrors.title}
              required
            >
              <input
                id="field-title"
                type="text"
                value={fields.title}
                onChange={(e) => handleFieldChange('title', e.target.value)}
                maxLength={210}
                aria-required="true"
                aria-invalid={!!fieldErrors.title}
                aria-describedby={fieldErrors.title ? 'error-title' : undefined}
                className={inputClass(!!fieldErrors.title)}
              />
            </FormField>

            {/* Company */}
            <FormField
              label="Company"
              htmlFor="field-company"
              error={fieldErrors.company}
              required
            >
              <input
                id="field-company"
                type="text"
                value={fields.company}
                onChange={(e) => handleFieldChange('company', e.target.value)}
                maxLength={210}
                aria-required="true"
                aria-invalid={!!fieldErrors.company}
                aria-describedby={fieldErrors.company ? 'error-company' : undefined}
                className={inputClass(!!fieldErrors.company)}
              />
            </FormField>

            {/* Location */}
            <FormField
              label="Location"
              htmlFor="field-location"
              error={fieldErrors.location}
            >
              <input
                id="field-location"
                type="text"
                value={fields.location}
                onChange={(e) => handleFieldChange('location', e.target.value)}
                placeholder={emDash}
                maxLength={210}
                aria-invalid={!!fieldErrors.location}
                className={inputClass(!!fieldErrors.location)}
              />
            </FormField>

            {/* Salary */}
            <FormField
              label="Salary"
              htmlFor="field-salary"
              error={fieldErrors.salary}
            >
              <input
                id="field-salary"
                type="text"
                value={fields.salary}
                onChange={(e) => handleFieldChange('salary', e.target.value)}
                placeholder={emDash}
                maxLength={110}
                aria-invalid={!!fieldErrors.salary}
                className={inputClass(!!fieldErrors.salary)}
              />
            </FormField>

            {/* Source URL */}
            <FormField
              label="Job Posting URL"
              htmlFor="field-source-url"
              error={fieldErrors.sourceUrl}
            >
              <input
                id="field-source-url"
                type="url"
                value={fields.sourceUrl}
                onChange={(e) => handleFieldChange('sourceUrl', e.target.value)}
                placeholder={emDash}
                maxLength={2060}
                aria-invalid={!!fieldErrors.sourceUrl}
                aria-describedby={fieldErrors.sourceUrl ? 'error-sourceUrl' : undefined}
                className={inputClass(!!fieldErrors.sourceUrl)}
              />
            </FormField>

            {/* Notes */}
            <FormField
              label="Notes"
              htmlFor="field-notes"
              error={fieldErrors.notes}
              counter={{ current: fields.notes.length, max: 10000 }}
            >
              <textarea
                id="field-notes"
                value={fields.notes}
                onChange={(e) => handleFieldChange('notes', e.target.value)}
                placeholder={emDash}
                rows={4}
                maxLength={10100}
                aria-invalid={!!fieldErrors.notes}
                className={`${inputClass(!!fieldErrors.notes)} resize-y min-h-[96px]`}
              />
            </FormField>

            {/* Description (read-only) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-text-secondary uppercase tracking-wide">
                  Job Description
                </label>
                <span className="text-xs text-text-tertiary">
                  {job.description.length} / 20,000
                </span>
              </div>
              <div
                aria-label="Job description (read-only)"
                className="rounded-input border border-border bg-surface-2 px-3 py-2.5 text-sm text-text-secondary leading-relaxed max-h-[200px] overflow-y-auto whitespace-pre-wrap"
              >
                {job.description.trim() || (
                  <span className="text-text-tertiary">{emDash}</span>
                )}
              </div>
            </div>

            {/* Inline save error */}
            {saveError && (
              <p role="alert" className="text-sm text-error">
                {saveError}
              </p>
            )}

            {/* Action buttons */}
            <div className="flex flex-col gap-3 pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || !isDirty}
                className="w-full px-4 py-2.5 text-sm font-semibold bg-accent hover:bg-accent-hover text-white rounded-button transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
              >
                {isSaving ? 'Saving…' : 'Save Changes'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowDeleteDialog(true);
                  setDeleteError(null);
                }}
                disabled={isSaving}
                className="w-full px-4 py-2.5 text-sm font-semibold bg-error/10 text-error border border-error/30 rounded-button hover:bg-error/20 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2 focus-visible:ring-offset-surface-1"
              >
                Delete Job
              </button>
            </div>
          </div>

          {/* Kit tab */}
          <div
            role="tabpanel"
            id="tab-panel-kit"
            aria-labelledby="tab-kit"
            hidden={activeTab !== 'kit'}
          >
            <KitTabPanel
              jobId={job.id}
              initialKit={kit}
              onKitGenerated={onKitGenerated}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Helper components ────────────────────────────────────────────────────────

function inputClass(hasError: boolean): string {
  return [
    'w-full rounded-input border bg-surface-2 px-3 py-2.5 text-sm text-text-primary',
    'placeholder:text-text-tertiary',
    'focus:outline-none focus:ring-2 focus:ring-accent-focus focus:border-transparent',
    'transition-colors',
    hasError
      ? 'border-error focus:ring-error'
      : 'border-border',
  ]
    .filter(Boolean)
    .join(' ');
}

interface FormFieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  required?: boolean;
  counter?: { current: number; max: number };
  children: React.ReactNode;
}

function FormField({
  label,
  htmlFor,
  error,
  required,
  counter,
  children,
}: FormFieldProps) {
  const errorId = `error-${htmlFor}`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={htmlFor}
          className="text-xs font-medium text-text-secondary uppercase tracking-wide"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-error" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {counter && (
          <span
            className={`text-xs tabular-nums ${
              counter.current > counter.max
                ? 'text-error'
                : 'text-text-tertiary'
            }`}
            aria-live="polite"
          >
            {counter.current.toLocaleString()} / {counter.max.toLocaleString()}
          </span>
        )}
      </div>
      {children}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-error">
          {error}
        </p>
      )}
    </div>
  );
}
