"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

/**
 * Minimal, clean page transition.
 *
 * - Fade-out (120ms) when route changes.
 * - Fade-in (280ms ease-out) on the new page.
 * - Uses CSS transforms + opacity for GPU compositing (no stutter, no layout work).
 * - Intentionally subtle — just enough to eliminate the "hard cut" between pages,
 *   never distracting from content.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [phase, setPhase] = useState<"in" | "out">("in");
  const [displayKey, setDisplayKey] = useState(pathname);

  useEffect(() => {
    if (pathname === displayKey) return;
    // Start fade-out, then swap content, then fade-in.
    setPhase("out");
    const t1 = setTimeout(() => {
      setDisplayKey(pathname);
      setPhase("in");
    }, 120);
    return () => clearTimeout(t1);
  }, [pathname, displayKey]);

  return (
    <div
      key={displayKey}
      className={
        phase === "in"
          ? "animate-[fadeIn_0.28s_cubic-bezier(0.22,1,0.36,1)_both]"
          : "opacity-0 translate-y-1 transition-all duration-100 ease-in"
      }
      style={{ willChange: "opacity, transform" }}
    >
      {children}
    </div>
  );
}
