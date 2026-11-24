import ServerStatus from "@/components/ServerStatus";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Cosmetics Shop</h1>
      <p className="text-zinc-600">Next.js (App Router) + Tailwind CSS + Express + MongoDB</p>
      <ServerStatus />
    </main>
  );
}
