import {
  ANONYMOUS_CSRF,
  BASE,
  MIN_REQUEST_GAP_MS,
  ORIGIN,
  REQUEST_TIMEOUT_MS,
  SCREEN_PREFIX,
} from "./config.js";
import { ApiVersions, type VersionStore } from "./versions.js";

export type Json = Record<string, unknown>;

export class FbsApiError extends Error {
  /** True when a booking change had already been sent and no clear answer came back, so FBS may have applied it. */
  writeSent = false;

  constructor(message: string) {
    super(message);
    this.name = "FbsApiError";
  }
}

export class SessionError extends Error {
  /** True when a booking change had already been sent, so FBS may have applied it. */
  writeSent = false;

  constructor(message: string) {
    super(message);
    this.name = "SessionError";
  }
}

/** The browser session itself was refused. Renewing a backend token cannot repair it. */
export class SignInRequired extends SessionError {}

export const LOGIN_HINT = "Sign in on the FBS page, then try again.";
/** FBS still has a sign-in cookie but no longer names the account, and its page holds no token the board can use. */
export const NO_ACCOUNT =
  "FBS no longer says who is signed in. On the FBS page, log out and sign in again, then try again.";
export const ACCOUNT_CHANGED = "The FBS account in this browser changed. Reload the page to use the new account.";
/** The only sign-in left is one the board cannot show belongs to the account this page started with. */
export const ACCOUNT_UNCONFIRMED = "FBS no longer confirms which account is signed in. Reload the page, then try again.";

export interface Identity {
  clientToken: string;
  userType: string;
  allowedMenus: string;
  username: string;
}

/**
 * The sign-in FBS's own page keeps in its client variables. Its InitializeUserSession screen saves the token, user
 * type and menus from the same ActionLoginSSO the board calls; its UserInfo screen fills in `username`. The page
 * sends all of them with every request.
 */
export interface SavedSignIn {
  clientToken: string;
  userType: string;
  allowedMenus: string;
  /** FBS's own `Username` client variable, which can be empty. */
  username?: string;
}

interface SavedAccount extends SavedSignIn {
  /** FBS's saved `Username`, or else the token's `UserName`, or else its `UserID`. */
  username: string;
  /** The token's `UserID`, which names the account. A saved sign-in without one is never used. */
  account: string;
}

export interface TokenClaims {
  userName?: string;
  userId?: string;
  /** Seconds since 1970, as in the token. */
  exp?: number;
}

/** Reads the claims of an FBS client token, a JWT. Undefined when it is not one. Checks no signature. */
export function tokenClaims(token: string): TokenClaims | undefined {
  const part = token.split(".")[1];
  if (!part) return undefined;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (!claims || typeof claims !== "object") return undefined;
    const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : undefined);
    return {
      userName: text(claims["UserName"]),
      userId: text(claims["UserID"]),
      exp: typeof claims["exp"] === "number" ? claims["exp"] : undefined,
    };
  } catch {
    return undefined;
  }
}

export interface ClientOptions {
  /** The page's cookie string (`document.cookie`), read again for every request. */
  cookies: () => string;
  fetch?: typeof fetch;
  versionStore?: VersionStore;
  minGapMs?: number;
  /** Wraps every request, for example in a lock shared by all open FBS tabs. */
  gate?: <T>(send: () => Promise<T>) => Promise<T>;
  /**
   * FBS's own saved sign-in, read again each time it is needed. Used when FBS answers ActionGetUsername with no
   * name, which it does once its record of the single sign-on has gone, while its own page carries on with this.
   */
  savedSignIn?: () => SavedSignIn | undefined;
}

/** Lower runs first. */
export const PRIORITY = { user: 0, visible: 1, normal: 2, bulk: 3, idle: 4 } as const;
export type Priority = keyof typeof PRIORITY;

export interface OperationOptions {
  /**
   * `user` is something the person just asked for and is waiting on, `visible` is what the screen
   * is waiting to draw, `bulk` is the rest of a long list and `idle` re-checks what is already shown.
   * A function is read each time the queue picks, so a waiting operation can be raised or lowered.
   * The default is `user` for a write and `normal` otherwise.
   */
  priority?: Priority | (() => Priority);
  /** A read of several requests that may pause between them for a more urgent operation. Ignored for writes. */
  yields?: boolean;
}

interface Operation {
  run: () => Promise<void>;
  reject: (error: SessionError) => void;
  priority: Priority | (() => Priority);
  yields: boolean;
}

