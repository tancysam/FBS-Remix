/** Written by the board and demo builds from package.json (`extension/vite.board.config.ts`, `vite.demo.config.ts`). */
declare const __FBS_REMIX_VERSION__: string | undefined;

/** FBS Remix's version, or "" in a build that does not set it. */
export const VERSION = typeof __FBS_REMIX_VERSION__ === "string" ? __FBS_REMIX_VERSION__ : "";
