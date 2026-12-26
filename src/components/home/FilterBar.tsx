"use client";
import { ChevronRight, Languages, Search } from "lucide-react";
import type { Lang } from "@/lib/contracts";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { Chip } from "../common/Chip";

export type Kind = keyof typeof S.gallery.filters;
export interface Filters {
  kind: Kind;
  language: Lang | "";
  find: string;
}
export const NO_FILTERS: Filters = { kind: "all", language: "", find: "" };

/** Filters what is already on the page. It never asks the server. */
export function FilterBar({ value, onChange, languages }: { value: Filters; onChange: (next: Filters) => void; languages: Lang[] }) {
  const field = "flex h-11 items-center gap-2 rounded-btn border border-line bg-surface-1 px-3 text-text-2 focus-within:border-focus hover:border-line-strong";
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div role="group" aria-label={S.gallery.filterLabel} className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 max-md:w-[calc(100%+32px)] md:mx-0 md:px-0">
        {(Object.keys(S.gallery.filters) as Kind[]).map((k) => (
          <Chip key={k} on={value.kind === k} onClick={() => onChange({ ...value, kind: k })}>
            {S.gallery.filters[k]}
          </Chip>
        ))}
      </div>
      <label className={`${field} max-md:flex-1`}>
        <Languages size={16} strokeWidth={1.75} aria-hidden />
        <select
          aria-label={S.gallery.language}
          value={value.language}
          onChange={(e) => onChange({ ...value, language: e.target.value as Lang | "" })}
          className="h-full min-w-0 flex-1 cursor-pointer appearance-none bg-transparent pr-1 text-meta font-semibold text-text outline-none [&>option]:bg-overlay"
        >
          <option value="">{S.gallery.anyLanguage}</option>
          {languages.map((l) => (
            <option key={l} value={l}>
              {LANGUAGE_NAMES[l].native}
            </option>
          ))}
        </select>
        <ChevronRight size={16} strokeWidth={1.75} aria-hidden className="pointer-events-none -ml-1 rotate-90" />
      </label>
      <label className={`${field} max-md:flex-1`}>
        <Search size={16} strokeWidth={1.75} aria-hidden />
        <input
          type="search"
          value={value.find}
          onChange={(e) => onChange({ ...value, find: e.target.value })}
          placeholder={S.gallery.search}
          aria-label={S.gallery.search}
          className="h-full w-full min-w-0 bg-transparent text-meta font-semibold text-text outline-none placeholder:text-text-2 md:w-32"
        />
      </label>
    </div>
  );
}
