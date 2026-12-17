"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Minimal, clean page transition.
 *
 * Keying on `pathname` triggers a subtle GPU-composited fade-in on route
 * changes without delaying or double-mounting page content.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div
      key={pathname}
      className="animate-[fadeIn_0.24s_cubic-bezier(0.22,1,0.36,1)_both]"
      style={{ willChange: "opacity, transform" }}
    >
      {children}
    </div>
  );
}
