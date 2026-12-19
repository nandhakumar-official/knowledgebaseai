import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastInput {
  type: ToastType;
  title: string;
  message: string;
  bullets?: string[];
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
}

interface ToastContextValue {
  showToast: (toast: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  dismissToast: () => {},
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

/**
 * Normalizes API or runtime errors into plain-English copy suitable for toast alerts.
 */
export function formatFriendlyError(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  const status =
    err && typeof err === 'object' && 'status' in err && typeof err.status === 'number'
      ? err.status
      : undefined;

  if (err instanceof Error) {
    const trimmed = err.message.trim();
    const lower = trimmed.toLowerCase();

    if (
      lower.includes('failed to fetch') ||
      lower.includes('networkerror') ||
      lower.includes('econnrefused') ||
      lower.includes('load failed')
    ) {
      return 'Unable to connect to the server. Please check your internet connection and try again.';
    }

    if (
      !trimmed ||
      trimmed.startsWith('Request failed with status') ||
      trimmed.startsWith('{') ||
      /Gemini (request|embedding request) failed \(\d+\)/i.test(trimmed)
    ) {
      if (status === 429) {
        return 'The AI service is busy right now. Please wait a few seconds and try again.';
      }
      if (status === 502 || status === 503 || status === 504) {
        return 'The AI or backend service is temporarily unavailable. Please try again in a moment.';
      }
      if (status === 401) {
        return 'Your session has expired or your sign-in details are incorrect. Please sign in again.';
      }
      return fallback;
    }

    if (status === 429 && !lower.includes('wait')) {
      return 'The AI service is busy right now. Please wait a few seconds and try again.';
    }

    return trimmed;
  }

  return fallback;
}

/**
 * Fires a single friendly error toast whenever an async query error transitions to non-null.
 */
export function useErrorToast(error: unknown, title: string, fallback?: string): void {
  const { showToast } = useToast();
  const lastErrorRef = useRef<unknown>(null);

  useEffect(() => {
    if (error && error !== lastErrorRef.current) {
      lastErrorRef.current = error;
      showToast({
        type: 'error',
        title,
        message: formatFriendlyError(error, fallback),
      });
    } else if (!error) {
      lastErrorRef.current = null;
    }
  }, [error, fallback, showToast, title]);
}

const STYLE_MAP: Record<
  ToastType,
  { border: string; bg: string; iconClass: string; titleClass: string }
> = {
  success: {
    border: 'border-emerald-200 dark:border-emerald-800/80',
    bg: 'bg-white dark:bg-slate-900',
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    titleClass: 'text-emerald-900 dark:text-emerald-200',
  },
  error: {
    border: 'border-rose-200 dark:border-rose-800/80',
    bg: 'bg-rose-50 dark:bg-rose-950/90',
    iconClass: 'text-rose-600 dark:text-rose-400',
    titleClass: 'text-rose-900 dark:text-rose-200',
  },
  info: {
    border: 'border-indigo-200 dark:border-indigo-800/80',
    bg: 'bg-white dark:bg-slate-900',
    iconClass: 'text-indigo-600 dark:text-indigo-400',
    titleClass: 'text-indigo-950 dark:text-indigo-200',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (input: ToastInput) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = { ...input, id };
      setToasts((prev) => [...prev.slice(-3), item]);

      const duration = input.durationMs ?? (input.type === 'error' ? 7000 : 5000);
      if (duration > 0) {
        setTimeout(() => {
          dismissToast(id);
        }, duration);
      }
    },
    [dismissToast],
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      <div
        aria-live="polite"
        className="pointer-events-none fixed top-16 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 sm:right-6"
      >
        {toasts.map((toast) => {
          const style = STYLE_MAP[toast.type];
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? AlertCircle
                : Info;

          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto rounded-xl border p-4 shadow-lg ring-1 ring-black/5 ${style.border} ${style.bg}`}
            >
              <div className="flex items-start gap-3">
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold ${style.titleClass}`}>{toast.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {toast.message}
                  </p>

                  {toast.bullets && toast.bullets.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                      {toast.bullets.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Close notification"
                  className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
