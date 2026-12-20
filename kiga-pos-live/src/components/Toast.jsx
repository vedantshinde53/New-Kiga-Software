import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);

  const dismiss = useCallback((id) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (type, title, message, ms = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setItems((prev) => [...prev.slice(-4), { id, type, title, message }]);
      setTimeout(() => dismiss(id), ms);
    },
    [dismiss]
  );

  const api = {
    success: (title, msg, ms) => push('success', title, msg, ms),
    error: (title, msg, ms) => push('error', title, msg, ms ?? 5500),
    warning: (title, msg, ms) => push('warning', title, msg, ms ?? 5000),
    info: (title, msg, ms) => push('info', title, msg, ms),
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none no-print">
        {items.map((t) => {
          const style = {
            success: 'bg-white border-emerald-200 text-emerald-950',
            error: 'bg-white border-rose-200 text-rose-950',
            warning: 'bg-amber-50 border-amber-300 text-amber-950',
            info: 'bg-white border-teal-200 text-slate-900',
          }[t.type];
          const Icon = {
            success: CheckCircle2,
            error: XCircle,
            warning: AlertTriangle,
            info: Info,
          }[t.type];
          const iconColor = {
            success: 'text-emerald-600',
            error: 'text-rose-600',
            warning: 'text-amber-600',
            info: 'text-[#0F9D9A]',
          }[t.type];

          return (
            <div
              key={t.id}
              className={`pointer-events-auto animate-toast-in rounded-2xl border p-3.5 shadow-lg shadow-slate-900/10 flex items-start gap-2.5 ${style}`}
            >
              <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-extrabold leading-snug">{t.title}</p>
                {t.message && <p className="text-[11px] opacity-80 mt-0.5 leading-snug break-words">{t.message}</p>}
              </div>
              <button onClick={() => dismiss(t.id)} className="p-0.5 text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
