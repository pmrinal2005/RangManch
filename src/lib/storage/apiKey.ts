/**
 * The visitor's own Sarvam key. It stays in this browser (localStorage) and is
 * sent only to this app's own /api routes, which pass it to Sarvam and forget it.
 */
const NAME = "rm-sarvam-key";
const listeners = new Set<() => void>();
let memory: string | null = null; // used when storage is blocked

export function getApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(NAME) ?? memory ?? "";
  } catch {
    return memory ?? "";
  }
}

export function setApiKey(value: string): void {
  memory = value || null;
  try {
    if (value) localStorage.setItem(NAME, value);
    else localStorage.removeItem(NAME);
  } catch {
    // private mode: the key lasts until the tab closes
  }
  listeners.forEach((l) => l());
}

export function subscribeApiKey(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}
