"use client";
import { useSyncExternalStore } from "react";
import { S } from "@/lib/strings";

const never = () => () => undefined;
function greeting() {
  const h = new Date().getHours();
  return h >= 4 && h < 12 ? S.greet.morning : h >= 12 && h < 17 ? S.greet.afternoon : S.greet.evening;
}

export function Hero() {
  // The device clock is only known in the browser.
  const hello = useSyncExternalStore(never, greeting, () => S.greet.evening);
  return (
    <header className="text-center">
      <p className="inline-flex h-9 items-center gap-2.5 rounded-full border border-line bg-surface-2 px-4 text-meta font-medium text-text-2">
        <span aria-hidden className="relative grid size-2 place-items-center rounded-full bg-accent">
          <span className="ring-pulse absolute inset-0 rounded-full border border-accent" />
        </span>
        {hello}
      </p>
      <h1 className="mt-4 text-hero-sm font-bold tracking-[-0.02em] md:text-hero">
        <span className="block">{S.hero.line1}</span>
        <span className="block text-accent">{S.hero.line2}</span>
      </h1>
      <p className="mt-3 text-[17px] leading-6 text-text-2">{S.hero.sub}</p>
    </header>
  );
}
