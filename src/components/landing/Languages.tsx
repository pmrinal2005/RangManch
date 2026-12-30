"use client";
import { Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { audioUrl } from "@/fixtures/stories";
import type { Lang } from "@/lib/contracts";
import { useStill } from "@/lib/hooks/useMedia";
import { LANGUAGE_NAMES } from "@/lib/strings";
import { cx } from "../common/style";
import { assetsOf, clockNow, paintBeat, told, useStage, viewFor, type Paint, type Speaking } from "./canvas";
import { LANGS } from "./content";

const LINES = LANGS.map((lang) => ({ lang, text: told("peacock-mechanic", lang).story.question.text, url: audioUrl("peacock", lang, "q") }));
const { story, scenes } = told("peacock-mechanic", "en");

/** One question in eleven scripts. Whichever line is mid-screen is the one Mor is asking. */
export function Languages() {
  const list = useRef<HTMLUListElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const speaking = useRef<Speaking | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [now, setNow] = useState(0);
  const still = useStill();

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setNow(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: "-48% 0px -51% 0px" },
    );
    for (const li of el.children) io.observe(li);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    speaking.current = { id: "q", since: clockNow() };
  }, [now]);
  useEffect(() => () => audio.current?.pause(), []);

  const paint = useCallback<Paint>(
    (ctx, t) => {
      paintBeat(ctx, { story, assets: assetsOf("peacock-mechanic"), scene: scenes.q, now: t, still, speaking: speaking.current, view: viewFor(ctx.canvas, { x: 152, wide: 300, tall: 380, foot: 566 }) });
    },
    [still],
  );
  useStage(canvas, paint);

  const say = (i: number, url: string) => {
    setNow(i);
    speaking.current = { id: "q", since: clockNow() };
    const a = (audio.current ??= new Audio());
    a.src = url;
    void a.play().catch(() => undefined);
  };
  const line = LINES[now];

  return (
    <section id="languages" aria-labelledby="languages-title" className="mx-auto max-w-[1320px] px-5 pt-[18vh] md:px-8">
      <div className="max-w-[760px]">
        <h2 id="languages-title" className="lp-title">
          Your language,
          <br />
          from the first word.
        </h2>
        <p className="lp-lead mt-5">Ten Indian languages and English. Speak in any of them and the story answers in kind. You can switch after it has played.</p>
      </div>
      <div className="mt-14 grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(300px,36%)] md:gap-16">
        <ul ref={list} className="md:py-[22vh]">
          {LINES.map(({ lang, text, url }, i) => (
            <li key={lang} data-i={i} className={cx("border-t border-line py-5 transition-opacity duration-300 md:py-7", i === now ? "opacity-100" : "opacity-45")}>
              <p className="flex min-h-9 items-center gap-3 text-meta font-semibold text-text-2">
                {LANGUAGE_NAMES[lang].english}
                {url && (
                  <button type="button" onClick={() => say(i, url)} aria-label={`Hear it in ${LANGUAGE_NAMES[lang].english}`} className="press inline-flex min-h-9 items-center gap-1.5 rounded-btn border border-line-strong px-3 text-text hover:bg-surface-2">
                    <Volume2 size={15} aria-hidden />
                    Hear it
                  </button>
                )}
              </p>
              <p lang={lang} className="mt-1.5 text-[clamp(24px,3.1vw,42px)] font-bold !leading-[1.4]">
                {text}
              </p>
            </li>
          ))}
        </ul>
        <div className="max-md:hidden">
          <figure className="sticky top-[14vh] h-[72vh] overflow-hidden rounded-stage border border-line-strong">
            <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full bg-[#FBE3B5]" />
            <Bubble lang={line.lang} text={line.text} />
          </figure>
        </div>
      </div>
    </section>
  );
}

function Bubble({ lang, text }: { lang: Lang; text: string }) {
  return (
    <figcaption aria-hidden className="absolute inset-x-5 top-5">
      <div key={lang} lang={lang} className="lp-pop relative rounded-card border-[3px] border-[#2A1B3D] bg-[#FFF8EA] px-5 py-4 text-[20px] font-bold !leading-[1.45] text-[#2A1B3D]">
        {text}
        <svg viewBox="0 0 30 22" className="absolute left-[34%] top-[calc(100%-1px)] w-8" fill="#FFF8EA" stroke="#2A1B3D" strokeWidth="3" strokeLinejoin="round">
          <path d="M2 -2 L12 19 L27 -2" />
        </svg>
      </div>
    </figcaption>
  );
}
