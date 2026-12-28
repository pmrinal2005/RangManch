"use client";
import { Play } from "lucide-react";
import { useState } from "react";
import { LENGTH_PLAN, LENGTHS, MAX_NAME, preferredAspect, rememberAspect, scenesIn, type Length } from "@/lib/format";
import type { Setup } from "@/lib/state/engine";
import { S } from "@/lib/strings";
import { Button, cx } from "../common/Button";
import { Dialog } from "../common/Dialog";
import { AspectPicker } from "./AspectPicker";

export type SetupKind = "story" | "drill" | "showcase";

/** Shown before the stage opens: name, canvas and length. Mount it to open it. */
export function ProjectSetup({ kind, subtitle, onStart, onCancel }: { kind: SetupKind; subtitle?: string; onStart: (setup: Setup) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [aspect, setAspect] = useState(preferredAspect);
  const [length, setLength] = useState<Length>("short");
  const start = () => {
    rememberAspect(aspect);
    onStart({ name, aspect, length });
  };
  const action = kind === "showcase" ? S.setup.watch : kind === "drill" ? S.setup.drill : S.setup.start;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onCancel()}
      title={S.setup.title}
      description={kind === "showcase" ? S.setup.showcaseHint : S.setup.hint}
      width="md:w-[min(680px,94vw)]"
      footer={
        <>
          <Button look="quiet" onClick={onCancel}>
            {S.cancel}
          </Button>
          <Button look="primary" icon={<Play size={18} strokeWidth={2} fill="currentColor" aria-hidden />} onClick={start}>
            {action}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        {subtitle && <p className="text-body font-bold">{subtitle}</p>}
        {kind !== "showcase" && (
          <label className="grid gap-1.5">
            <span className="text-body font-bold">
              {S.setup.name} <span className="font-medium text-text-2">({S.setup.optional})</span>
            </span>
            <input
              type="text"
              value={name}
              maxLength={MAX_NAME}
              onChange={(e) => setName(e.target.value)}
              placeholder={S.setup.namePlaceholder}
              dir="auto"
              autoComplete="off"
              className="h-12 w-full rounded-btn border border-line-strong bg-surface-2 px-3.5 text-body outline-none placeholder:text-text-3 focus:border-focus"
            />
          </label>
        )}
        <AspectPicker value={aspect} onChange={setAspect} />
        {kind === "story" && (
          <fieldset>
            <legend className="mb-2 text-body font-bold">{S.setup.length}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {LENGTHS.map((id) => {
                const plan = LENGTH_PLAN[id];
                const on = id === length;
                return (
                  <label key={id} className={cx("press cursor-pointer rounded-card border-2 px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-focus", on ? "border-focus bg-surface-2" : "border-line hover:border-line-strong")}>
                    <input type="radio" name="length" className="sr-only" checked={on} onChange={() => setLength(id)} />
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-body font-extrabold">{plan.name}</span>
                      <span className="text-tiny font-semibold text-text-2">{plan.minutes}</span>
                    </span>
                    <span className="mt-0.5 block text-meta text-text-2">{S.setup.lengthHint(scenesIn(id), plan.chapters)}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        {kind === "drill" && <p className="text-meta text-text-2">{S.setup.drillLength}</p>}
      </form>
    </Dialog>
  );
}
