/** The built documents that answer paths under /music. */
export type MusicDocument = "/music/" | "/music/legacy/" | "/music/docs/" | "/music/transfer/" | "/music/skill.md";

/**
 * Which document answers a /music path, or null when none does.
 *
 * A text score (edition 19 on) is the whole path after /music/, slashes
 * included, and opens the player. A score from editions 1 to 18 is one signed
 * segment and opens the desk it was made on, which also lives at /music/legacy.
 * /music/skill.md is the agent skill as plain Markdown.
 */
export function musicDocument(pathname: string): MusicDocument | null {
  if (pathname !== "/music" && !pathname.startsWith("/music/")) return null;
  const route = pathname.replace(/\/$/, "");
  if (route === "/music") return "/music/";
  if (route === "/music/transfer") return "/music/transfer/";
  if (route === "/music/docs") return "/music/docs/";
  if (pathname === "/music/skill.md") return "/music/skill.md";
  const edition = /^\/music\/v(\d{1,4})(?:[./]|$)/.exec(route);
  if (edition && Number(edition[1]) >= 19) return "/music/";
  return /^\/music\/[^/]+$/.test(route) ? "/music/legacy/" : null;
}

/** The part of /llms.txt that tells an agent it can write music here. */
export function musicLlmsSection(origin: string): string {
  const site = origin.replace(/\/$/, "");
  return [
    "## Music",
    "",
    `- [Vapor Music skill](${site}/music/skill.md): Write a piece of music as a link. The whole score language, every instrument and effect, and a compact guide to composing in any style. Read it, then answer with a ${site}/music/v19.… link that plays in the browser.`,
    `- [Vapor Music guide](${site}/music/docs): Edit and play a score, or use the DJ set guide to submit the next track to an active browser session.`,
    "",
  ].join("\n");
}
