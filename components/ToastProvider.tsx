'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

type ToastType = 'success' | 'error';

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showSuccess: (message: string) => void;
  showError: (message: string) => void;
  dismiss: (id: string) => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_TOASTS = 3;
const AUTO_DISMISS_MS = 5000;

// ─── Provider ─────────────────────────────────────────────────────────────────

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Track timers so we can clear them on manual dismiss
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    // Clear the auto-dismiss timer if it exists
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message: string, type: ToastType) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setToasts((prev) => {
        const next = [...prev, { id, message, type }];
        // Enforce max 3 — drop the oldest when a 4th arrives
        if (next.length > MAX_TOASTS) {
          const removed = next.shift()!;
          // Clean up any pending timer for the evicted toast
          const evictedTimer = timers.current.get(removed.id);
          if (evictedTimer !== undefined) {
            clearTimeout(evictedTimer);
            timers.current.delete(removed.id);
          }
        }
        return next;
      });

      // Schedule auto-dismiss
      const timer = setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const showSuccess = useCallback(
    (message: string) => addToast(message, 'success'),
    [addToast],
  );

  const showError = useCallback(
    (message: string) => addToast(message, 'error'),
    [addToast],
  );

  // Clear all timers on unmount
  useEffect(() => {
    const currentTimers = timers.current;
    return () => {
      currentTimers.forEach((timer) => clearTimeout(timer));
      currentTimers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showSuccess, showError, dismiss }}>
      {children}

      {/* Toast stack — fixed bottom-right */}
      {toasts.length > 0 && (
        <div
          role="region"
          aria-live="polite"
          aria-label="Notifications"
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 items-end"
        >
          {toasts.map((toast) => (
            <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

// ─── Individual toast item ─────────────────────────────────────────────────────

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: Toast;
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      role="alert"
      className={[
        // Base layout
        'flex items-start gap-3 px-4 py-3 min-w-[260px] max-w-sm',
        // Design-token styling — surface-3 bg, hairline border, card radius, no shadow
        'bg-surface-3 border border-border rounded-card',
        // Text colour per type
        toast.type === 'success' ? 'text-success' : 'text-error',
        // Subtle entrance feel
        'transition-opacity duration-200',
      ].join(' ')}
    >
      {/* Icon */}
      <span className="mt-0.5 shrink-0 text-base leading-none" aria-hidden>
        {toast.type === 'success' ? '✓' : '✕'}
      </span>

      {/* Message */}
      <p className="flex-1 text-sm leading-snug break-words">{toast.message}</p>

      {/* Dismiss button */}
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="shrink-0 ml-1 p-0.5 rounded text-text-tertiary hover:text-text-secondary transition-colors"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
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
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a <ToastProvider>');
  }
  return ctx;
}
