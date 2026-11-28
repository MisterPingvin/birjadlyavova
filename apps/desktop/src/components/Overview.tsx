import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@finsight/api-client";
import { formatCurrency } from "@finsight/shared";
import { ArrowRight, Briefcase, RefreshCw } from "lucide-react";
import { apiClient } from "@/lib/api";
import { notify } from "@/stores/toasts";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Skeleton } from "@/components/ui/Skeleton";

type Instrument = components["schemas"]["InstrumentResponse"];

const usd = (v: number) => formatCurrency(v, "USD", "en-US");
const signed = (v: number) => `${v >= 0 ? "+" : "−"}${usd(Math.abs(v))}`;

function Sparkline({ values, positive }: { values: number[]; positive: boolean }) {
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${36 - ((v - min) / range) * 32}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-14 w-full" aria-hidden="true">
      <polyline
        points={points}
        fill="none"
        pathLength={1}
        strokeWidth={0.9}
        className={`sparkline ${positive ? "stroke-emerald-400" : "stroke-rose-400"}`}
      />
    </svg>
  );
}

function AssetCard({ instrument, onOpen }: { instrument: Instrument; onOpen: () => void }) {
  const queryClient = useQueryClient();
  const symbol = instrument.symbol;

  const quote = useQuery({
    queryKey: ["quote", symbol],
    retry: false,
    refetchInterval: 30_000,
    queryFn: async () =>
      (await apiClient.GET("/api/v1/instruments/{id}/quote", { params: { path: { id: symbol } } }))
        .data,
  });
  const candles = useQuery({
    queryKey: ["candles", symbol, "1h", "spark"],
    refetchInterval: 60_000,
    queryFn: async () =>
      (
        await apiClient.GET("/api/v1/instruments/{id}/candles", {
          params: { path: { id: symbol }, query: { timeframe: "1h", limit: 72 } },
        })
      ).data,
  });
  // Помилку показує глобальний обробник мутацій у main.tsx.
  const load = useMutation({
    mutationFn: async () =>
      (
        await apiClient.POST("/api/v1/instruments/{id}/refresh", {
          params: { path: { id: symbol }, query: { timeframe: "1h" } },
        })
      ).data,
    onSuccess: async (data) => {
      notify("success", `${symbol}: оновлено ${data?.rows_written ?? 0} барів`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["quote", symbol] }),
        queryClient.invalidateQueries({ queryKey: ["candles", symbol] }),
      ]);
    },
  });

  const closes = candles.data?.items.map((c) => c.c) ?? [];
  const change = quote.data?.change_24h ?? 0;
  const positive = change >= 0;

  return (
    <article className="card card-hover flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-semibold text-slate-50">{symbol}</div>
          <div className="text-xs text-slate-500">{instrument.name}</div>
        </div>
        {quote.data && (
          <span
            className={`rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
              positive ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"
            }`}
          >
            {positive ? "+" : ""}
            {change.toFixed(2)}%
          </span>
        )}
      </div>

      {quote.isLoading || candles.isLoading ? (
        <>
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-14 w-full" />
        </>
      ) : quote.data ? (
        <>
          <AnimatedNumber
            value={quote.data.price}
            format={usd}
            className="self-start text-2xl font-semibold text-slate-50"
          />
          {closes.length > 1 ? (
            <Sparkline values={closes} positive={positive} />
          ) : (
            <div className="h-14" />
          )}
        </>
      ) : (
        <div className="flex h-[6.25rem] flex-col items-start justify-center gap-2">
          <span className="text-xs text-slate-500">Дані ще не завантажені</span>
          <button
            type="button"
            disabled={load.isPending}
            onClick={() => load.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${load.isPending ? "animate-spin" : ""}`} />
            Завантажити
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onOpen}
        className="group inline-flex items-center gap-1 self-start text-xs font-medium text-indigo-400"
      >
        Відкрити графік
        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
      </button>
    </article>
  );
}

export function Overview({
  onOpenSymbol,
  onOpenPortfolio,
}: {
  onOpenSymbol: (symbol: string) => void;
  onOpenPortfolio: () => void;
}) {
  const instruments = useQuery({
    queryKey: ["instruments"],
    queryFn: async () => (await apiClient.GET("/api/v1/instruments")).data ?? [],
  });
  const portfolios = useQuery({
    queryKey: ["portfolios"],
    queryFn: async () => (await apiClient.GET("/api/v1/portfolios")).data ?? [],
  });

  const list = portfolios.data ?? [];
  const total = list.reduce((sum, p) => sum + p.total_value, 0);
  const pnl = list.reduce((sum, p) => sum + p.unrealized_pnl, 0);

  return (
    <main className="space-y-6 p-6">
      <section className="card hero p-6">
        <div className="text-xs font-medium text-slate-400">Загальна вартість портфелів</div>
        {portfolios.isLoading ? (
          <Skeleton className="mt-2 h-10 w-56" />
        ) : portfolios.isError ? (
          <div className="mt-2 text-sm text-rose-400">Не вдалося отримати портфелі.</div>
        ) : (
          <div className="mt-1 flex flex-wrap items-baseline gap-4">
            <AnimatedNumber
              value={total}
              format={usd}
              className="text-4xl font-semibold tracking-tight text-slate-50"
            />
            <AnimatedNumber
              value={pnl}
              format={signed}
              className={`text-sm font-semibold ${pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}
            />
            <span className="text-xs text-slate-500">нереалізований результат</span>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-300">Активи</h2>
        {instruments.isError ? (
          <div className="text-sm text-rose-400">Немає зв&apos;язку з сервером.</div>
        ) : (
          <div className="stagger grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {instruments.isLoading
              ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-56 w-full" />)
              : instruments.data?.map((inst) => (
                  <AssetCard
                    key={inst.id}
                    instrument={inst}
                    onOpen={() => onOpenSymbol(inst.symbol)}
                  />
                ))}
          </div>
        )}
      </section>

      {list.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-slate-300">Портфелі</h2>
          <div className="stagger grid grid-cols-1 gap-3 md:grid-cols-2">
            {list.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={onOpenPortfolio}
                className="card card-hover flex items-center gap-4 p-4 text-left"
              >
                <span className="rounded-lg bg-indigo-500/15 p-2.5">
                  <Briefcase className="w-4 h-4 text-indigo-400" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-100">{p.name}</span>
                  <span className="text-xs text-slate-500">Позицій: {p.positions_count}</span>
                </span>
                <span className="text-right tabular-nums">
                  <span className="block text-sm font-semibold text-slate-100">
                    {usd(p.total_value)}
                  </span>
                  <span
                    className={`text-xs ${p.unrealized_pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}
                  >
                    {signed(p.unrealized_pnl)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
