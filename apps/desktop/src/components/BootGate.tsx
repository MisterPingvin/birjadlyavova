import { useCallback, useEffect, useState, type ReactNode } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Activity, AlertCircle, Check, Loader2, RefreshCw } from "lucide-react";

const STEPS = [
  { key: "docker", label: "Запуск Docker" },
  { key: "database", label: "База даних і кеш" },
  { key: "migrate", label: "Оновлення схеми даних" },
  { key: "api", label: "Аналітичний сервер" },
] as const;

/**
 * У десктопній програмі показує екран запуску, доки не піднімуться локальні сервіси.
 * У браузері (режим розробки) одразу показує застосунок.
 */
export function BootGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(() => !isTauri());
  const [step, setStep] = useState("docker");
  const [error, setError] = useState<string | null>(null);

  const boot = useCallback(async () => {
    setError(null);
    setStep("docker");
    try {
      await invoke("boot_backend");
      setReady(true);
    } catch (err) {
      setError(String(err));
    }
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    // Підписка має стати активною до старту, інакше перші кроки загубляться.
    const subscription = listen<{ step: string }>("boot-progress", (event) =>
      setStep(event.payload.step)
    );
    void subscription.then(boot);
    return () => {
      void subscription.then((unlisten) => unlisten());
    };
  }, [boot]);

  if (ready) {
    return <div className="app-enter flex min-w-0 flex-1">{children}</div>;
  }

  // Крок "seed" виконується вже після старту API.
  const found = STEPS.findIndex((s) => s.key === step);
  const current = found === -1 ? STEPS.length - 1 : found;

  return (
    <main className="flex-1 flex items-center justify-center p-6">
      <div className="boot-card w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="boot-logo rounded-xl bg-indigo-600 p-3">
            <Activity className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">FinSight AI</h1>
            <p className="text-xs text-slate-400">Аналіз і прогнозування фінансових активів</p>
          </div>
        </div>

        <ol className="mt-8 space-y-3" aria-live="polite">
          {STEPS.map((item, index) => {
            const done = index < current;
            const active = index === current;
            return (
              <li
                key={item.key}
                className={`flex items-center gap-3 text-sm transition-colors duration-500 ${
                  done || active ? "text-slate-100" : "text-slate-600"
                }`}
              >
                <span className="flex w-5 h-5 items-center justify-center">
                  {done ? (
                    <Check className="boot-pop w-4 h-4 text-emerald-400" />
                  ) : active && error ? (
                    <AlertCircle className="boot-pop w-4 h-4 text-rose-400" />
                  ) : active ? (
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-700" />
                  )}
                </span>
                {item.label}
              </li>
            );
          })}
        </ol>

        <div className="mt-6 h-1 overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${
              error ? "bg-rose-500" : "bg-indigo-500"
            }`}
            style={{ width: `${((current + 0.5) / STEPS.length) * 100}%` }}
          />
        </div>

        {error && (
          <div className="boot-card mt-6">
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-[11px] text-rose-200">
              {error}
            </pre>
            <button
              type="button"
              onClick={() => void boot()}
              className="mt-3 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Повторити
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
