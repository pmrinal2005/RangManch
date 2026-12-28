"use client";
import { Check, Clapperboard, Monitor, RectangleVertical, Smartphone, Square, Tablet, UserSquare, type LucideIcon } from "lucide-react";
import { ASPECT_IDS, ASPECTS, ratioOf, type AspectId } from "@/lib/format";
import { S } from "@/lib/strings";
import { cx } from "../common/Button";

const CUE: Record<AspectId, LucideIcon> = { "16:9": Monitor, "9:16": Smartphone, "1:1": Square, "4:3": Tablet, "3:4": RectangleVertical, "4:5": UserSquare, "2.35:1": Clapperboard };

/** Each tile draws its own shape to scale, so the frame can be judged at a glance. */
export function AspectPicker({ value, onChange }: { value: AspectId; onChange: (id: AspectId) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-body font-bold">{S.setup.aspect}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ASPECT_IDS.map((id) => {
          const on = id === value;
          const r = ratioOf(id);
          const Icon = CUE[id];
          return (
            <label key={id} className={cx("press relative flex cursor-pointer flex-col items-center gap-1.5 rounded-card border-2 px-2 pb-2 pt-3 text-center has-focus-visible:outline-2 has-focus-visible:outline-focus", on ? "border-focus bg-surface-2" : "border-line hover:border-line-strong")}>
              <input type="radio" name="aspect" className="sr-only" checked={on} onChange={() => onChange(id)} />
              <span aria-hidden className="grid h-12 w-full place-items-center">
                <span
                  className={cx("grid place-items-center rounded-[6px] border-2", on ? "border-focus bg-focus text-focus-ink" : "border-line-strong text-text-2")}
                  style={{ width: r >= 1 ? Math.min(76, 36 * r) : 46 * r, height: r >= 1 ? Math.min(76, 36 * r) / r : 46 }}
                >
                  <Icon size={14} strokeWidth={2} />
                </span>
              </span>
              <span className="text-body font-extrabold leading-5">{id}</span>
              <span className="text-tiny font-semibold text-text">{ASPECTS[id].name}</span>
              <span className="text-tiny text-text-2">{ASPECTS[id].cues}</span>
              {on && <Check size={14} strokeWidth={3} aria-hidden className="absolute right-1.5 top-1.5 text-focus" />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
