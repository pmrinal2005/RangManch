"use client";
import { Play } from "lucide-react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { SHOWCASES } from "@/fixtures/showcases";
import { usePhone, useStill } from "@/lib/hooks/useMedia";
import { LANGUAGE_NAMES } from "@/lib/strings";
import { cx } from "../common/style";
import { SceneCanvas } from "../home/Art";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** The four finished stories on one long strip of film. Vertical scroll pulls it sideways. */
export function ShowReel() {
  const root = useRef<HTMLElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const still = useStill();
  const phone = usePhone();
  const free = still || phone;
  const [travel, setTravel] = useState(0);
  const [near, setNear] = useState<string | null>(null);
  const { scrollYProgress: p } = useScroll({ target: root, offset: ["start start", "end end"] });
  const x = useTransform(p, [0.06, 0.94], [0, -travel]);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () => setTravel(Math.max(0, el.scrollWidth - document.documentElement.clientWidth));
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    measure();
    return () => sizes.disconnect();
  }, [free]);

  /* A card reached with the keyboard has to come into view as well. */
  const reveal = (i: number) => {
    const el = root.current;
    if (free || !el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (0.06 + 0.88 * (i / (SHOWCASES.length - 1))) * (el.offsetHeight - window.innerHeight) });
  };

  return (
    <section ref={root} id="gallery" aria-labelledby="gallery-title" className={cx("relative mt-[14vh]", !free && "h-[340svh]")}>
      <div className={cx("flex flex-col justify-center gap-8 overflow-clip pt-[60px]", !free && "sticky top-0 h-svh")}>
        <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-end justify-between gap-x-10 gap-y-3 px-5 md:px-8">
          <h2 id="gallery-title" className="lp-title-sm">
            Four stories, ready to play now.
          </h2>
          <p className="max-w-[34ch] text-body text-text-2 md:text-[17px] md:leading-[1.5]">No key and no waiting. Both endings are included.</p>
        </div>
        <motion.ul ref={strip} style={free ? undefined : { x }} className={cx("no-bar flex gap-4 px-5 md:gap-6 md:px-[max(32px,calc((100vw-1320px)/2+32px))]", free ? "snap-x snap-mandatory scroll-px-5 overflow-x-auto" : "w-max will-change-transform")}>
          {SHOWCASES.map((s, i) => (
            <li key={s.slug} className="w-[84vw] shrink-0 snap-start md:w-[min(62vw,980px)]">
              <Link
                href={`/showcase/${s.slug}`}
                prefetch={false}
                onPointerEnter={() => setNear(s.slug)}
                onPointerLeave={() => setNear(null)}
                onFocus={(e) => {
                  if (!e.currentTarget.matches(":focus-visible")) return;
                  setNear(s.slug);
                  reveal(i);
                }}
                onBlur={() => setNear(null)}
                className="group relative block h-[min(58svh,560px)] overflow-hidden rounded-stage border border-line-strong text-white"
              >
                <SceneCanvas showcase={s} live={near === s.slug || phone} className="absolute inset-0 size-full transition-transform duration-500 ease-base group-hover:scale-[1.03]" />
                <span aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,rgba(8,8,10,.86),rgba(8,8,10,.35)_34%,transparent_58%)]" />
                <span className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4 md:inset-x-8 md:bottom-7">
                  <span className="min-w-0">
                    <span lang={s.language} className="block text-[clamp(28px,4vw,54px)] font-extrabold !leading-[1.25]">
                      {s.title}
                    </span>
                    <span className="mt-1 block text-body text-white/80 md:text-[17px]">
                      {s.language !== "en" && `${s.titleEnglish}. `}
                      {LANGUAGE_NAMES[s.language].english}, {clock(s.seconds)}
                      {s.type === "drill" && ", safety drill"}
                    </span>
                  </span>
                  <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white text-[#101013] transition-colors duration-150 group-hover:bg-[#ff8a3d] md:size-16">
                    <Play size={22} fill="currentColor" aria-hidden />
                    <span className="sr-only">Play</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
