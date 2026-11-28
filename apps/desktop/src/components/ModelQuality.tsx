import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatDateTime } from "@finsight/shared";
import { Check, Minus, X } from "lucide-react";
import { apiClient } from "@/lib/api";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

interface ClassifierMetrics {
  macro_f1?: number;
  balanced_accuracy?: number;
  mcc?: number;
  log_loss?: number;
  brier_score?: number;
  ece_10?: number;
  confusion_matrix?: number[][];
}

interface TradingMetrics {
  total_return?: number;
  sharpe?: number;
  max_drawdown?: number;
  trades_count?: number;
}

/** Структура поля `metrics`, яке записує scripts/train_models.py. */
interface ModelMetrics {
  acceptance_checks?: {
    A1_leakage_guard_ok?: boolean;
    A2_beats_majority_by_005_folds?: string;
    A4_ece_le_005?: boolean;
    A5_conformal_cov_075_085?: boolean;
  };
  oos_classification?: {
    n_folds?: number;
    n_oos_samples?: number;
    conformal_coverage?: { mean: number; ci_low: number; ci_high: number };
    models?: Record<string, ClassifierMetrics>;
  };
  oos_backtest?: {
    strategy?: TradingMetrics;
    buy_and_hold?: TradingMetrics;
    ema_crossover?: TradingMetrics;
    random_benchmark?: {
      n_seeds?: number;
      total_return_mean?: number;
      sharpe_mean?: number;
      max_drawdown_mean?: number;
    };
    acceptance_a3?: {
      sharpe_gt_zero?: boolean;
      beats_bh_half_folds?: boolean;
      folds_beating_bh_sharpe?: string;
    };
  };
}

type Verdict = "pass" | "fail" | "unknown";

interface Criterion {
  id: string;
  title: string;
  threshold: string;
  result: string;
  verdict: Verdict;
}

const CLASSIFIERS = [
  { key: "majority", label: "Мажоритарний клас" },
  { key: "logreg", label: "Логістична регресія" },
  { key: "lgbm_raw", label: "LightGBM без калібрування" },
  { key: "lgbm_calibrated", label: "LightGBM калібрована" },
] as const;

const CLASSIFIER_COLUMNS: ReadonlyArray<{
  key: Exclude<keyof ClassifierMetrics, "confusion_matrix">;
  label: string;
  lowerIsBetter?: boolean;
}> = [
  { key: "macro_f1", label: "Macro-F1" },
  { key: "balanced_accuracy", label: "Balanced acc." },
  { key: "mcc", label: "MCC" },
  { key: "log_loss", label: "Log loss", lowerIsBetter: true },
  { key: "brier_score", label: "Brier", lowerIsBetter: true },
  { key: "ece_10", label: "ECE", lowerIsBetter: true },
];

// Порядок класів у матриці помилок, яку повертає навчальний конвеєр.
const CLASS_LABELS = ["SELL", "HOLD", "BUY"];

const num = (v: number | undefined, digits = 4) => (v == null ? "—" : v.toFixed(digits));
const pct = (v: number | undefined) => (v == null ? "—" : `${(v * 100).toFixed(2)}%`);
const verdictOf = (v: boolean | undefined): Verdict =>
  v == null ? "unknown" : v ? "pass" : "fail";

/** Критерії та пороги з docs/04-ml-pipeline.md. */
function buildCriteria(m: ModelMetrics): Criterion[] {
  const checks = m.acceptance_checks ?? {};
  const a3 = m.oos_backtest?.acceptance_a3;
  const calibrated = m.oos_classification?.models?.lgbm_calibrated;
  const coverage = m.oos_classification?.conformal_coverage?.mean;

  const folds = checks.A2_beats_majority_by_005_folds;
  const [won, total] = (folds ?? "").split("/").map(Number);
  // Поріг «4 з 5» не визначений для іншої кількості фолдів.
  const a2: Verdict = total === 5 && won !== undefined ? verdictOf(won >= 4) : "unknown";
  const a3Verdict: Verdict = a3
    ? verdictOf(Boolean(a3.sharpe_gt_zero && a3.beats_bh_half_folds))
    : "unknown";

  return [
    {
      id: "A1",
      title: "Відсутність витоку даних",
      threshold: "Leakage-тести та ручний перегляд ознак",
      result: checks.A1_leakage_guard_ok
        ? "Автоматичну перевірку пройдено; ручний перегляд окремо"
        : "—",
      verdict: verdictOf(checks.A1_leakage_guard_ok),
    },
    {
      id: "A2",
      title: "Перевага над базовою моделлю",
      threshold: "Macro-F1 ≥ базова + 0.05 на ≥ 4 з 5 фолдів",
      result: folds ? `Фолдів із перевагою: ${folds}` : "—",
      verdict: a2,
    },
    {
      id: "A3",
      title: "Торговельна цінність",
      threshold: "Sharpe > 0 і краще за buy&hold у ≥ 50% фолдів",
      result: a3
        ? `Sharpe ${num(m.oos_backtest?.strategy?.sharpe, 2)}; краще за buy&hold: ${a3.folds_beating_bh_sharpe ?? "—"}`
        : "—",
      verdict: a3Verdict,
    },
    {
      id: "A4",
      title: "Калібрування ймовірностей",
      threshold: "ECE ≤ 0.05",
      result: `ECE ${num(calibrated?.ece_10)}`,
      verdict: verdictOf(checks.A4_ece_le_005),
    },
    {
      id: "A5",
      title: "Коридор ціни",
      threshold: "Покриття 80% інтервалу в межах 75–85%",
      result: `Покриття ${pct(coverage)}`,
      verdict: verdictOf(checks.A5_conformal_cov_075_085),
    },
    {
      id: "A6",
      title: "Швидкість прогнозу",
      threshold: "p95 ≤ 500 мс на CPU",
      result: "Не зберігається в метриках моделі",
      verdict: "unknown",
    },
    {
      id: "A7",
      title: "Відтворюваність",
      threshold: "Повторний запуск дає ті самі метрики (±1e-4)",
      result: "Не зберігається в метриках моделі",
      verdict: "unknown",
    },
  ];
}

