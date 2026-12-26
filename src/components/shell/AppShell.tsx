"use client";
import * as Tooltip from "@radix-ui/react-tooltip";
import { MotionConfig } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { engine } from "@/lib/state/engine";
import { sidebar } from "@/lib/state/ui";
import { refreshRecents } from "@/lib/storage/recents";
import { useSettings } from "@/lib/storage/settings";
import { S } from "@/lib/strings";
import { ErrorBoundary } from "../common/ErrorBoundary";
import { Toasts } from "../common/Toast";
import { Dialogs } from "./Dialogs";
import { MobileDrawer } from "./MobileDrawer";
import { Sidebar } from "./Sidebar";
import { MenuContext } from "./TopNav";

/** Everything that stays while pages change: sidebar, dialogs, toasts and the story engine. */
export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { reduceMotion } = useSettings();
  // The drawer belongs to the page it was opened on, so navigation closes it.
  const [menuOn, setMenuOn] = useState<string | null>(null);
  const openMenu = useCallback(() => setMenuOn(path), [path]);
  const main = useRef<HTMLElement>(null);
  const last = useRef(path);

  useEffect(() => engine.boot((href, replace) => (replace ? router.replace(href) : router.push(href))), [router]);
  useEffect(() => {
    void refreshRecents();
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        sidebar.toggle();
      }
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("resize", sidebar.resize);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("resize", sidebar.resize);
    };
  }, []);
  useLayoutEffect(() => {
    sidebar.sync(path);
    document.documentElement.dataset.theme = path.startsWith("/drill") ? "paper" : "stage";
  }, [path]);
  useEffect(() => {
    engine.routeChanged(path);
    if (last.current === path) return;
    last.current = path;
    main.current?.focus({ preventScroll: true });
  }, [path]);

  return (
    <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
      <Tooltip.Provider delayDuration={350} skipDelayDuration={200}>
        <MenuContext.Provider value={openMenu}>
          <a href="#main" className="sr-only z-[90] rounded-btn bg-primary px-4 py-3 font-bold text-primary-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
            {S.skip}
          </a>
          <div className="flex min-h-dvh">
            <Sidebar />
            <main id="main" ref={main} tabIndex={-1} className="min-w-0 flex-1 outline-none">
              <ErrorBoundary key={path}>{children}</ErrorBoundary>
            </main>
          </div>
          <MobileDrawer open={menuOn === path} onOpenChange={(o) => setMenuOn(o ? path : null)} />
          <Dialogs />
          <Toasts />
        </MenuContext.Provider>
      </Tooltip.Provider>
    </MotionConfig>
  );
}
