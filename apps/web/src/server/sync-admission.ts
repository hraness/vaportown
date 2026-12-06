// Reservations survive a DO restart. Unused in-memory permits are forfeited on eviction.
export interface SyncBudgetSql {
  exec(sql: string, ...params: (string | number)[]): { toArray(): Record<string, unknown>[] };
}
const limits = { requests: 500_000, blobRequests: 30_000, readRows: 50_000_000, writeRows: 1_500_000 };
type Resource = keyof typeof limits;

export class SyncAdmission {
  private month = "";
  private readonly available = new Map<Resource, number>();
  private ready = false;
  private readonly sealed = new Set<Resource>();
  constructor(private readonly sql: SyncBudgetSql) {}

  take(month: string, resource: Resource, units: number): boolean {
    if (!Number.isSafeInteger(units) || units <= 0 || units > limits[resource]) return false;
    if (this.month !== month) { this.month = month; this.available.clear(); this.sealed.clear(); }
    const local = this.available.get(resource) ?? 0;
    if (units <= local) {
      this.available.set(resource, local - units);
      return true;
    }
    if (this.sealed.has(resource)) return false;
    if (!this.ready) {
      this.sql.exec("CREATE TABLE IF NOT EXISTS sync_admission (resource TEXT PRIMARY KEY, month TEXT NOT NULL, used INTEGER NOT NULL)");
      this.ready = true;
    }
    const usedRow = this.sql.exec("SELECT used FROM sync_admission WHERE resource=? AND month=?", resource, month).toArray()[0];
    const used = Number(usedRow?.used ?? 0);
    const block = Math.min(limits[resource] - used, Math.max(units - local, 256));
    if (block === limits[resource] - used) this.sealed.add(resource);
    if (block <= 0) return false;
    this.sql.exec("INSERT INTO sync_admission (resource,month,used) VALUES (?,?,?) ON CONFLICT(resource) DO UPDATE SET month=excluded.month,used=excluded.used",
      resource, month, used + block);
    const permitted = local + block >= units;
    this.available.set(resource, local + block - (permitted ? units : 0));
    return permitted;
  }
}