interface CallOptions {
  /** Write calls are never sent twice, even when the endpoint hash turns out stale. */
  write?: boolean;
  inputParameters?: Json;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LOGIN_VIEW = "Common.InitializeUserSession";
const LOGIN_SCREEN = "Common/InitializeUserSession/";
const WRITE_NOT_RETRIED = "The booking change was not retried. Check My Bookings or Tasks before trying again.";
const WRITE_UNCERTAIN = "The change may or may not have gone through. Check My Bookings or Tasks before trying again.";

/** A booking change that got no clear answer must not read like an invitation to send it again. */
function afterWrite(err: unknown): Error {
  if (err instanceof SessionError) {
    const failed = new SessionError(`${err.message} ${WRITE_NOT_RETRIED}`);
    failed.writeSent = true;
    return failed;
  }
  const what = err instanceof FbsApiError ? err.message : "FBS did not answer.";
  const unsure = new FbsApiError(`${what} ${WRITE_UNCERTAIN}`);
  unsure.writeSent = true;
  return unsure;
}

/** Reads `crf=` out of the nr2Users cookie, which the site URL-encodes. */
export function csrfFromCookies(cookies: string): string | undefined {
  const raw = /(?:^|;\s*)nr2Users=([^;]+)/.exec(cookies)?.[1];
  if (!raw) return undefined;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // keep the raw value
  }
  return /crf=([^;]+)/.exec(decoded)?.[1];
}

/**
 * Speaks the OutSystems "screenservices" protocol the FBSM web app uses.
 * It runs inside the FBSM page, so the browser sends the session cookies itself.
 */
export class FbsClient {
  readonly versions: ApiVersions;
  private readonly fetchImpl: typeof fetch;
  private readonly minGapMs: number;
  private queue: Promise<unknown> = Promise.resolve();
  private waiting: Operation[] = [];
  private current?: Operation;
  private busy = false;
  private lastRequestAt = 0;
  private id?: Identity;
  private rejection?: SessionError;
  onSessionEnded?: (error: SessionError) => void;

  /** Called after the person returns from sign-in or asks to check again. */
  resumeSession(): void {
    this.rejection = undefined;
  }

  /** The name ActionGetUsername gave when this page signed in by name. */
  private knownUsername?: string;
  /**
   * The `UserID` in the first token this page used. Both kinds of token carry it, as FBS's page saves the token from
   * the same ActionLoginSSO, so every later token must name this same account.
   */
  private knownAccount?: string;
  /** The name this page goes by, kept when it moves between kinds of sign-in so its saved lists stay its own. */
  private accountName?: string;
  /** When the token in use says it runs out, in milliseconds. Only a hint: FBS decides, as on its own page. */
  private idExpiresAt?: number;

  /** True once this page has an account to hold every later change to. */
  private get knowsAccount(): boolean {
    return this.knownUsername !== undefined || this.knownAccount !== undefined;
  }

  /** True when the token in use says, by this device's clock, that it has run out. */
  private get tokenLapsed(): boolean {
    return this.idExpiresAt !== undefined && Date.now() >= this.idExpiresAt;
  }
  /** When FBS last answered a screenservices call, which is what keeps its login alive. */
  lastActivityAt = 0;
  successfulCalls = 0;

  constructor(private readonly options: ClientOptions) {
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.minGapMs = options.minGapMs ?? MIN_REQUEST_GAP_MS;
    this.versions = new ApiVersions((url) => this.getText(url), options.versionStore);
  }

  /** True once this page has signed in to the FBS backend and not been turned away since. */
  get signedIn(): boolean {
    return this.id !== undefined;
  }

  /** The signed-in username, once this page has an identity. Sends nothing. */
  get username(): string | undefined {
    return this.id?.username;
  }

  /** Lower is more urgent. A priority that throws or is not a level counts as normal. */
  private rank(op: Operation): number {
    try {
      const level = typeof op.priority === "function" ? op.priority() : op.priority;
      return PRIORITY[level] ?? PRIORITY.normal;
    } catch {
      return PRIORITY.normal;
    }
  }

  /** Removes and returns the most urgent waiting operation, first in first out among equals. */
  private take(moreUrgentThan = Infinity): Operation | undefined {
    let best: Operation | undefined;
    let bestRank = moreUrgentThan;
    for (const op of this.waiting) {
      const rank = this.rank(op);
      if (rank < bestRank) {
        best = op;
        bestRank = rank;
      }
    }
    if (best) this.waiting.splice(this.waiting.indexOf(best), 1);
    return best;
  }

  private async execute(op: Operation): Promise<void> {
    const outer = this.current;
    this.current = op;
    try {
      await op.run();
    } finally {
      this.current = outer;
    }
  }

