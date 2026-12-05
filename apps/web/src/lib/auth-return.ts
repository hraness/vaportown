const KEY = "vapor.auth.return";
const TTL_MS = 10 * 60 * 1000;

export function validAuthReturn(value: unknown): string | null {
  if (value === "/pricing?checkout=resume" || value === "/account") return value;
  if (typeof value === "string" && /^\/device\?code=[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(value)) return value;
  return null;
}

export function rememberAuthReturn(path: string): void {
  const safe = validAuthReturn(path);
  if (!safe) return;
  try { localStorage.setItem(KEY, JSON.stringify({ path: safe, createdAt: Date.now() })); } catch { /* private mode can disallow storage */ }
}

export function consumeAuthReturn(): string | null {
  try {
    const raw = localStorage.getItem(KEY); localStorage.removeItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { path?: unknown; createdAt?: unknown };
    if (typeof value.createdAt !== "number" || Date.now() - value.createdAt > TTL_MS || value.createdAt > Date.now()) return null;
    return validAuthReturn(value.path);
  } catch { return null; }
}
