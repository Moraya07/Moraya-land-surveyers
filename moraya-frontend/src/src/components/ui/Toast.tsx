import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/cn';

type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export interface ToastProviderProps {
  children: ReactNode;
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timers = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);

    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }

    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (type: ToastType, message: string) => {
      const id = ++nextId.current;
      const duration = type === 'error' ? 6000 : 4000;

      setToasts((current) => [
        ...current,
        {
          id,
          type,
          message,
        },
      ]);

      const timer = window.setTimeout(() => {
        dismiss(id);
      }, duration);

      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const success = useCallback(
    (message: string) => addToast('success', message),
    [addToast],
  );

  const error = useCallback(
    (message: string) => addToast('error', message),
    [addToast],
  );

  const info = useCallback(
    (message: string) => addToast('info', message),
    [addToast],
  );

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      timers.current.clear();
    },
    [],
  );

  const value = useMemo(
    () => ({
      success,
      error,
      info,
    }),
    [success, error, info],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        aria-relevant="additions removals"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-[70] flex flex-col items-center gap-2 px-3 sm:bottom-5 sm:items-end sm:px-5"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? XCircle
                : Info;

          return (
            <div
              key={toast.id}
              role="status"
              className={cn(
                'pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-lg border bg-surface px-3 py-3 shadow-lg',
                toast.type === 'success' && 'border-ok/40',
                toast.type === 'error' && 'border-bad/40',
                toast.type === 'info' && 'border-line',
              )}
            >
              <Icon
                size={19}
                aria-hidden="true"
                className={cn(
                  'mt-0.5 shrink-0',
                  toast.type === 'success' && 'text-ok',
                  toast.type === 'error' && 'text-bad',
                  toast.type === 'info' && 'text-muted',
                )}
              />

              <p className="min-w-0 flex-1 break-words text-sm text-ink">
                {toast.message}
              </p>

              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
                className="touch inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-ink"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error('useToast must be used within ToastProvider.');
  }

  return context;
}