const VERDICTS = {
  pass: { label: "Виконано", icon: Check, style: "bg-emerald-500/15 text-emerald-400" },
  fail: { label: "Не виконано", icon: X, style: "bg-rose-500/15 text-rose-400" },
  unknown: { label: "Не оцінено", icon: Minus, style: "bg-slate-800 text-slate-400" },
} as const;

function ClassifierTable({ models }: { models: Record<string, ClassifierMetrics> }) {
  // Найкраще значення в кожній колонці виділяється, хай яка модель його показала.
  const best = Object.fromEntries(
    CLASSIFIER_COLUMNS.map(({ key, lowerIsBetter }) => {
      const values = CLASSIFIERS.map((c) => models[c.key]?.[key]).filter(
        (v): v is number => typeof v === "number"
      );
      return [key, lowerIsBetter ? Math.min(...values) : Math.max(...values)];
    })
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400">
            <th className="py-2 pr-3 font-medium">Модель</th>
            {CLASSIFIER_COLUMNS.map((col) => (
              <th key={col.key} className="px-3 py-2 text-right font-medium">
                {col.label} {col.lowerIsBetter ? "↓" : "↑"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">
          {CLASSIFIERS.map((c) => (
            <tr key={c.key} className="text-slate-300">
              <td className="py-2 pr-3">{c.label}</td>
              {CLASSIFIER_COLUMNS.map((col) => {
                const value = models[c.key]?.[col.key];
                return (
                  <td
                    key={col.key}
                    className={`px-3 py-2 text-right font-mono ${
                      value === best[col.key] ? "font-bold text-emerald-400" : ""
                    }`}
                  >
                    {num(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ConfusionMatrix({ matrix }: { matrix: number[][] }) {
  return (
    <table className="w-full border-separate border-spacing-1 text-center text-xs">
      <thead>
        <tr className="text-slate-400">
          <th className="text-left font-medium">Факт ↓ / прогноз →</th>
          {CLASS_LABELS.map((label) => (
            <th key={label} className="font-medium">
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {matrix.map((row, i) => {
          const total = row.reduce((a, b) => a + b, 0) || 1;
          return (
            <tr key={CLASS_LABELS[i]}>
              <th className="text-left font-medium text-slate-400">{CLASS_LABELS[i]}</th>
              {row.map((count, j) => (
                <td
                  key={CLASS_LABELS[j]}
                  title={`${count} спостережень`}
                  className="rounded-md py-2 font-mono text-slate-50"
                  style={{ backgroundColor: `rgb(99 102 241 / ${0.08 + (count / total) * 0.6})` }}
                >
                  {((count / total) * 100).toFixed(0)}%
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TradingTable({ backtest }: { backtest: NonNullable<ModelMetrics["oos_backtest"]> }) {
  const random = backtest.random_benchmark;
  const rows = [
    { label: "Стратегія LightGBM", data: backtest.strategy },
    { label: "Buy & Hold", data: backtest.buy_and_hold },
    { label: "Перетин EMA", data: backtest.ema_crossover },
    {
      label: `Випадкова (середнє, ${random?.n_seeds ?? "—"} запусків)`,
      data: random && {
        total_return: random.total_return_mean,
        sharpe: random.sharpe_mean,
        max_drawdown: random.max_drawdown_mean,
      },
    },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-800 text-slate-400">
            <th className="py-2 pr-3 font-medium">Стратегія</th>
            <th className="px-3 py-2 text-right font-medium">Дохідність</th>
            <th className="px-3 py-2 text-right font-medium">Sharpe</th>
            <th className="px-3 py-2 text-right font-medium">Макс. просадка</th>
            <th className="px-3 py-2 text-right font-medium">Угод</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">
          {rows.map(({ label, data }) => (
            <tr key={label} className="text-slate-300">
              <td className="py-2 pr-3">{label}</td>
              <td
                className={`px-3 py-2 text-right font-mono ${
                  (data?.total_return ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {pct(data?.total_return)}
              </td>
              <td className="px-3 py-2 text-right font-mono">{num(data?.sharpe, 2)}</td>
              <td className="px-3 py-2 text-right font-mono">{pct(data?.max_drawdown)}</td>
              <td className="px-3 py-2 text-right font-mono">
                {data && "trades_count" in data ? data.trades_count : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ModelQuality() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const modelsQuery = useQuery({
    queryKey: ["models"],
    queryFn: async () => (await apiClient.GET("/api/v1/models")).data ?? [],
  });

  const models = [...(modelsQuery.data ?? [])]
    .filter((m) => m.status !== "archived")
    .sort((a, b) => (a.symbol ?? "").localeCompare(b.symbol ?? ""));
  const model = models.find((m) => m.id === selectedId) ?? models[0];
  const metrics = (model?.metrics ?? {}) as ModelMetrics;
  const criteria = buildCriteria(metrics);
  const passed = criteria.filter((c) => c.verdict === "pass").length;
  const failed = criteria.filter((c) => c.verdict === "fail").length;
  const classification = metrics.oos_classification;
  const matrix = classification?.models?.lgbm_calibrated?.confusion_matrix;

  return (
    <main className="grid grid-cols-12 gap-5 p-6">
      <PageHeader
        title="Якість моделей"
        subtitle="Оцінка на відкладених даних (purged walk-forward) за критеріями приймання проєкту"
      />

      {modelsQuery.isLoading ? (
        <Skeleton className="col-span-12 h-72" />
      ) : modelsQuery.isError ? (
        <div className="card col-span-12 p-8 text-center text-sm text-rose-400">
          Не вдалося отримати список моделей.
        </div>
      ) : !model ? (
        <div className="card col-span-12 p-8 text-center text-sm text-slate-500">
          Навчених моделей ще немає. Запустіть <code>scripts/train_models.py</code>.
        </div>
      ) : (
        <>
          <div className="col-span-12 grid grid-cols-1 gap-3 md:grid-cols-3">
            {models.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={m.id === model.id}
                onClick={() => setSelectedId(m.id)}
                className={`card card-hover p-4 text-left ${
                  m.id === model.id ? "!border-indigo-500 !bg-indigo-600/15" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-50">
                    {m.symbol} {m.timeframe}
                  </span>
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                    {m.status}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {m.name} v{m.semver}
                </div>
                <div className="text-[11px] text-slate-500">
                  Дані до {m.train_data_end ? formatDateTime(m.train_data_end) : "—"}
                </div>
              </button>
            ))}
          </div>

          <div key={model.id} className="page-enter col-span-12 grid grid-cols-12 gap-5">
            <section className="card col-span-12 space-y-3 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-200">Критерії приймання</h2>
                <span className="text-xs text-slate-400">
                  Виконано: {passed} · не виконано: {failed} · не оцінено:{" "}
                  {criteria.length - passed - failed}
                </span>
              </div>
              <ul className="stagger divide-y divide-slate-800/60">
                {criteria.map((c) => {
                  const v = VERDICTS[c.verdict];
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5 text-xs">
                      <span className="w-7 font-mono font-bold text-slate-300">{c.id}</span>
                      <span className="min-w-[14rem] flex-1">
                        <span className="block font-medium text-slate-200">{c.title}</span>
                        <span className="text-slate-500">{c.threshold}</span>
                      </span>
                      <span className="flex-1 text-slate-300">{c.result}</span>
                      <span
                        className={`inline-flex w-28 items-center justify-center gap-1 rounded-md py-1 font-medium ${v.style}`}
                      >
                        <v.icon className="w-3.5 h-3.5" />
                        {v.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="card col-span-12 space-y-3 p-5">
              <h2 className="text-sm font-semibold text-slate-200">
                Класифікація: порівняння з базовими моделями
              </h2>
              <p className="text-xs text-slate-500">
                Спостережень: {classification?.n_oos_samples ?? "—"} · фолдів:{" "}
                {classification?.n_folds ?? "—"} · зеленим виділено найкраще значення
              </p>
              {classification?.models ? (
                <ClassifierTable models={classification.models} />
              ) : (
                <div className="text-xs text-slate-500">Метрики відсутні.</div>
              )}
            </section>

            <section className="card col-span-12 space-y-3 p-5 xl:col-span-5">
              <h2 className="text-sm font-semibold text-slate-200">
                Матриця помилок (LightGBM калібрована)
              </h2>
              {matrix ? (
                <ConfusionMatrix matrix={matrix} />
              ) : (
                <div className="text-xs text-slate-500">Матриця відсутня.</div>
              )}
              <p className="text-[11px] text-slate-500">
                Частки в межах рядка: як розподілились прогнози для кожного фактичного класу.
              </p>
            </section>

            <section className="card col-span-12 space-y-3 p-5 xl:col-span-7">
              <h2 className="text-sm font-semibold text-slate-200">
                Торгівля після комісій і проковзування
              </h2>
              {metrics.oos_backtest ? (
                <TradingTable backtest={metrics.oos_backtest} />
              ) : (
                <div className="text-xs text-slate-500">Бектест відсутній.</div>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}
