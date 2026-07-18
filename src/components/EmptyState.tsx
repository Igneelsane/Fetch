import type { ReactNode } from "react";

/**
 * The honest empty state (MRD §5): when real data isn't available, we say
 * so plainly — no fake placeholders styled to look real.
 */
export default function EmptyState({
  title,
  body,
  children,
}: {
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <div className="border border-dashed border-hairline bg-smoke/40 px-6 py-10 text-center">
      <div className="mx-auto mb-3 flex h-8 w-8 items-center justify-center border border-ink">
        <span className="block h-2 w-2 bg-ink" />
      </div>
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em]">{title}</p>
      {body && (
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-graphite">{body}</p>
      )}
      {children && <div className="mt-5 flex justify-center">{children}</div>}
    </div>
  );
}
