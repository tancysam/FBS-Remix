/**
 * The demos' stand-in for `src/client.ts`, used with `sample-service.ts`. The board still creates a client in
 * `lib/api.ts`, but the made-up service never uses it, so this one has no way to send anything at all.
 */
export { FbsApiError, SessionError, type Priority } from "../../../src/client.js";

export class FbsClient {
  constructor(_options: unknown) {}
}
