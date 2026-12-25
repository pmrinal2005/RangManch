"use client";
import { ArrowRight, Drama, ShieldCheck, type LucideIcon } from "lucide-react";
import { engine } from "@/lib/state/engine";
import { S } from "@/lib/strings";

function ModeCard({ icon: Icon, title, text, onClick }: { icon: LucideIcon; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="card press group flex w-full items-center gap-4 p-5 text-left">
      <span className="grid size-12 shrink-0 place-items-center rounded-btn bg-surface-2 text-accent">
        <Icon size={24} strokeWidth={1.75} aria-hidden />
      </span>
      <span className="flex-1">
        <span className="block text-[18px] font-semibold leading-6">{title}</span>
        <span className="block text-body text-text-2">{text}</span>
      </span>
      <ArrowRight size={20} strokeWidth={1.75} aria-hidden className="shrink-0 text-text-2 transition-transform duration-150 group-hover:translate-x-1 motion-reduce:transform-none" />
    </button>
  );
}

export function ModeCards() {
  const speak = () => {
    const orb = document.getElementById("mic-orb") ?? document.getElementById("idea");
    orb?.scrollIntoView({ block: "center", behavior: engine.reduced ? "auto" : "smooth" });
    orb?.focus({ preventScroll: true });
  };
  return (
    <section>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ModeCard icon={Drama} title={S.modes.open} text={S.modes.openText} onClick={speak} />
        <ModeCard icon={ShieldCheck} title={S.modes.drill} text={S.modes.drillText} onClick={() => engine.go("drill")} />
      </div>
      <p className="mt-3 text-center text-meta text-text-2">{S.modes.note}</p>
    </section>
  );
}