  private pump(): void {
    if (this.busy) return;
    const next = this.take();
    if (!next) return;
    this.busy = true;
    void this.execute(next).finally(() => {
      this.busy = false;
      this.pump();
    });
  }

  /** Before a request of a yielding read, whatever is waiting and more urgent runs to the end first. */
  private async yieldToUrgent(): Promise<void> {
    const op = this.current;
    if (!op?.yields) return;
    for (let next; (next = this.take(this.rank(op))); ) await this.execute(next);
  }

  private scheduleOperation<T>(fn: () => Promise<T>, options: OperationOptions & { write?: boolean } = {}): Promise<T> {
    if (this.rejection) return Promise.reject(this.rejection);
    return new Promise<T>((resolve, reject) => {
      const op: Operation = {
        reject,
        run: () => fn().then(resolve, (error: unknown) => {
          if (error instanceof SessionError && !this.rejection) {
            this.id = undefined;
            this.rejection = new SignInRequired(LOGIN_HINT);
            for (const queued of this.waiting.splice(0)) queued.reject(this.rejection);
            this.onSessionEnded?.(error);
          }
          reject(error);
        }),
        priority: options.priority ?? (options.write ? "user" : "normal"),
        yields: options.yields === true && !options.write,
      };
      this.waiting.push(op);
      // Picked on a later tick, so operations queued together are compared with each other.
      void Promise.resolve().then(() => this.pump());
    });
  }

  /**
   * Runs one whole operation at a time, the most urgent waiting one first. A read that hits an expired
   * backend token is rebuilt once with a new one. Once a confirmed change has started, nothing is run again.
   */
  withSession<T>(fn: () => Promise<T>, write = false, options: OperationOptions = {}): Promise<T> {
    return this.scheduleOperation(
      async () => {
        let started = false;
        try {
          if (write) {
            if (this.knowsAccount) await this.getUsername();
            // A change is never sent twice, so one whose token looks spent gets a fresh one first instead of failing.
            await this.identity(this.tokenLapsed);
          }
          started = true;
          return await fn();
        } catch (err) {
          if (!(err instanceof SessionError)) throw err;
          this.id = undefined;
          if (err instanceof SignInRequired || (write && started)) throw err;
          await this.identity();
          try {
            return await fn();
          } catch (again) {
            if (again instanceof SessionError) this.id = undefined;
            throw again;
          }
        }
      },
      { ...options, write },
    );
  }

  /** Runs requests one at a time with a small gap between them. */
  private schedule<T>(fn: () => Promise<T>): Promise<T> {
    const gate = this.options.gate ?? ((send) => send());
    const run = this.queue.then(() =>
      gate(async () => {
        const wait = this.lastRequestAt + this.minGapMs - Date.now();
        if (wait > 0) await sleep(wait);
        return fn();
      }),
    );
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async send(url: string, init: RequestInit): Promise<Response> {
    if (new URL(url).origin !== ORIGIN) throw new FbsApiError("Blocked a request to a host other than FBS.");
    try {
      const res = await this.fetchImpl(url, {
        ...init,
        credentials: "same-origin",
        // A redirect means FBS wants a sign-in. Following it would leave the FBS host.
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
        throw new SignInRequired(`FBS asked for a sign-in. ${LOGIN_HINT}`);
      }
      return res;
    } finally {
      // Preflight failures never reach this method and must not start a gap.
      this.lastRequestAt = Date.now();
    }
  }

  /** CSRF token for a signed-in user. Throws when the cookies no longer carry one. */
  private csrf(): string {
    if (this.rejection) throw this.rejection;
    const token = csrfFromCookies(this.options.cookies());
    if (!token || token === ANONYMOUS_CSRF) throw new SignInRequired(`Not signed in to FBS. ${LOGIN_HINT}`);
    return token;
  }

  private async getText(url: string): Promise<string> {
    return this.schedule(async () => {
      // The web firewall rejects script downloads that ask for JSON.
      const res = await this.send(url, { headers: { Accept: "*/*" } });
      const text = await res.text();
      if (!res.ok || /<title>Request Rejected<\/title>/i.test(text)) {
        throw new FbsApiError(`Could not download ${url} (HTTP ${res.status}).`);
      }
      return text;
    });
  }

  private async post(endpoint: string, body: Json, onSend?: () => void): Promise<Json> {
    return this.schedule(async () => {
      const csrf = this.csrf();
      onSend?.();
      const res = await this.send(BASE + SCREEN_PREFIX + endpoint, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json; charset=UTF-8",
          "X-CSRFToken": csrf,
        },
        body: JSON.stringify(body),
      });
      this.lastActivityAt = Date.now();
      if (res.status === 401) {
        throw new SignInRequired(`FBS session rejected (HTTP 401). ${LOGIN_HINT}`);
      }
      if (res.status === 404) {
        throw new FbsApiError(`FBS screen changed for ${endpoint} (HTTP 404). Update the extension before trying again.`);
      }
      if (res.status !== 200 && res.status !== 503) {
        throw new FbsApiError(`FBS request failed for ${endpoint}: HTTP ${res.status}.`);
      }
      const text = await res.text();
      let json: Json;
      try {
        json = JSON.parse(text) as Json;
      } catch {
        const hint = /Request Rejected/i.test(text) ? " (blocked by the SMU web firewall)" : "";
        throw new FbsApiError(
          `FBS returned a non-JSON reply for ${endpoint}: HTTP ${res.status}${hint}`,
        );
      }
      return json;
    });
  }

