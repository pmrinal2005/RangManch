"use client";
import { useState } from "react";
import { IDEAS, type Idea } from "@/fixtures/ideas";
import { SHOWCASES, type Showcase } from "@/fixtures/showcases";
import { LANG_CODES, type Lang } from "@/lib/contracts";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { Button } from "../common/Button";
import { FilterBar, NO_FILTERS, type Filters } from "./FilterBar";
import { IdeaCard, StoryCard } from "./StoryCard";

type Item = { key: string; language: Lang; words: string; showcase?: Showcase; idea?: Idea };
const words = (...parts: string[]) => parts.join(" ").toLowerCase();
const named = (l: Lang) => `${LANGUAGE_NAMES[l].native} ${LANGUAGE_NAMES[l].english}`;

const ITEMS: Item[] = [
  ...SHOWCASES.map((s) => ({ key: s.slug, language: s.language, words: words(s.title, s.titleEnglish, s.brief, named(s.language)), showcase: s })),
  ...IDEAS.map((i) => ({ key: i.id, language: i.language, words: words(i.text, i.english, named(i.language)), idea: i })),
];
const LANGS = LANG_CODES.filter((l) => ITEMS.some((i) => i.language === l));

export default function Gallery() {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const q = filters.find.trim().toLowerCase();
  const shown = ITEMS.filter((i) => {
    if (filters.language && i.language !== filters.language) return false;
    if (q && !i.words.includes(q)) return false;
    if (filters.kind === "showcases") return Boolean(i.showcase);
    if (filters.kind === "ideas") return Boolean(i.idea);
    if (filters.kind === "drills") return i.showcase?.type === "drill";
    return true;
  });
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 className="text-section font-extrabold tracking-[-0.01em]">{S.gallery.title}</h2>
        <FilterBar value={filters} onChange={setFilters} languages={LANGS} />
      </header>
      <p role="status" className="sr-only">
        {S.gallery.count(shown.length)}
      </p>
      {shown.length ? (
        <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i, n) => (i.showcase ? <StoryCard key={i.key} showcase={i.showcase} index={n} /> : i.idea ? <IdeaCard key={i.key} idea={i.idea} index={n} /> : null))}
        </ul>
      ) : (
        <div className="grid min-h-64 content-center justify-items-center gap-4 rounded-card border border-dashed border-line-strong text-center">
          <p className="text-[17px] font-semibold">{S.gallery.none}</p>
          <Button onClick={() => setFilters(NO_FILTERS)}>{S.gallery.clear}</Button>
        </div>
      )}
    </>
  );
}
