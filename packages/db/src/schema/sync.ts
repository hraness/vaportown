import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./auth.js";

export const userSyncDatabases = sqliteTable("user_sync_databases", {
  accountId: text("account_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  databaseId: text("database_id").unique().notNull(),
});

export const syncSchema = { userSyncDatabases } as const;