  private async call(
    endpoint: string,
    viewName: string,
    payload: Json,
    opts: CallOptions,
    retried = false,
  ): Promise<Json> {
    await this.yieldToUrgent();
    const body: Json = {
      versionInfo: {
        moduleVersion: this.versions.moduleVersion,
        apiVersion: this.versions.get(endpoint),
      },
      viewName,
      ...payload,
    };
    // The account is checked right before a change, not only when the operation began.
    if (opts.write && this.knowsAccount) await this.getUsername();
    let sent = false;
    let json: Json;
    try {
      json = await this.post(endpoint, body, () => (sent = true));
    } catch (err) {
      throw opts.write && sent ? afterWrite(err) : err;
    }
    const versionInfo = (json["versionInfo"] ?? {}) as { hasApiVersionChanged?: boolean; hasModuleVersionChanged?: boolean };
    const exception = json["exception"] as
      | { name?: string; specificType?: string; message?: string }
      | undefined;

    if (versionInfo.hasModuleVersionChanged && versionInfo.hasApiVersionChanged) {
      if (opts.write) {
        await this.versions.refresh().catch(() => undefined);
        throw new FbsApiError(
          "FBS was updated since this page last synced, so the request was not accepted. " +
            "Nothing was retried automatically. Check My Bookings, then try again.",
        );
      }
      if (!retried) {
        await this.versions.refresh();
        return this.call(endpoint, viewName, payload, opts, true);
      }
      throw new FbsApiError(`FBS keeps rejecting the request format for ${endpoint}.`);
    }

    if (exception) {
      const label = `${exception.name ?? ""} ${exception.specificType ?? ""}`;
      if (/unauthori[sz]ed/i.test(label) || /\b401\s+unauthori[sz]ed\b/i.test(exception.message ?? "")) {
        const denied = new SignInRequired(`FBS rejected the session. ${LOGIN_HINT}`);
        throw opts.write ? afterWrite(denied) : denied;
      }
      if (/NotRegistered|Security|InvalidLogin|Unauthori/i.test(label)) {
        const expired = new SessionError(`FBS session expired or was rejected. ${LOGIN_HINT}`);
        throw opts.write ? afterWrite(expired) : expired;
      }
      throw new FbsApiError(
        `FBS error on ${endpoint}: ${exception.message ?? exception.name ?? "unknown error"}`,
      );
    }
    this.successfulCalls++;
    return (json["data"] ?? {}) as Json;
  }

  /** FBS's saved sign-in, when its token is readable and names an account. When it runs out is left to FBS. */
  private savedAccount(): SavedAccount | undefined {
    let saved: SavedSignIn | undefined;
    try {
      saved = this.options.savedSignIn?.();
    } catch {
      return undefined;
    }
    if (!saved?.clientToken) return undefined;
    const claims = tokenClaims(saved.clientToken);
    if (!claims?.userId) return undefined;
    const username = saved.username || claims.userName || claims.userId;
    return { ...saved, username, account: claims.userId };
  }

  /** Signs in to the backend by name, as FBS's InitializeUserSession screen does. */
  private async loginByName(name: string): Promise<Identity> {
    const login = await this.serverAction(LOGIN_SCREEN + "ActionLoginSSO", LOGIN_VIEW, {
      LoginRequest: { LoginName: name, Password: "" },
    });
    const r = (login["LoginResponse"] ?? {}) as Record<string, unknown>;
    if (r["ErrorMessage"]) throw new FbsApiError(`FBS login failed: ${String(r["ErrorMessage"])}`);
    const token = String(r["Token"] ?? "");
    if (!token) throw new FbsApiError("FBS login returned no token.");
    return {
      clientToken: token,
      userType: String(r["UserTypeText"] ?? ""),
      allowedMenus: String(r["AllowedMenus"] ?? ""),
      username: name,
    };
  }

