"use client";
import * as Switch from "@radix-ui/react-switch";
import { ArrowRight, AudioLines, Info, Keyboard, MessageSquare, Mic, Pencil, Play, Search, Sparkles, Trash2, Volume2, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useId, useState } from "react";
import { engine, useApp } from "@/lib/state/engine";
import { clearRecents, deleteRecent, useRecents } from "@/lib/storage/recents";
import { settings, useSettings, type CaptionSize } from "@/lib/storage/settings";
import { LANGUAGE_NAMES, S } from "@/lib/strings";
import { openLayer } from "@/lib/studio";
import { Button, buttonStyle, cx, IconButton } from "../common/Button";
import { Dialog } from "../common/Dialog";
import { RenameDialog } from "../common/Rename";
import { AppLink } from "./AppLink";
import { Thumb } from "./RecentList";

const list = "grid list-disc gap-2 pl-5 text-body text-text-2";
const close = (open: boolean) => {
  if (!open) engine.openDialog(null);
};

/* ---------- how it works ---------- */

const NODE_ICONS: LucideIcon[] = [Mic, MessageSquare, Sparkles, Volume2, Keyboard, Play];

function HowItWorks() {
  const { products, sampleServer } = useApp();
  return (
    <>
      <ol className="grid gap-4 md:grid-cols-6 md:gap-0">
        {S.how.nodes.map(([key, name, text], i) => {
          const Icon = NODE_ICONS[i];
          return (
            <motion.li
              key={key}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 + i * 0.12, duration: 0.26 }}
              className="relative flex items-start gap-4 md:flex-col md:items-center md:gap-3 md:px-1.5 md:text-center"
            >
              {i > 0 && (
                <motion.span
                  aria-hidden
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ delay: 0.1 + i * 0.12, duration: 0.26 }}
                  className="absolute right-[calc(50%+30px)] top-6 hidden h-0.5 w-[calc(100%-60px)] origin-left bg-accent md:block"
                />
              )}
              <span className="grid size-12 shrink-0 place-items-center rounded-full border border-line-strong bg-surface-2 text-accent">
                <Icon size={20} strokeWidth={1.75} aria-hidden />
              </span>
              <span>
                <span className="block text-body font-bold">{name}</span>
                <span className="block text-meta text-text-2">{text}</span>
                <span className={cx("mt-1 block text-tiny font-semibold", products[key] ? "text-focus" : "text-text-3")}>{products[key] ?? S.how.notWired}</span>
              </span>
            </motion.li>
          );
        })}
      </ol>
      {sampleServer && (
        <p className="mt-6 flex gap-3 rounded-btn border border-line bg-surface-2 p-4 text-body text-text-2">
          <Info size={20} strokeWidth={1.75} aria-hidden className="shrink-0" />
          {S.how.sampleNote}
        </p>
      )}
    </>
  );
}

/* ---------- help ---------- */

