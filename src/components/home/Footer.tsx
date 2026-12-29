"use client";
import { engine } from "@/lib/state/engine";
import { LINKS, S } from "@/lib/strings";
import { AppLink } from "../shell/AppLink";
import { BrandMark } from "../shell/BrandMark";

const ITEM = "press inline-flex min-h-11 items-center rounded-btn px-2.5 text-meta font-semibold text-text-2 hover:text-text";

export function Footer() {
  return (
    <footer className="mt-14 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line px-4 pb-[calc(20px+env(safe-area-inset-bottom))] pt-5 max-md:pb-24 md:px-6">
      <p className="flex items-center gap-2.5 text-meta font-semibold text-text-2">
        <BrandMark size={22} />
        {S.footer.made}
      </p>
      <ul className="-mx-2.5 flex flex-wrap">
        {(
          [
            ["how", S.nav.how],
            ["limits", S.footer.limits],
            ["privacy", S.footer.privacy],
          ] as const
        ).map(([id, label]) => (
          <li key={id}>
            <button type="button" onClick={() => engine.openDialog(id)} className={ITEM}>
              {label}
            </button>
          </li>
        ))}
        <li>
          <AppLink href="/room" className={ITEM}>
            Invite friends
          </AppLink>
        </li>
        <li>
          <a href={LINKS.feedback} target="_blank" rel="noreferrer" className={ITEM}>
            {S.nav.feedback}
          </a>
        </li>
        <li>
          <a href={LINKS.repo} target="_blank" rel="noreferrer" className={ITEM}>
            {S.footer.github}
          </a>
        </li>
      </ul>
    </footer>
  );
}