  /** Throws unless `token` names the account this page started with, when it knows one. */
  private checkAccount(token: string): string | undefined {
    const account = tokenClaims(token)?.userId;
    if (this.knownAccount === undefined) return account;
    if (account === undefined) throw new SignInRequired(ACCOUNT_UNCONFIRMED);
    if (account !== this.knownAccount) throw new SignInRequired(ACCOUNT_CHANGED);
    return account;
  }

  /**
   * Who is signed in. When FBS names someone, that name, and FBS's saved sign-in is not read at all. Only when it
   * names no one, FBS's saved sign-in, if it belongs to the account this page started with. Throws when neither is
   * there, or when the account is not, or cannot be shown to be, the one this page started with.
   */
  private async currentAccount(): Promise<{ name: string; login?: Identity; saved?: SavedAccount }> {
    const who = await this.serverAction(LOGIN_SCREEN + "ActionGetUsername", LOGIN_VIEW, {});
    const name = String(who["Username"] ?? "");
    if (name) {
      if (this.knownUsername !== undefined && name !== this.knownUsername) throw new SignInRequired(ACCOUNT_CHANGED);
      if (this.knownUsername === undefined && this.knownAccount !== undefined) {
        // This page started on FBS's saved sign-in and FBS names someone again: whose account it is shows only in a
        // token, so sign in by that name once and compare before anything else is sent.
        const login = await this.loginByName(name);
        this.checkAccount(login.clientToken);
        this.knownUsername = name;
        return { name, login };
      }
      return { name };
    }
    const saved = this.savedAccount();
    if (!saved) throw new SignInRequired(NO_ACCOUNT);
    if (this.knownAccount === undefined && this.knowsAccount) throw new SignInRequired(ACCOUNT_UNCONFIRMED);
    if (this.knownAccount !== undefined && saved.account !== this.knownAccount) throw new SignInRequired(ACCOUNT_CHANGED);
    return { name, saved };
  }

  private async getUsername(): Promise<string> {
    const { name, saved } = await this.currentAccount();
    return this.accountName ?? (name || saved!.username);
  }

  serverAction(endpoint: string, viewName: string, inputs: Json, opts: CallOptions = {}): Promise<Json> {
    return this.call(endpoint, viewName, { inputParameters: inputs }, opts);
  }

  /** Data actions take no inputs; the server reads the screen's variables instead. */
  async dataAction(endpoint: string, viewName: string, variables: Json): Promise<Json> {
    const id = await this.identity();
    return this.call(
      endpoint,
      viewName,
      {
        screenData: { variables },
        clientVariables: {
          ClientToken: id.clientToken,
          UserType: id.userType,
          Flow: "New",
          AllowedMenus: id.allowedMenus,
          Username: id.username,
          LastURL: "",
          FBSDateFormat: "dd MMM yyyy",
          FBSTimeFormat: "HH:mm",
          PopupTimeOutSeconds: 5000,
          APIDateFormat: "yyyy-MM-dd",
        },
      },
      {},
    );
  }

  /** Cheapest signed-in call FBS has. Resets its idle timer; throws SessionError once signed out. */
  ping(): Promise<string | undefined> {
    return this.scheduleOperation(async () => {
      if (!this.id) return;
      return this.getUsername();
    });
  }

  /** Verify the live account before using a cached identity for a session check. */
  async verifyIdentity(force = false): Promise<Identity> {
    if (!force && this.id) await this.getUsername();
    return this.identity(force);
  }

  /**
   * Returns the FBS backend token for this session, signing in to the backend
   * the same way the site's InitializeUserSession screen does when needed.
   * The token is kept in memory only, for as long as the page stays open.
   */
  async identity(force = false): Promise<Identity> {
    if (force) this.id = undefined;
    if (!this.id) {
      const { name, login, saved } = await this.currentAccount();
      let next: Identity;
      if (name) {
        next = login ?? (await this.loginByName(name));
        this.knownUsername = name;
      } else {
        // FBS no longer names the account, but its own page is still signed in with this token, so use it as the page does.
        const { clientToken, userType, allowedMenus, username } = saved!;
        next = { clientToken, userType, allowedMenus, username };
      }
      const account = this.checkAccount(next.clientToken);
      this.knownAccount ??= account;
      this.accountName ??= next.username;
      this.id = { ...next, username: this.accountName };
      const exp = tokenClaims(next.clientToken)?.exp;
      this.idExpiresAt = exp === undefined ? undefined : exp * 1000;
    }
    return { ...this.id };
  }
}
