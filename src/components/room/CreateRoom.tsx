"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { roomCall, roomProblem, saveSeat } from "@/lib/companion/room";
import { LANG_CODES, type Lang } from "@/lib/contracts";
import { LANGUAGE_NAMES } from "@/lib/strings";
import { Button } from "../common/Button";
import { RoomHeader } from "./RoomHeader";

export const field = "h-12 w-full rounded-btn border border-line-strong bg-surface-2 px-3.5 text-body outline-none focus:border-focus";

export function CreateRoom() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<Lang>("hi");
  const [turnStyle, setTurnStyle] = useState("round");
  const [whispers, setWhispers] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setProblem("Add your name first.");
    if (passcode && !/^\d{4}$/.test(passcode)) return setProblem("The passcode is exactly 4 digits, or leave it empty.");
    setBusy(true);
    setProblem("");
    try {
      const { code, token } = await roomCall<{ code: string; token: string }>({ action: "create", name: name.trim(), language, turnStyle, whispers, ...(passcode ? { passcode } : {}) });
      saveSeat(code, token);
      router.push(`/room/${code}`);
    } catch (err) {
      setProblem(roomProblem(err));
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto w-full max-w-[520px] px-4 pb-12">
      <RoomHeader />
      <h1 className="mt-2 text-[30px] font-extrabold leading-9">Pass-the-Mic, far apart</h1>
      <p className="mt-1 text-body text-text-2">Make a private room, send the link, and tell one story together. Friends need no account and no API key. Your key stays in your browser.</p>
      <form onSubmit={create} className="card mt-5 grid gap-4 p-5">
        <label className="grid gap-1.5 text-body font-bold">
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} dir="auto" className={field} />
        </label>
        <label className="grid gap-1.5 text-body font-bold">
          Story language
          <select value={language} onChange={(e) => setLanguage(e.target.value as Lang)} className={field}>
            {LANG_CODES.map((c) => (
              <option key={c} value={c}>
                {LANGUAGE_NAMES[c].native} · {LANGUAGE_NAMES[c].english}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-body font-bold">
          Turn style
          <select value={turnStyle} onChange={(e) => setTurnStyle(e.target.value)} className={field}>
            <option value="round">Round Robin (cycles in order)</option>
            <option value="pass">Current speaker passes the mic</option>
            <option value="host">Host chooses who is next</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-body font-bold">
          4-digit passcode (optional; empty means invite link only)
          <input value={passcode} onChange={(e) => setPasscode(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="off" className={field} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-body font-semibold">
          <input type="checkbox" checked={whispers} onChange={(e) => setWhispers(e.target.checked)} className="size-4 accent-[var(--focus)]" />
          Allow a Stage Whisper on each turn
        </label>
        {problem && (
          <p role="alert" className="text-meta font-semibold text-danger">
            {problem}
          </p>
        )}
        <Button type="submit" look="primary" disabled={busy}>
          {busy ? "Opening the room…" : "Create private room"}
        </Button>
      </form>
      <p className="mt-3 text-meta text-text-2">Rooms are unlisted and expire after 24 hours.</p>
    </div>
  );
}
