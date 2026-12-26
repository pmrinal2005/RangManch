/**
 * A random secret this browser keeps, sent with every API call as x-rm-session.
 *
 * Without a database the server has to carry each story's state in the browser,
 * encrypted. That encryption key used to be derived from the Sarvam API key, so
 * changing or removing the key in the navbar (or setting SARVAM_API_KEY on the
 * host later) made the story in progress unreadable and every step answered
 * 422 {"field":"storyId"}. With this secret the story belongs to the browser:
 * the Sarvam key can be swapped, removed and re-added without losing it.
 *
 * It is not a credential. It only keeps this browser's carried state private
 * from other visitors, exactly as the API key did before.
 */
const NAME = "rm-session-secret";
let memory: string | null = null;

function fresh(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function getSessionSecret(): string {
  if (typeof window === "undefined") return "";
  try {
    const held = localStorage.getItem(NAME);
    if (held && /^[0-9a-f]{32,128}$/.test(held)) return (memory = held);
    const made = fresh();
    localStorage.setItem(NAME, made);
    memory = made;
    return made;
  } catch {
    // Private mode or blocked storage: the secret lasts until the tab closes.
    memory ??= fresh();
    return memory;
  }
}
