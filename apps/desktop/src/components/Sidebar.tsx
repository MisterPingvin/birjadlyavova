import { useState } from "react";
import {
  BarChart3,
  Briefcase,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  Moon,
  Settings2,
  Sun,
} from "lucide-react";
import { CURRENT_API_BASE_URL, getStoredApiBaseUrl, setStoredApiBaseUrl } from "@/lib/api";
import { useTheme } from "@/stores/theme";

export const TABS = [
  { key: "overview", label: "Огляд", icon: LayoutDashboard },
  { key: "market", label: "Ринок і прогноз", icon: BarChart3 },
  { key: "backtest", label: "Backtest Lab", icon: FlaskConical },
  { key: "portfolio", label: "Портфель і ризик", icon: Briefcase },
  { key: "quality", label: "Якість моделей", icon: Gauge },
] as const;

export type ActiveTab = (typeof TABS)[number]["key"];

const ITEM_HEIGHT = 44;

export function Sidebar({
  activeTab,
  onSelect,
  apiStatus,
  settingsOpen,
  onSettingsOpenChange,
}: {
  activeTab: ActiveTab;
  onSelect: (tab: ActiveTab) => void;
  apiStatus: "online" | "offline" | "checking";
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
}) {
  const { theme, toggle } = useTheme();
  const [apiUrlInput, setApiUrlInput] = useState(
    () => getStoredApiBaseUrl() ?? CURRENT_API_BASE_URL
  );
  const activeIndex = TABS.findIndex((t) => t.key === activeTab);

  return (
    <aside className="relative z-20 flex w-52 shrink-0 flex-col border-r border-slate-800 bg-slate-900/60 p-3">
      <div className="px-2 pb-5 pt-1">
        <div className="text-base font-semibold tracking-tight text-slate-50">FinSight AI</div>
        <div className="text-[11px] text-slate-500">Аналітика фінансових активів</div>
      </div>

      <nav className="relative">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 rounded-lg bg-indigo-600 shadow-lg shadow-indigo-600/25 transition-transform duration-300 ease-out"
          style={{ height: ITEM_HEIGHT, transform: `translateY(${activeIndex * ITEM_HEIGHT}px)` }}
        />
        {TABS.map(({ key, label, icon: Icon }, index) => (
          <button
            key={key}
            type="button"
            title={`${label} (Ctrl+${index + 1})`}
            aria-current={key === activeTab ? "page" : undefined}
            onClick={() => onSelect(key)}
            style={{ height: ITEM_HEIGHT }}
            className={`relative flex w-full items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors duration-300 ${
              key === activeTab ? "text-white" : "text-slate-400 hover:text-slate-100"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </nav>

      <div className="relative mt-auto space-y-1 text-xs">
        <button
          type="button"
          onClick={toggle}
          title="Змінити тему (Ctrl+Shift+L)"
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          {theme === "dark" ? "Світла тема" : "Темна тема"}
        </button>
        <button
          type="button"
          onClick={() => onSettingsOpenChange(!settingsOpen)}
          title={`Налаштувати сервер API (${CURRENT_API_BASE_URL})`}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          <span className="flex w-4 justify-center">
            <span
              className={`h-2 w-2 rounded-full ${
                apiStatus === "online" ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
              }`}
            />
          </span>
          Сервер:{" "}
          {apiStatus === "checking" ? "перевірка" : apiStatus === "online" ? "онлайн" : "офлайн"}
          <Settings2 className="ml-auto w-3.5 h-3.5" />
        </button>

        {settingsOpen && (
          <div className="toast-enter absolute bottom-0 left-full z-50 ml-5 w-80 space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Адреса сервера API</span>
              <button
                type="button"
                onClick={() => onSettingsOpenChange(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                Закрити
              </button>
            </div>
            <input
              type="url"
              value={apiUrlInput}
              onChange={(e) => setApiUrlInput(e.target.value)}
              placeholder="http://localhost:8000"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <p className="text-[11px] leading-relaxed text-slate-400">
              Для локального запуску залиште{" "}
              <code className="text-slate-300">http://localhost:8000</code>.
            </p>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setStoredApiBaseUrl("");
                  window.location.reload();
                }}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-slate-300 hover:bg-slate-800"
              >
                Скинути
              </button>
              <button
                type="button"
                onClick={() => {
                  setStoredApiBaseUrl(apiUrlInput);
                  window.location.reload();
                }}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-500"
              >
                Зберегти
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
