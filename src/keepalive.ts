import { type FbsClient, SessionError } from "./client.js";

const RETRY_MS = 60_000;

export interface KeepAliveOptions {
  intervalMs: number;
  log?: (message: string) => void;
}

/**
 * Pings FBS whenever the board has been idle for `intervalMs`, so the login
 * outlives FBS's idle timeout while the page stays open. It only pings once the
 * board has signed in, and leaves a rejected session alone until a later call works.
 */
export function startKeepAlive(client: FbsClient, opts: KeepAliveOptions): () => void {
  const log = opts.log ?? (() => undefined);
  let expiredAt: number | undefined;
  let lastError: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const schedule = (delayMs: number) => {
    if (stopped) return;
    timer = setTimeout(tick, Math.max(delayMs, 1000));
  };

  const tick = async () => {
    const idleFor = Date.now() - client.lastActivityAt;
    if (idleFor < opts.intervalMs) return schedule(opts.intervalMs - idleFor);
    let next = opts.intervalMs;
    if (client.signedIn && client.successfulCalls !== expiredAt) {
      try {
        if (await client.ping()) {
          if (lastError) log("FBS session is reachable again.");
          lastError = undefined;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (err instanceof SessionError) expiredAt = client.successfulCalls;
        // A network blip must not push the next ping past FBS's idle timeout.
        else next = Math.min(opts.intervalMs, RETRY_MS);
        if (message !== lastError) log(`Ping failed: ${message}`);
        lastError = message;
      }
    }
    schedule(next);
  };

  schedule(opts.intervalMs);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
