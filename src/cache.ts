/** A small in-memory cache with a per-entry lifetime. */
export class TtlCache<T> {
  private readonly entries = new Map<string, { value: T; at: number }>();

  constructor(private readonly ttlMs: number) {}

  get(key: string): { value: T; at: number } | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    if (Date.now() - hit.at > this.ttlMs) {
      this.entries.delete(key);
      return undefined;
    }
    return hit;
  }

  set(key: string, value: T): void {
    this.entries.set(key, { value, at: Date.now() });
  }

  /** Drops every entry whose key passes `match`, or everything when omitted. */
  clear(match?: (key: string) => boolean): void {
    if (!match) return this.entries.clear();
    for (const key of this.entries.keys()) if (match(key)) this.entries.delete(key);
  }
}

/**
 * A list of lists that is fresh for a while and kept for much longer, so a stale one can still be
 * drawn while a new one is fetched. Only the newest `max` are kept.
 */
export class KeptCache<T> {
  private readonly entries = new Map<string, { value: T; at: number }>();

  constructor(
    private readonly freshMs: number,
    private readonly keepMs: number,
    private max: number,
  ) {}

  /** Keeps at least `n` entries from now on, so one task that saves that many does not push out its own. */
  fit(n: number): void {
    this.max = Math.max(this.max, n);
  }

  /** The entry when it is still fresh. */
  get(key: string): { value: T; at: number } | undefined {
    const hit = this.kept(key);
    return hit && Date.now() - hit.at <= this.freshMs ? hit : undefined;
  }

  /** The entry fresh or not, until it is older than the keep time. */
  kept(key: string): { value: T; at: number } | undefined {
    const hit = this.entries.get(key);
    if (hit && Date.now() - hit.at > this.keepMs) {
      this.entries.delete(key);
      return undefined;
    }
    return hit;
  }

  set(key: string, value: T, at = Date.now()): void {
    this.entries.delete(key);
    this.entries.set(key, { value, at });
    const oldest = [...this.entries].sort((a, b) => a[1].at - b[1].at);
    for (const [old] of oldest.slice(0, Math.max(0, oldest.length - this.max))) this.entries.delete(old);
  }

  /** Every entry that is still fresh, by key. */
  freshEntries(): Map<string, T> {
    const found = new Map<string, T>();
    for (const key of [...this.entries.keys()]) {
      const hit = this.get(key);
      if (hit) found.set(key, hit.value);
    }
    return found;
  }

  clear(): void {
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }

  toJSON(): Record<string, { value: T; at: number }> {
    return Object.fromEntries(this.entries);
  }
}
