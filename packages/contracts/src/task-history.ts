/** A paired device pages one host's retained SQLite history without mutating its live pool. */
const maxHistoryIdBytes = 2048;
const maxClock = "9223372036854775807";
const utf8 = new TextEncoder();
const allowed = new Set(["host_id", "hostId", "q", "limit", "before_updated_at", "before_id"]);

function validClock(value: unknown): value is string {
  return typeof value === "string" && /^(?:0|[1-9][0-9]{0,18})$/.test(value) &&
    (value.length < maxClock.length || value <= maxClock);
}

function validId(value: unknown, maxBytes = maxHistoryIdBytes): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxBytes &&
    !/\p{Cc}/u.test(value) && utf8.encode(value).length <= maxBytes;
}

export function parseTaskHistoryTarget(query: URLSearchParams): { hostId: string; path: string; limit: number } | null {
  const seen = new Set<string>();
  for (const key of query.keys()) {
    const canonical = key === "hostId" ? "host_id" : key;
    if (!allowed.has(key) || seen.has(canonical)) return null;
    seen.add(canonical);
  }
  const hostId = query.get("host_id") ?? query.get("hostId");
  const text = query.get("q");
  const rawLimit = query.get("limit");
  const clock = query.get("before_updated_at");
  const id = query.get("before_id");
  if (!validId(hostId, 256) || (text !== null && (text.length > 256 || utf8.encode(text).length > 256)) ||
      (rawLimit !== null && !/^(?:[1-9]|[1-4][0-9]|50)$/.test(rawLimit)) ||
      (clock === null) !== (id === null) || (clock !== null && (!validClock(clock) || !validId(id)))) return null;
  const target = new URLSearchParams();
  if (text !== null) target.set("q", text);
  if (rawLimit !== null) target.set("limit", rawLimit);
  if (clock !== null && id !== null) {
    target.set("before_updated_at", clock);
    target.set("before_id", id);
  }
  return { hostId, path: "/v1/history/tasks" + (target.size ? `?${target}` : ""), limit: Number(rawLimit ?? 25) };
}

export function validTaskHistoryPage(body: unknown, limit: number): boolean {
  if (typeof body !== "object" || body === null || !("tasks" in body) || !("next_cursor" in body)) return false;
  if (!Array.isArray(body.tasks) || body.tasks.length > limit ||
      body.tasks.some(task => typeof task !== "object" || task === null || !validId(task.id))) return false;
  if ("preview_ids" in body) {
    const present = new Set(body.tasks.map(task => task.id));
    if (!Array.isArray(body.preview_ids) || body.preview_ids.length > present.size ||
        body.preview_ids.some(id => !validId(id) || !present.has(id))) return false;
  }
  const cursor = body.next_cursor;
  return cursor === null || (typeof cursor === "object" && cursor !== null && "updated_at_secs" in cursor &&
    validClock(cursor.updated_at_secs) && "id" in cursor && validId(cursor.id));
}
