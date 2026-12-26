"use client";
import { Info } from "lucide-react";
import { useApp } from "@/lib/state/engine";
import { LANGUAGE_NAMES, S } from "@/lib/strings";

export function StoryInfo() {
  const { brief, language, mode, origin } = useApp();
  return (
    <section aria-label={S.panel.about} id="about">
      <h3 className="mb-2 text-body font-bold">{S.panel.about}</h3>
      {!brief || !language ? (
        <p className="text-body text-text-2">{S.panel.waitingAbout}</p>
      ) : (
        <>
          <p lang={language} className="text-[18px] font-bold leading-7">
            {brief.title}
          </p>
          <p lang={language} className="mt-1 text-body text-text-2">
            {brief.brief}
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-body">
            <dt className="text-text-2">{S.panel.language}</dt>
            <dd lang={language} className="text-right font-semibold">
              {LANGUAGE_NAMES[language].native}
            </dd>
            <dt className="text-text-2">{S.panel.mode}</dt>
            <dd className="text-right font-semibold">{mode === "drill" ? S.panel.drill : S.panel.open}</dd>
          </dl>
          {brief.sample && origin !== "showcase" && (
            <p className="mt-4 flex gap-2 rounded-btn bg-surface-2 p-3 text-meta text-text-2">
              <Info size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" />
              <span>
                <strong className="font-bold text-text">{S.status.sample}.</strong> {mode === "drill" ? S.drill.sampleNote : S.status.sampleWhy}
              </span>
            </p>
          )}
        </>
      )}
    </section>
  );
}
