/** How often a new copy of the server asks the running one whether anybody is playing. */
const ASK_MS = 10_000;
/** After no answer it asks again this soon, and after this many in a row nobody is there. */
const RETRY_MS = 2_000;
const NO_ANSWERS = 3;

/**
 * A new version waits at the door until nobody is playing. Render starts the new copy next to the
 * running one and moves everybody over once the new one's `/health` says yes, which would throw
 * players out of their call. So the new copy asks the public address (`site`, still the old copy)
 * how many are playing and says yes only when that is nobody. If people play on for 15 minutes
 * Render drops that update and the old copy keeps running; the next merge tries again.
 * Without a `site` (your own machine, tests) it opens at once.
 */
export function createDoor(
  site: string | undefined,
  ask: (url: string) => Promise<{ playing?: number }> = askHealth,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms).unref()),
): { readonly open: boolean; readonly opened: Promise<void> } {
  let open = !site;
  const run = async () => {
    let silent = 0;
    while (!open) {
      try {
        const { playing = 0 } = await ask(`${site!.replace(/\/$/, '')}/health`);
        silent = 0;
        if (!playing) open = true;
      } catch {
        // One missed answer is a hiccup, not an empty server.
        if (++silent >= NO_ANSWERS) open = true;
      }
      if (!open) await wait(silent ? RETRY_MS : ASK_MS);
    }
  };
  const opened = run();
  return {
    get open() {
      return open;
    },
    opened,
  };
}

async function askHealth(url: string): Promise<{ playing?: number }> {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`health ${res.status}`);
  return (await res.json()) as { playing?: number };
}
