// The score as an address and as editable lines. Pure text in, pure text out.

const root = '/music/';

/**
 * The score in a page address, or null when the address holds none.
 * A typed `#` (as in F#m7) ends the path as far as a browser is concerned, so
 * the fragment is read as the rest of the score.
 */
export function scoreFromAddress(pathname, hash = '') {
  let path;
  try { path = decodeURI(pathname); } catch { path = pathname; }
  const at = path.indexOf(root);
  if (at < 0) return null;
  const raw = path.slice(at + root.length) + hash;
  let end = raw.length;
  while (end > 0 && raw.charCodeAt(end - 1) === 47) end--;
  const score = raw.slice(0, end);
  return /^v(?:19|[2-9]\d|\d{3,})(?:[./]|$)/.test(score) ? score : null;
}

const scene = /^[A-Z][A-Za-z0-9]*=/;

/** For editing: each `/` of the link becomes a line, and a scene is spread over indented lines, one part to a line. */
export const asLines = score => score.split('/').map(line => scene.test(line) ? line.split(';').join(';\n  ') : line).join('\n');

/** The link text for edited lines. An indented line continues the line above it; blank lines mean nothing. */
export function asScore(lines) {
  const out = [];
  for (const raw of lines.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^\s/.test(raw) && out.length) out[out.length - 1] += (/[;=]$/.test(out.at(-1)) ? '' : ';') + line;
    else out.push(line);
  }
  return out.join('/').replace(/^(?:https?:\/\/[^/]+)?\/music\//i, '').replace(/\?[^#]*/, '');
}
