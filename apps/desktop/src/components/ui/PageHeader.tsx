export function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="col-span-12">
      <h1 className="text-xl font-semibold tracking-tight text-slate-50">{title}</h1>
      <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
    </header>
  );
}
