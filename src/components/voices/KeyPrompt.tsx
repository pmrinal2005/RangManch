"use client";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { engine } from "@/lib/state/engine";
import { setApiKey } from "@/lib/storage/apiKey";
import { Button } from "../common/Button";

/** Add a Sarvam key without leaving the studio. Same storage and check as the key button on Home. */
export function KeyPrompt({ why }: { why: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const key = value.trim();
    if (!/^[\w.\-]{10,200}$/.test(key)) return setNote("That does not look like a Sarvam API key.");
    setBusy(true);
    try {
      const res = await fetch("/api/key-check", { method: "POST", headers: { "x-sarvam-key": key } });
      const body = (await res.json()) as { ok?: boolean };
      if (body.ok === false) return setNote("Sarvam rejected this key. Check it and try again.");
      setApiKey(key);
      void engine.refreshStatus();
    } catch {
      setNote("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-card border border-focus bg-surface-2 p-4">
      <p className="text-body">{why}</p>
      {!open ? (
        <Button look="primary" className="mt-3" icon={<KeyRound size={18} aria-hidden />} onClick={() => setOpen(true)}>
          Add your Sarvam key
        </Button>
      ) : (
        <form
          className="mt-3 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <input type="password" autoFocus value={value} onChange={(e) => setValue(e.target.value)} aria-label="Sarvam API key" placeholder="Paste your Sarvam key" autoComplete="off" className="h-11 min-w-0 flex-1 rounded-btn border border-line-strong bg-surface-1 px-3 text-body outline-none focus:border-focus" />
          <Button type="submit" look="primary" disabled={busy}>
            {busy ? "Checking…" : "Save"}
          </Button>
        </form>
      )}
      {note && (
        <p role="alert" className="mt-2 text-meta font-semibold">
          {note}
        </p>
      )}
      <p className="mt-2 text-tiny text-text-2">The key stays in this browser and is only passed on to Sarvam.</p>
    </div>
  );
}
