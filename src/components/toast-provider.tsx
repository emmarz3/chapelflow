import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { AlertCircle, Check } from "lucide-react";

interface ToastItem {
  id: number;
  message: string;
  tone: "success" | "error";
}

const ToastContext = createContext<(message: string, tone?: ToastItem["tone"]) => void>(() => undefined);
let nextToastId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const show = useMemo(
    () => (message: string, tone: ToastItem["tone"] = "success") => {
      const id = nextToastId++;
      setToasts((items) => [...items, { id, message, tone }]);
      window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 4000);
    },
    [],
  );

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast--${toast.tone}`}>
            {toast.tone === "success" ? <Check aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
