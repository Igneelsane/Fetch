"use client";

import type { ReactNode } from "react";
import PageTransition from "@/components/PageTransition";

/**
 * Client boundary that wraps the main content in smooth page transitions.
 * Exists only so usePathname() can be used inside the server-rendered layout.
 */
export default function TransitionShell({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
