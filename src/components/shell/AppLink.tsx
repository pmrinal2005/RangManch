"use client";
import Link from "next/link";
import type { ComponentProps } from "react";
import { engine } from "@/lib/state/engine";

/** A link that asks before it throws away a story that is still being made. */
export function AppLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string }) {
  return (
    <Link
      href={href}
      {...rest}
      onNavigate={(e) => {
        if (!engine.generating) return;
        e.preventDefault();
        engine.go(href);
      }}
    />
  );
}
