import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";

export type ToastTone = "info" | "ok" | "warn" | "err";

export interface ToastInput {
  readonly title: string;
  readonly description?: string | undefined;
  readonly tone?: ToastTone | undefined;
  readonly durationMs?: number | undefined;
}

interface ToastRecord extends ToastInput {
  readonly id: number;
}

interface ToastContextValue {
  push: (toast: ToastInput) => void;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue>({
  push: () => {},
  dismiss: () => {},
});

function glyphForTone(tone: ToastTone): NerdGlyphName {
  switch (tone) {
    case "ok":
      return "pass";
    case "warn":
      return "warning";
    case "err":
      return "error";
    case "info":
      return "info";
  }
}

let nextToastId = 1;

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toasts, setToasts] = useState<readonly ToastRecord[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (input: ToastInput) => {
      const id = nextToastId++;
      const duration = input.durationMs ?? 3200;
      setToasts((prev) => [...prev.slice(-3), { ...input, id }]);
      if (duration > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, duration);
      }
    },
    [],
  );

  const value = useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="ui-toast-region"
        role="region"
        aria-label="Notifications"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const tone = toast.tone ?? "info";
          return (
            <div
              key={toast.id}
              className="ui-toast"
              data-tone={tone}
              data-multiline={toast.description ? "true" : undefined}
            >
              <NerdGlyph name={glyphForTone(tone)} size="lg" className="ui-toast-glyph" />
              <div className="ui-toast-body">
                <div className="ui-toast-title">{toast.title}</div>
                {toast.description && (
                  <div className="ui-toast-desc">{toast.description}</div>
                )}
              </div>
              <button
                type="button"
                className="ui-toast-close"
                aria-label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
              >
                <NerdGlyph name="close" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
