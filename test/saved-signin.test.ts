import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ACCOUNT_CHANGED,
  ACCOUNT_UNCONFIRMED,
  NO_ACCOUNT,
  SessionError,
  SignInRequired,
  tokenClaims,
  type SavedSignIn,
} from "../src/client.js";
import { getCredits } from "../src/fbs.js";
import { CREDITS, GET_USERNAME, LOGIN_SSO, fakeSite } from "./fake-site.js";

const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A token shaped like FBS's: a JWT whose claims name the account. The signature is never checked here. */
const jwt = (claims: Record<string, unknown>) => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(claims)}.sig`;
const inHours = (h: number) => Math.floor(Date.now() / 1000) + h * 3600;

const saved = (claims: Record<string, unknown>, username?: string): SavedSignIn => ({
  clientToken: jwt(claims),
  userType: "Student",
  allowedMenus: "",
  username,
});
const jane = (exp = inHours(2)) => saved({ UserName: "jane.2024", UserID: "77", exp }, "jane.2024");
const bob = () => saved({ UserName: "bob.2024", UserID: "88", exp: inHours(2) }, "bob.2024");

/** ActionLoginSSO handing out a token for the account `UserID`. */
const loginAs = (userId: string, exp = inHours(2)) => () => ({
  LoginResponse: { Token: jwt({ UserName: "x", UserID: userId, exp }), UserTypeText: "Student", AllowedMenus: "", ErrorMessage: "" },
});

/** ActionGetUsername answering with whatever `name()` says at the time. */
const names = (name: () => string) => ({ [GET_USERNAME]: () => ({ Username: name() }) });

const refused = (message: string) => (err: unknown) => err instanceof SignInRequired && err.message === message;

test("tokenClaims reads UserName, UserID and exp, and nothing from text that is not a token", () => {
  const exp = inHours(1);
  assert.deepEqual(tokenClaims(jwt({ UserName: "jane.2024", UserID: 77, exp })), { userName: "jane.2024", userId: "77", exp });
  assert.equal(tokenClaims("TOK"), undefined);
  assert.equal(tokenClaims("a.@@@.c"), undefined);
});

test("when FBS no longer names the account, FBS's own saved sign-in is used as its page uses it", async () => {
  const token = saved({ UserName: "JANE TAN", UserID: "77", exp: inHours(2) }, "jane.2024");
  const site = fakeSite(names(() => ""), { savedSignIn: () => token });
  const id = await site.client.identity();
  assert.equal(id.clientToken, token.clientToken);
  assert.equal(id.username, "jane.2024", "FBS's saved Username, not the token's UserName");
  assert.equal(site.count(LOGIN_SSO), 0, "no backend login is attempted without a name");
  assert.equal(await site.client.withSession(() => getCredits(site.client)), "60.00");
  const sent = site.callsTo(CREDITS).at(-1)!.body.clientVariables;
  assert.equal(sent.ClientToken, token.clientToken);
  assert.equal(sent.UserType, "Student");
  assert.equal(sent.Username, "jane.2024");
});

for (const [label, savedSignIn] of [
  ["nothing saved", () => undefined],
  ["a saved token that cannot be read", () => ({ clientToken: "TOK", userType: "", allowedMenus: "" })],
  ["a saved token that names no account", () => saved({ UserName: "jane.2024", exp: inHours(2) })],
] as const) {
  test(`with no name from FBS and ${label}, the board asks for a fresh sign-in`, async () => {
    const site = fakeSite(names(() => ""), { savedSignIn });
    await assert.rejects(site.client.identity(), refused(NO_ACCOUNT));
  });
}

test("a change is refused when FBS's saved sign-in now belongs to someone else", async () => {
  let current = jane();
  const site = fakeSite(names(() => ""), { savedSignIn: () => current });
  await site.client.identity();
  current = bob();
  await assert.rejects(site.client.withSession(async () => "sent", true), refused(ACCOUNT_CHANGED));
});

test("a page that started on the saved sign-in refuses a change once FBS names someone else", async () => {
  let name = "";
  const site = fakeSite({ ...names(() => name), [LOGIN_SSO]: loginAs("88") }, { savedSignIn: () => jane() });
  await site.client.identity();
  name = "bob.2024";
  let sent = false;
  await assert.rejects(
    site.client.withSession(async () => (sent = true), true),
    refused(ACCOUNT_CHANGED),
  );
  assert.equal(sent, false);
});

test("a page that started on the saved sign-in carries on when FBS names the same account again", async () => {
  let name = "";
  const site = fakeSite({ ...names(() => name), [LOGIN_SSO]: loginAs("77") }, { savedSignIn: () => jane() });
  await site.client.identity();
  name = "jane.2024";
  assert.equal(await site.client.withSession(async () => "sent", true), "sent");
  assert.equal(site.count(LOGIN_SSO), 1, "the name is checked against the account once");
  assert.equal(await site.client.withSession(async () => "again", true), "again");
  assert.equal(site.count(LOGIN_SSO), 1);
});

test("a saved sign-in is not used when the page cannot show it is the same account", async () => {
  let name = "jane.2024";
  // FBS's backend login here hands out a token that names no account, so only the name is known.
  const site = fakeSite(names(() => name), { savedSignIn: () => bob() });
  await site.client.identity();
  name = "";
  await assert.rejects(site.client.withSession(async () => "sent", true), refused(ACCOUNT_UNCONFIRMED));
});

test("while FBS names the account, a leftover saved sign-in is never read and cannot block changes", async () => {
  let reads = 0;
  const site = fakeSite({ [LOGIN_SSO]: loginAs("77") }, {
    savedSignIn: () => {
      reads++;
      return bob();
    },
  });
  assert.equal(await site.client.withSession(async () => "sent", true), "sent");
  assert.equal(await site.client.withSession(async () => "again", true), "again");
  assert.equal(reads, 0);
});

test("a token past its expiry by this device's clock is kept for reads, and FBS decides", async () => {
  const site = fakeSite({ [LOGIN_SSO]: loginAs("77", inHours(-1)) });
  await site.client.withSession(() => getCredits(site.client));
  await site.client.withSession(() => getCredits(site.client));
  assert.equal(site.count(LOGIN_SSO), 1, "no new backend login on every request");
});

test("before a change, a token past its expiry is replaced, so the change is not spent on it", async () => {
  let n = 0;
  const site = fakeSite({ [LOGIN_SSO]: () => loginAs("77", n++ === 0 ? inHours(-1) : inHours(2))() });
  await site.client.identity();
  await site.client.withSession(async () => "sent", true);
  assert.equal(site.count(LOGIN_SSO), 2);
  await site.client.withSession(async () => "again", true);
  assert.equal(site.count(LOGIN_SSO), 2);
});

test("a saved token past its expiry is still offered to FBS, which can turn it down", async () => {
  const site = fakeSite(
    {
      ...names(() => ""),
      [CREDITS]: () => ({
        __raw: {
          versionInfo: { hasModuleVersionChanged: false, hasApiVersionChanged: false },
          exception: { name: "ServerException", specificType: "OutSystems.RESTService.Security" },
        },
      }),
    },
    { savedSignIn: () => jane(inHours(-1)) },
  );
  await site.client.identity();
  await assert.rejects(site.client.withSession(() => getCredits(site.client)), (err: unknown) => err instanceof SessionError);
});

test("a page keeps the name it started with when it moves to FBS's saved sign-in", async () => {
  let name = "jane.2024";
  const site = fakeSite({ ...names(() => name), [LOGIN_SSO]: loginAs("77") }, {
    savedSignIn: () => saved({ UserName: "JANE TAN", UserID: "77", exp: inHours(2) }, "Jane Tan"),
  });
  assert.equal((await site.client.identity()).username, "jane.2024");
  name = "";
  assert.equal((await site.client.identity(true)).username, "jane.2024");
});
