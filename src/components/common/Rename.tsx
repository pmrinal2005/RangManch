"use client";
import { Check, Pencil, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { MAX_NAME } from "@/lib/format";
import { S } from "@/lib/strings";
import { Button, cx, IconButton } from "./Button";
import { Dialog } from "./Dialog";

function NameInput({ value, onChange, onCancel, className }: { value: string; onChange: (v: string) => void; onCancel: () => void; className?: string }) {
  return (
    <input
      type="text"
      autoFocus
      dir="auto"
      value={value}
      maxLength={MAX_NAME}
      aria-label={S.rename.label}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // Escape ends the edit only, not the panel around it.
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }}
      className={cx("h-10 min-w-0 flex-1 rounded-btn border border-focus bg-surface-2 px-2.5 text-body font-bold outline-none", className)}
    />
  );
}

/** Text with a pencil. Saving an empty name goes back to the story's own title. */
export function InlineRename({ value, onSave, children, className }: { value: string; onSave: (name: string) => void; children: ReactNode; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null)
    return (
      <div className={cx("flex min-w-0 items-center gap-0.5", className)}>
        {children}
        <IconButton label={S.rename.action} onClick={() => setDraft(value)} className="!size-9">
          <Pencil size={16} strokeWidth={1.75} aria-hidden />
        </IconButton>
      </div>
    );
  return (
    <form
      className={cx("flex min-w-0 items-center gap-1", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.trim() !== value) onSave(draft);
        setDraft(null);
      }}
    >
      <NameInput value={draft} onChange={setDraft} onCancel={() => setDraft(null)} />
      <button type="submit" aria-label={S.rename.save} title={S.rename.save} className="press grid size-9 shrink-0 place-items-center rounded-btn bg-primary text-primary-ink">
        <Check size={18} strokeWidth={2.5} aria-hidden />
      </button>
      <IconButton label={S.cancel} onClick={() => setDraft(null)} className="!size-9">
        <X size={18} strokeWidth={2} aria-hidden />
      </IconButton>
    </form>
  );
}

/** For lists, where there is no room to edit in place. Mount it to open it. */
export function RenameDialog({ value, onSave, onClose }: { value: string; onSave: (name: string) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(value);
  const save = () => {
    onSave(draft);
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={S.rename.title}
      footer={
        <>
          <Button look="quiet" onClick={onClose}>
            {S.cancel}
          </Button>
          <Button look="primary" onClick={save}>
            {S.rename.save}
          </Button>
        </>
      }
    >
      <form
        className="flex"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <NameInput value={draft} onChange={setDraft} onCancel={onClose} />
      </form>
    </Dialog>
  );
}
