import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_ACCOUNT, SignInRequired, tokenClaims, type SavedSignIn } from "../src/client.js";
import { getCredits } from "../src/fbs.js";
import { CREDITS, GET_USERNAME, LOGIN_SSO, fakeSite } from "./fake-site.js";

const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A token shaped like FBS's: a JWT whose claims name the account. The signature is never checked here. */
const jwt = (claims: Record<string, unknown>) => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(claims)}.sig`;
const inHours = (h: number) => Math.floor(Date.now() / 1000) + h * 3600;

const saved = (claims: Record<string, unknown>): SavedSignIn => ({
  clientToken: jwt(claims),
  userType: "Student",
  allowedMenus: "",
});

const noName = { [GET_USERNAME]: () => ({ Username: "" }) };

test("tokenClaims reads UserName, UserID and exp, and nothing from text that is not a token", () => {
  const exp = inHours(1);
  assert.deepEqual(tokenClaims(jwt({ UserName: "jane.2024", UserID: 77, exp })), { userName: "jane.2024", userId: "77", exp });
  assert.equal(tokenClaims("TOK"), undefined);
  assert.equal(tokenClaims("a.@@@.c"), undefined);
});

test("when FBS no longer names the account, FBS's own saved sign-in is used as its page uses it", async () => {
  const token = saved({ UserName: "jane.2024", UserID: "77", exp: inHours(2) });
  const site = fakeSite(noName, { savedSignIn: () => token });
  const id = await site.client.identity();
  assert.equal(id.clientToken, token.clientToken);
  assert.equal(id.username, "jane.2024");
  assert.equal(site.count(LOGIN_SSO), 0, "no backend login is attempted without a name");
  assert.equal(await site.client.withSession(() => getCredits(site.client)), "60.00");
  const sent = site.callsTo(CREDITS).at(-1)!.body.clientVariables;
  assert.equal(sent.ClientToken, token.clientToken);
  assert.equal(sent.UserType, "Student");
});

for (const [label, savedSignIn] of [
  ["nothing saved", () => undefined],
  ["a saved token that has run out", () => saved({ UserName: "jane.2024", UserID: "77", exp: inHours(-1) })],
  ["a saved token that cannot be read", () => ({ clientToken: "TOK", userType: "", allowedMenus: "" })],
] as const) {
  test(`with no name from FBS and ${label}, the board asks for a fresh sign-in`, async () => {
    const site = fakeSite(noName, { savedSignIn });
    await assert.rejects(site.client.identity(), (err: unknown) => err instanceof SignInRequired && err.message === NO_ACCOUNT);
  });
}

test("a change is refused when FBS's saved sign-in now belongs to someone else", async () => {
  let current = saved({ UserName: "jane.2024", UserID: "77", exp: inHours(2) });
  const site = fakeSite(noName, { savedSignIn: () => current });
  await site.client.identity();
  current = saved({ UserName: "bob.2024", UserID: "88", exp: inHours(2) });
  await assert.rejects(site.client.withSession(async () => "sent", true), /account in this browser changed/);
});

test("a token about to run out is replaced before it is used again", async () => {
  let n = 0;
  const site = fakeSite({
    [LOGIN_SSO]: () => ({
      LoginResponse: { Token: jwt({ UserName: "jane.2024", UserID: "77", exp: n++ === 0 ? inHours(0) : inHours(2) }), UserTypeText: "Student", AllowedMenus: "", ErrorMessage: "" },
    }),
  });
  await site.client.identity();
  await site.client.identity();
  assert.equal(site.count(LOGIN_SSO), 2);
  await site.client.identity();
  assert.equal(site.count(LOGIN_SSO), 2);
});
