"use client";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { engine } from "@/lib/state/engine";
import { AppShell } from "./AppShell";

/** The landing page at "/" stands alone; every other page keeps the studio shell. */
export function ShellGate({ children }: { children: ReactNode }) {
  const landing = usePathname() === "/";
  // Going back to the landing page leaves the studio, so any story playing there ends.
  useEffect(() => {
    if (landing) engine.routeChanged("/");
  }, [landing]);
  return landing ? children : <AppShell>{children}</AppShell>;
}
