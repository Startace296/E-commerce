export default function AuthCard({ title, subtitle, children }) {
  return (
    <main className="flex flex-1 items-center justify-center bg-rose-50/40 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-600">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

export function FormSkeleton() {
  return <div className="h-64 animate-pulse rounded-lg bg-zinc-50" />;
}
