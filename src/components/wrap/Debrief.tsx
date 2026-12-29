"use client";
import { RotateCcw } from "lucide-react";
import { engine, useApp } from "@/lib/state/engine";
import { readiness, type Rating } from "@/lib/state/journey";
import { speakerOf } from "@/lib/story/cast";
import { moodLabel, moodOf, type Mood } from "@/lib/story/mood";
import { WORDS } from "@/lib/story/words";
import { S } from "@/lib/strings";
import { Button } from "../common/Button";
import { Dialog } from "../common/Dialog";

const RATING: Record<Rating, { name: string; why: string; color: string }> = {
  safe: { name: "Correct", why: "It follows this rule from your page:", color: "#3d7a3f" },
  caution: { name: "Partly right", why: "It only partly covers this rule from your page:", color: "#8a5a12" },
  risky: { name: "Wrong", why: "It goes against this rule from your page:", color: "#b23a2c" },
};

function SafetyDebrief({ onClose }: { onClose: () => void }) {
  const { decisions, source, scenes, slotScene, misses } = useApp();
  const ruleId = ["ending-1", "question", "scene-3"].map((s) => scenes[slotScene[s as "question"] ?? ""]?.sourcePath).find(Boolean);
  const rule = source?.rules.find((r) => r.id === ruleId) ?? source?.rules[0];
  const score = readiness(decisions);
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Safety Debrief"
      description={S.drill.label}
      footer={
        <>
          <Button look="quiet" onClick={onClose}>
            Close
          </Button>
          <Button
            look="primary"
            icon={<RotateCcw size={16} aria-hidden />}
            onClick={() => {
              onClose();
              engine.retryDrill();
            }}
          >
            Retry Drill
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {decisions.length ? (
          <>
            <div className="rounded-card bg-surface-2 p-4 text-center">
              <p className="text-meta font-bold text-text-2">Readiness score</p>
              <p className="text-[40px] font-extrabold leading-[1.2]">{score}%</p>
              <p className="text-body">{score === 100 ? "Ready. You followed the rule." : score >= 50 ? "Nearly there. One more careful look." : "Worth another go. That is what drills are for."}</p>
            </div>
            <ol className="grid gap-3">
              {decisions.map((d, i) => (
                <li key={`${d.code}${d.step}${i}`} className="grid gap-1.5 rounded-card border-2 p-3" style={{ borderColor: RATING[d.rating].color }}>
                  <span className="justify-self-start rounded-full px-2.5 py-0.5 text-meta font-bold text-white" style={{ background: RATING[d.rating].color }}>
                    {RATING[d.rating].name}
                  </span>
                  <p lang={d.lang} dir="auto" className="text-body !leading-[1.7]">
                    {d.question}
                  </p>
                  <p lang={d.said ? "en" : d.lang} dir="auto" className="text-body font-bold !leading-[1.7]">
                    → {d.said ? `You said: “${d.said}”` : d.kind === "choice" ? `You chose: ${d.label}` : `You said: “${d.label}”`}
                  </p>
                  {(source?.rules.find((r) => r.id === d.ruleId) ?? rule) && (
                    <p className="text-meta">
                      {RATING[d.rating].why} <span className="font-bold">“{(source?.rules.find((r) => r.id === d.ruleId) ?? rule)?.text}”</span>
                    </p>
                  )}
                </li>
              ))}
            </ol>
            {misses.length > 0 && (
              <p className="text-meta text-text-2">
                Before that, not counted as answers: {misses.map((m) => (m ? `“${m}”` : "(nothing heard)")).join(", ")}
              </p>
            )}
          </>
        ) : (
          <p className="text-body">Answer the question in the drill to get your score.</p>
        )}
        {rule && (
          <div className="rounded-card border border-focus bg-surface-1 p-3">
            <p className="text-meta font-bold text-focus">Remember next time</p>
            <p className="text-body font-bold">{rule.text}</p>
          </div>
        )}
        <p className="text-meta font-bold text-text-2">{S.drill.label}</p>
      </div>
    </Dialog>
  );
}