function Help() {
  const heading = "mb-2 text-body font-bold";
  return (
    <div className="grid gap-6">
      <section>
        <h3 className={heading}>{S.help.mic}</h3>
        <ol className="grid list-decimal gap-2 pl-5 text-body text-text-2">
          {S.help.micSteps.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className={heading}>{S.help.ideas}</h3>
        <ul className={list}>
          {S.help.ideaTips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className={heading}>{S.help.keys}</h3>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-body">
          {S.help.shortcuts.map(([k, what]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="inline-flex min-h-7 items-center rounded-chip border border-line-strong bg-surface-2 px-2 font-sans text-meta font-bold">{k}</kbd>
              </dt>
              <dd className="text-text-2">{what}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h3 className={heading}>{S.limits.title}</h3>
        <Limits />
      </section>
    </div>
  );
}

function Limits() {
  return (
    <ul className={list}>
      {S.limits.list.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </ul>
  );
}

function Privacy() {
  const { sampleServer } = useApp();
  return (
    <>
      <ul className={list}>
        {S.privacy.list.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      {sampleServer && <p className="mt-4 rounded-btn border border-line bg-surface-2 p-4 text-body text-text-2">{S.privacy.sample}</p>}
    </>
  );
}

/* ---------- settings ---------- */

function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 border-b border-line">
      <label htmlFor={id} className="flex-1 cursor-pointer py-2 text-body font-semibold">
        {label}
        {hint && <span className="block text-meta font-medium text-text-2">{hint}</span>}
      </label>
      <Switch.Root id={id} checked={on} onCheckedChange={onChange} className="relative h-7 w-12 shrink-0 rounded-full border border-line-strong bg-surface-2 transition-colors duration-150 data-[state=checked]:border-transparent data-[state=checked]:bg-focus">
        <Switch.Thumb className="block size-5 translate-x-[3px] rounded-full bg-text-2 transition-transform duration-150 data-[state=checked]:translate-x-[23px] data-[state=checked]:bg-focus-ink" />
      </Switch.Root>
    </div>
  );
}

function SettingsPanel() {
  const s = useSettings();
  const { available, items } = useRecents();
  return (
    <div>
      <Toggle label={S.settings.sound} on={s.sound} onChange={(sound) => settings.set({ sound })} />
      <Toggle label={S.settings.captions} on={s.captions} onChange={(captions) => settings.set({ captions })} />
      <fieldset className="border-b border-line py-3">
        <legend className="float-left py-2.5 text-body font-semibold">{S.settings.captionSize}</legend>
        <div className="ml-auto flex w-fit gap-1 rounded-btn bg-surface-2 p-1">
          {(["M", "L", "XL"] as CaptionSize[]).map((size) => (
            <label key={size} className={cx("relative grid h-11 min-w-12 cursor-pointer place-items-center rounded-chip px-2 text-meta font-bold has-focus-visible:outline-2 has-focus-visible:outline-focus", s.captionSize === size ? "bg-primary text-primary-ink" : "text-text-2")}>
              <input type="radio" name="caption-size" className="sr-only" checked={s.captionSize === size} onChange={() => settings.set({ captionSize: size })} aria-label={S.settings.sizes[size]} />
              {size}
            </label>
          ))}
        </div>
      </fieldset>
      <Toggle label={S.settings.motion} hint={S.settings.motionHint} on={s.reduceMotion} onChange={(reduceMotion) => settings.set({ reduceMotion })} />
      <Toggle label="Background sounds" hint="Soft mood sounds under the voices." on={s.ambience} onChange={(ambience) => settings.set({ ambience })} />
      <Toggle label={S.settings.hero} on={s.autoplayHero} onChange={(autoplayHero) => settings.set({ autoplayHero })} />
      <div className="pt-4">
        <Button
          icon={<AudioLines size={18} strokeWidth={1.75} aria-hidden />}
          onClick={() => {
            engine.openDialog(null);
            openLayer("voices");
          }}
        >
          My Voices · Apni Awaaz
        </Button>
      </div>
      {available && (
        <div className="pt-4">
          <ClearAll label={S.settings.clear} disabled={!items.length} onDone={() => engine.toast(S.settings.cleared)} />
        </div>
      )}
    </div>
  );
}

/** Asks once more before deleting. */
function ClearAll({ label, disabled, onDone }: { label: string; disabled?: boolean; onDone?: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure) {
    return (
      <Button icon={<Trash2 size={18} strokeWidth={1.75} aria-hidden />} disabled={disabled} onClick={() => setSure(true)}>
        {label}
      </Button>
    );
  }
  return (
    <div role="alertdialog" aria-label={S.recent.sure} className="rounded-btn border border-line-strong bg-surface-2 p-4">
      <p className="text-body font-bold">{S.recent.sure}</p>
      <p className="text-body text-text-2">{S.recent.sureText}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button autoFocus look="quiet" onClick={() => setSure(false)}>
          {S.recent.keep}
        </Button>
        <Button
          look="primary"
          icon={<Trash2 size={18} strokeWidth={1.75} aria-hidden />}
          onClick={() => {
            setSure(false);
            void clearRecents().then(onDone);
          }}
        >
          {S.recent.yes}
        </Button>
      </div>
    </div>
  );
}

/* ---------- every saved story ---------- */

function RecentPanel() {
  const { items } = useRecents();
  const [find, setFind] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const q = find.trim().toLowerCase();
  const shown = items.filter((i) => !q || `${i.title} ${LANGUAGE_NAMES[i.language].english} ${LANGUAGE_NAMES[i.language].native}`.toLowerCase().includes(q));
  if (!items.length) return <p className="pb-2 text-body text-text-2">{S.recent.empty}</p>;
  return (
    <>
      <label className="flex h-11 items-center gap-2 rounded-btn border border-line bg-surface-2 px-3 focus-within:border-focus">
        <Search size={18} strokeWidth={1.75} aria-hidden className="text-text-2" />
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={S.recent.search} aria-label={S.recent.search} className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-text-2" />
      </label>
      {!shown.length && <p className="py-6 text-center text-body text-text-2">{S.recent.none}</p>}
      <ul className="mt-3 grid gap-1">
        {shown.map((it) => (
          <li key={it.id} className="flex items-center gap-3 rounded-btn p-1.5 hover:bg-surface-2">
            <Thumb item={it} className="h-12 w-[72px]" />
            <span className="min-w-0 flex-1">
              <span lang={it.language} className="block truncate text-body font-semibold">
                {it.title}
              </span>
              <span className="block text-meta text-text-2">
                <span lang={it.language}>{LANGUAGE_NAMES[it.language].native}</span>, {new Date(it.savedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
              </span>
            </span>
            <AppLink href={`/story/${it.id}`} prefetch onClick={() => engine.openDialog(null)} aria-label={`${S.recent.replay}: ${it.title}`} className={buttonStyle("secondary", "!px-3")}>
              <Play size={16} strokeWidth={2} fill="currentColor" aria-hidden />
              <span className="max-sm:hidden">{S.recent.replay}</span>
            </AppLink>
            <IconButton label={`${S.rename.action}: ${it.title}`} tip={S.rename.action} onClick={() => setRenaming(it)}>
              <Pencil size={18} strokeWidth={1.75} aria-hidden />
            </IconButton>
            <IconButton label={`${S.recent.remove}: ${it.title}`} tip={S.recent.remove} onClick={() => void deleteRecent(it.id)}>
              <Trash2 size={18} strokeWidth={1.75} aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
      <p className="mb-4 mt-3 text-meta text-text-2">{S.recent.note}</p>
      <ClearAll label={S.recent.clear} />
      {renaming && <RenameDialog value={renaming.title} onSave={(n) => engine.renameRecord(renaming.id, n)} onClose={() => setRenaming(null)} />}
    </>
  );
}

/* ---------- all of them ---------- */

export function Dialogs() {
  const { dialog, leaveTo } = useApp();
  return (
    <>
      <Dialog open={dialog === "how"} onOpenChange={close} title={S.how.title} description={S.how.sub} width="md:w-[min(920px,92vw)]">
        <HowItWorks />
      </Dialog>
      <Dialog open={dialog === "help"} onOpenChange={close} title={S.help.title}>
        <Help />
      </Dialog>
      <Dialog open={dialog === "limits"} onOpenChange={close} title={S.limits.title}>
        <Limits />
      </Dialog>
      <Dialog open={dialog === "privacy"} onOpenChange={close} title={S.privacy.title}>
        <Privacy />
      </Dialog>
      <Dialog open={dialog === "settings"} onOpenChange={close} title={S.settings.title} description={S.settings.sub} width="md:w-[min(460px,92vw)]">
        <SettingsPanel />
      </Dialog>
      <Dialog open={dialog === "recent"} onOpenChange={close} title={S.recent.title}>
        <RecentPanel />
      </Dialog>
      <Dialog
        open={leaveTo !== null}
        onOpenChange={(open) => !open && engine.stay()}
        title={S.leave.title}
        description={S.leave.text}
        width="md:w-[min(420px,92vw)]"
        footer={
          <>
            <Button onClick={() => engine.leave()} icon={<ArrowRight size={18} strokeWidth={1.75} aria-hidden />}>
              {S.leave.leave}
            </Button>
            <Button look="primary" autoFocus onClick={() => engine.stay()}>
              {S.leave.stay}
            </Button>
          </>
        }
      >
        <span className="sr-only">{S.leave.text}</span>
      </Dialog>
    </>
  );
}
