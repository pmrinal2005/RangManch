"use client";
import { Info } from "lucide-react";
import { useApp } from "@/lib/state/engine";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { Card } from "../common/Card";

export function StoryInfo() {
  const { brief, language, mode, origin } = useApp();
  if (!brief || !language) {
    return (
      <Card title={S.panel.about} id="about">
        <p className="text-body text-text-2">{S.panel.waitingAbout}</p>
      </Card>
    );
  }
  const rows = [
    [S.panel.language, <span key="l" lang={language}>{LANGUAGE_NAMES[language].native}</span>],
    [S.panel.mode, mode === "drill" ? S.modes.drill : S.modes.open],
    [S.panel.scenes, S.panel.sceneCount],
  ] as const;
  return (
    <Card title={S.panel.about} id="about">
      <p lang={language} className="text-[18px] font-semibold">
        {brief.title}
      </p>
      <p lang={language} className="mt-1 text-body text-text-2">
        {brief.brief}
      </p>
      <dl className="mt-4 grid gap-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 text-body">
            <dt className="text-text-2">{k}</dt>
            <dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {brief.sample && origin === "live" && (
        <p className="mt-4 flex gap-2 border-t border-line pt-4 text-meta text-text-2">
          <Info size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
          <span>{mode === "drill" ? S.drill.sampleNote : S.status.sampleWhy}</span>
        </p>
      )}
    </Card>
  );
}