function Commentary({ onClose, onMap }: { onClose: () => void; onMap?: () => void }) {
  const { decisions, sketched, story, mode, scenes, slotScene, book, chapter, totalChapters, outcome, translating } = useApp();
  if (!story) return null;
  const roads = totalChapters > 1 ? [...book.slice(0, chapter).map((c) => c.slotScene), slotScene] : [slotScene];
  const verdict = outcome?.verdict;
  const arc: Mood[] = [];
  for (const road of roads) {
    for (const slot of ["scene-1", "scene-2", "scene-3", "question", "ending-1", "ending-2"] as const) {
      const scene = scenes[road[slot] ?? ""];
      if (!scene) continue;
      const mood = moodOf(scene, mode, slot, verdict);
      if (arc[arc.length - 1] !== mood) arc.push(mood);
    }
  }
  const last = decisions[decisions.length - 1];
  const verb = { choice: "chose", twist: "added your own twist", drawing: "drew" } as const;
  // Choices and on-device drawings, chapter by chapter, each choice before what was drawn after it.
  const steps = [
    ...decisions.map((d) => ({ key: d.code + d.step, code: d.code, player: d.player, verb: verb[d.kind], lang: d.lang, label: d.label })),
    ...sketched.map((d, i) => ({ key: `sketch-${i}`, code: d.code, player: d.player, verb: verb.drawing, lang: story.language, label: d.name || WORDS[story.language].thing })),
  ].sort((a, b) => a.code.length - b.code.length);
  const goBack = () => {
    onClose();
    engine.replayFrom(last.code, true);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Director's Commentary"
      description="Behind the scenes of your story"
      footer={
        <>
          <Button look="quiet" onClick={onClose}>
            Close
          </Button>
          {onMap && (
            <Button look="primary" onClick={onMap}>
              Open story map
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4">
        <section>
          <h3 className="mb-2 text-body font-extrabold">Where you steered it</h3>
          {steps.length ? (
            <ol className="grid gap-2">
              {steps.map((d) => (
                <li key={d.key} className="rounded-card bg-surface-2 p-3">
                  <p className="text-meta font-bold text-text-2">
                    Chapter {d.code.length + 1}: {d.player ?? "you"} {d.verb}
                  </p>
                  <p lang={d.lang} dir="auto" className="text-body font-bold !leading-[1.7]">
                    {d.label}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-body">Play through a choice to see where you steered it.</p>
          )}
        </section>
        <section>
          <h3 className="mb-1 text-body font-extrabold">The mood arc</h3>
          <p lang={story.language} className="text-body !leading-[1.7]">
            {arc.map((m) => moodLabel(m, story.language)).join(" → ")}
          </p>
        </section>
        <section>
          <h3 className="mb-2 text-body font-extrabold">The cast</h3>
          <ul className="flex flex-wrap gap-2">
            {["narrator", ...story.entities.map((e) => e.id)].map((id) => {
              const v = speakerOf(story, id);
              const spoke = Object.values(scenes).some((s) => s.lines.some((l) => l.who === id));
              return spoke ? (
                <li key={id} lang={story.language} className="rounded-full px-3 py-1 text-meta font-bold !leading-[1.7] text-white" style={{ background: v.color }}>
                  {v.name}
                </li>
              ) : null;
            })}
          </ul>
        </section>
        {last && (
          <button type="button" disabled={!engine.canReplay || Boolean(translating)} onClick={goBack} className="press rounded-card border border-focus p-3 text-left text-body hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60">
            Psst… what if you had gone with{" "}
            <span lang={last.lang} className="font-bold">
              “{last.other}”
            </span>
            ?
          </button>
        )}
      </div>
    </Dialog>
  );
}

export function Debrief({ onClose, onMap }: { onClose: () => void; onMap?: () => void }) {
  const { mode } = useApp();
  return mode === "drill" ? <SafetyDebrief onClose={onClose} /> : <Commentary onClose={onClose} onMap={onMap} />;
}
