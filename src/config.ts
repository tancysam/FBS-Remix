export const ORIGIN = "https://fbsm.intranet.smu.edu.sg";
export const BASE = `${ORIGIN}/FBSMobile_UI/`;
export const SCREEN_PREFIX = "screenservices/FBSMobile_UI/";

/** CSRF token OutSystems uses when nobody is signed in. Seeing it means the session is gone. */
export const ANONYMOUS_CSRF = "T6C+9iB49TLra4jEsMeSckDMNhQ=";

export const NULL_DATETIME = "1900-01-01T00:00:00";

/** FBS runs on Singapore time, which has no daylight saving. */
export const SGT_OFFSET = "+08:00";

export const REQUEST_TIMEOUT_MS = 30_000;
/** Smallest gap between two requests, so the server never sees a burst. */
export const MIN_REQUEST_GAP_MS = 400;

/** FBS signs you out after about 30 idle minutes, so an open board pings it more often than that. */
export const KEEPALIVE_MINUTES = 20;
