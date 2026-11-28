import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useToasts } from "@/stores/toasts";

export function Toaster() {
  const items = useToasts((s) => s.items);
  const dismiss = useToasts((s) => s.dismiss);

  return (
    <div aria-live="polite" className="fixed bottom-4 right-4 z-[100] flex w-80 flex-col gap-2">
      {items.map((toast) => (
        <div
          key={toast.id}
          className="toast-enter flex items-start gap-2.5 rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs text-slate-200 shadow-2xl"
        >
          {toast.kind === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span className="flex-1 break-words">{toast.message}</span>
          <button
            type="button"
            aria-label="Закрити сповіщення"
            onClick={() => dismiss(toast.id)}
            className="text-slate-500 hover:text-slate-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
