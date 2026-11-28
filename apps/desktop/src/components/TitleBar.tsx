import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Activity, Minus, Square, X } from "lucide-react";

const BUTTON = "flex h-9 w-12 items-center justify-center text-slate-400 transition-colors";

/** Власний заголовок вікна. У браузері не показується. */
export function TitleBar() {
  if (!isTauri()) return null;
  const win = getCurrentWindow();

  return (
    <div
      data-tauri-drag-region
      className="flex h-9 shrink-0 select-none items-center justify-between border-b border-slate-800 bg-slate-900"
    >
      <div className="pointer-events-none flex items-center gap-2 pl-3 text-xs font-medium text-slate-300">
        <Activity className="w-4 h-4 text-indigo-400" />
        <span>FinSight AI</span>
      </div>
      <div className="flex">
        <button type="button" aria-label="Згорнути" onClick={() => void win.minimize()} className={`${BUTTON} hover:bg-slate-800`}>
          <Minus className="w-4 h-4" />
        </button>
        <button type="button" aria-label="Розгорнути" onClick={() => void win.toggleMaximize()} className={`${BUTTON} hover:bg-slate-800`}>
          <Square className="w-3 h-3" />
        </button>
        <button type="button" aria-label="Закрити" onClick={() => void win.close()} className={`${BUTTON} hover:bg-rose-600 hover:text-white`}>
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
