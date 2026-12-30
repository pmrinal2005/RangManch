"use client";
import { ChevronLeft } from "lucide-react";
import { AppLink } from "../shell/AppLink";
import { ThemeToggle } from "../shell/ThemeToggle";
import { MenuButton } from "../shell/TopNav";
import { STUDIO } from "@/lib/routes";

export function RoomHeader() {
  return (
    <header className="flex min-h-14 items-center gap-1 pt-[env(safe-area-inset-top)]">
      <MenuButton className="-ml-2" />
      <AppLink href={STUDIO} className="press flex h-11 items-center gap-1 rounded-btn pl-1.5 pr-3 text-body font-semibold text-text-2 hover:bg-surface-2 hover:text-text">
        <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
        Home
      </AppLink>
      <span className="flex-1" />
      <ThemeToggle />
    </header>
  );
}
