"use client";
import { ArrowRight, Check, Play } from "lucide-react";
import { Fragment } from "react";
import { engine } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { buttonStyle } from "../common/Button";
import { Tag } from "../common/Chip";
import { AppLink } from "../shell/AppLink";
import { AssetArt } from "./Art";

/** The last section on Home, on paper, like the workspace it leads to. */
export function DrillBand() {
  const pictures = [
    <svg key="page" viewBox="0 0 64 64" className="size-16" fill="none" aria-hidden>
      <path d="M14 6h28l10 10v42H14Z" fill="#fff" stroke="#1F2533" strokeWidth="3" strokeLinejoin="round" />
      <path d="M42 6v10h10" stroke="#1F2533" strokeWidth="3" strokeLinejoin="round" />
      <path d="M21 24h18M21 32h24M21 40h24M21 48h14" stroke="#5A3FE0" strokeWidth="3.5" strokeLinecap="round" />
    </svg>,
    <span key="rules" aria-hidden className="grid w-16 gap-1.5">
      {[1, 0.8, 0.92].map((w) => (
        <span key={w} className="flex items-center gap-1.5">
          <span className="grid size-4 shrink-0 place-items-center rounded-[5px] bg-ok text-white">
            <Check size={11} strokeWidth={3.5} />
          </span>
          <span className="h-1.5 rounded-full bg-line-strong" style={{ width: `${w * 40}px` }} />
        </span>
      ))}
    </span>,
    <AssetArt key="stage" slug="spill-in-bay-four" asset="ravi-geared" className="size-16" />,
  ];
  return (
    <div data-theme="paper" className="grid items-center gap-x-10 gap-y-6 rounded-stage bg-bg p-6 text-text md:p-9 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <Tag tone="highlight">{S.new}</Tag>
        <h2 className="mt-3 text-balance text-section font-extrabold tracking-[-0.01em]">{S.band.title}</h2>
        <p className="mt-2 max-w-[52ch] text-body text-text-2">{S.band.text}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <AppLink href="/drill" prefetch className={buttonStyle("primary")}>
            {S.band.open}
            <ArrowRight size={18} strokeWidth={2} aria-hidden />
          </AppLink>
          <AppLink href="/showcase/spill-in-bay-four" prefetch onClick={() => engine.setLaunch(null)} className={buttonStyle("secondary")}>
            <Play size={16} strokeWidth={2} aria-hidden />
            {S.band.watch}
          </AppLink>
        </div>
        <p className="mt-4 text-meta font-semibold text-text-2">{S.drill.label}</p>
      </div>
      <ol className="flex items-stretch">
        {S.band.steps.map((name, i) => (
          <Fragment key={name}>
            {i > 0 && (
              <li aria-hidden className="relative w-4 shrink-0 self-center border-t-2 border-line-strong md:w-6">
                <span className="absolute -right-1 -top-[5px] size-2 rounded-full bg-focus" />
              </li>
            )}
            <li className="card grid min-w-0 flex-1 justify-items-center gap-2 px-2 py-4 text-center">
              <span className="grid h-16 place-items-center">{pictures[i]}</span>
              <span className="text-tiny font-bold text-focus">0{i + 1}</span>
              <span className="text-meta font-bold">{name}</span>
            </li>
          </Fragment>
        ))}
      </ol>
    </div>
  );
}
