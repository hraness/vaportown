/** The built documents that answer paths under /music. */
export type MusicDocument = "/music/" | "/music/legacy/" | "/music/docs/" | "/music/transfer/";

/**
 * Which document answers a /music path, or null when none does.
 *
 * A text score (edition 19 on) is the whole path after /music/, slashes
 * included, and opens the player. A score from editions 1 to 18 is one signed
 * segment and opens the desk it was made on, which also lives at /music/legacy.
 */
export function musicDocument(pathname: string): MusicDocument | null {
  if (pathname !== "/music" && !pathname.startsWith("/music/")) return null;
  const route = pathname.replace(/\/$/, "");
  if (route === "/music") return "/music/";
  if (route === "/music/transfer") return "/music/transfer/";
  if (route === "/music/docs") return "/music/docs/";
  const edition = /^\/music\/v(\d{1,4})(?:[./]|$)/.exec(route);
  if (edition && Number(edition[1]) >= 19) return "/music/";
  return /^\/music\/[^/]+$/.test(route) ? "/music/legacy/" : null;
}
