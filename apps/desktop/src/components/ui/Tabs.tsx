import { useState, type ReactNode } from "react";

export interface TabItem {
  key: string;
  label: string;
  empty?: boolean;
  emptyText?: string;
  content: ReactNode;
}

/** Вкладки з індикатором, що плавно переїжджає між кнопками рівної ширини. */
export function Tabs({ items }: { items: TabItem[] }) {
  const [activeKey, setActiveKey] = useState(items[0]?.key);
  const index = Math.max(
    0,
    items.findIndex((item) => item.key === activeKey)
  );
  const active = items[index];

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        className="relative inline-grid auto-cols-[10rem] grid-flow-col rounded-xl border border-slate-800 bg-slate-900/70 p-1"
      >
        <div
          aria-hidden="true"
          className="absolute bottom-1 left-1 top-1 w-40 rounded-lg bg-indigo-600 transition-transform duration-300 ease-out"
          style={{ transform: `translateX(${index * 10}rem)` }}
        />
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={item.key === active?.key}
            onClick={() => setActiveKey(item.key)}
            className={`relative rounded-lg py-1.5 text-xs font-medium transition-colors duration-300 ${
              item.key === active?.key ? "text-white" : "text-slate-400 hover:text-slate-100"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {active && (
        <div key={active.key} role="tabpanel" className="page-enter space-y-5">
          {active.empty ? (
            <div className="card p-8 text-center text-xs text-slate-500">{active.emptyText}</div>
          ) : (
            active.content
          )}
        </div>
      )}
    </div>
  );
}
