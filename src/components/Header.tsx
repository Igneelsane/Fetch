import Link from "next/link";
import Clock from "@/components/Clock";
import StockSearch from "@/components/StockSearch";

export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink bg-ink text-paper">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <Link href="/" className="group flex items-baseline gap-2" aria-label="FETCH home">
            <span className="font-sans text-xl font-bold tracking-tight text-paper">
              FETCH
            </span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.25em] text-ash sm:inline">
              market mood reader
            </span>
          </Link>
        </div>

        <div className="min-w-[130px] flex-1 max-w-xs px-1 sm:px-2">
          <StockSearch />
        </div>

        <nav className="flex items-center gap-4 font-mono text-[11px] uppercase tracking-[0.18em]">
          <Link href="/" className="text-paper/80 transition-colors hover:text-paper">
            Market
          </Link>
          <Link href="/accuracy" className="text-paper/80 transition-colors hover:text-paper">
            Accuracy
          </Link>
          <span className="hidden items-center gap-2 text-paper/60 md:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-paper" />
            <Clock />
          </span>
        </nav>
      </div>
    </header>
  );
}
