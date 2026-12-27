"use client";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { engine } from "@/lib/state/engine";
import { useHasApiKey } from "@/lib/hooks/useHasApiKey";
import { getApiKey, setApiKey } from "@/lib/storage/apiKey";
import { Button, cx } from "../common/Button";
import { Dialog } from "../common/Dialog";

const SHAPE = /^[\w.\-]{10,200}$/;

/** The pill on top of the dashboard: bring your own Sarvam key. */
export function KeyPill() {
  const has = useHasApiKey();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const openWith = (next: boolean) => {
    setOpen(next);
    if (next) {
      setValue(getApiKey());
      setShow(false);
      setNote(null);
    }
  };

  // A typed or spoken idea with no key anywhere opens this dialog.
  useEffect(() => {
    const ask = () => {
      setValue(getApiKey());
      setShow(false);
      setNote({ tone: "bad", text: "Add your Sarvam key to make your own story." });
      setOpen(true);
    };
    window.addEventListener("rm:need-key", ask);
    return () => window.removeEventListener("rm:need-key", ask);
  }, []);

  const save = async () => {
    const key = value.trim();
    if (!SHAPE.test(key)) return setNote({ tone: "bad", text: "That does not look like a Sarvam API key." });
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/key-check", { method: "POST", headers: { "x-sarvam-key": key } });
      const body = (await res.json()) as { ok?: boolean };
      if (body.ok === false) return setNote({ tone: "bad", text: "Sarvam rejected this key. Check it and try again." });
      setApiKey(key);
      void engine.refreshStatus();
      setNote({ tone: "ok", text: body.ok ? "Key works. Live stories are on." : "Saved, but Sarvam could not be reached to check it." });
    } catch {
      setNote({ tone: "bad", text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    setApiKey("");
    setValue("");
    setNote({ tone: "ok", text: "Key removed from this browser." });
    void engine.refreshStatus();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => openWith(true)}
        aria-haspopup="dialog"
        aria-label={has ? "Your Sarvam key is in use. Change it" : "Add your own Sarvam key"}
        className="key-pill press inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line-strong bg-surface-1 px-3.5 text-meta font-semibold text-text hover:bg-surface-2"
      >
        <KeyRound size={16} strokeWidth={1.75} aria-hidden className={has ? "text-focus" : "text-accent"} />
        <span className="key-long max-[420px]:hidden">{has ? "My key: on" : "Add Sarvam key"}</span>
        <span className="key-word min-[421px]:hidden">Key</span>
      </button>
      <Dialog open={open} onOpenChange={openWith} title="Your Sarvam key" description="Stories then run on your own credits, with no daily limit from this site.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label htmlFor="sarvam-key" className="block text-meta font-semibold text-text-2">
            API subscription key
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="sarvam-key"
              type={show ? "text" : "password"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="sk_..."
              autoComplete="off"
              spellCheck={false}
              className="min-h-11 min-w-0 flex-1 rounded-btn border border-line-strong bg-surface-1 px-3 text-body text-text"
            />
            <Button onClick={() => setShow(!show)} aria-label={show ? "Hide key" : "Show key"} aria-pressed={show}>
              {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </Button>
          </div>
          <p role="status" className={cx("mt-2 min-h-5 text-meta font-semibold", note?.tone === "bad" ? "text-warn" : "text-focus")}>
            {note?.text}
          </p>
          <p className="mt-2 text-meta text-text-2">
            The key is kept only in this browser. It is sent with each request to this app&apos;s server, which forwards it to Sarvam and does not store it. Get one at{" "}
            <a href="https://dashboard.sarvam.ai" target="_blank" rel="noreferrer" className="underline">
              dashboard.sarvam.ai
            </a>
            .
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {has && (
              <Button look="quiet" onClick={remove}>
                Remove key
              </Button>
            )}
            <Button look="primary" disabled={busy || !value.trim()} onClick={() => void save()}>
              {busy ? "Checking…" : "Save and test"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
