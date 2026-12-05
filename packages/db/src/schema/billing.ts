import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./auth.js";

export const subscriptions = sqliteTable("subscriptions", {
  accountId: text("account_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  stripeCustomerId: text("stripe_customer_id").unique(),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  plan: text("plan").notNull().default("free"),
  status: text("status").notNull().default("inactive"),
  currentPeriodEndMs: integer("current_period_end_ms"),
  cancelAtPeriodEnd: integer("cancel_at_period_end").notNull().default(0),
  updatedAtMs: integer("updated_at_ms").notNull(),
});

export const checkoutAttempts = sqliteTable("checkout_attempts", {
  accountId: text("account_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  generation: integer("generation").notNull(),
  sessionId: text("session_id"),
  url: text("url"),
});

export const deviceAuthCodes = sqliteTable(
  "device_auth_codes",
  {
    deviceCodeHash: text("device_code_hash").primaryKey(),
    userCode: text("user_code").notNull().unique(),
    deviceName: text("device_name").notNull(),
    deviceKind: text("device_kind").notNull(),
    hostId: text("host_id"),
    accountId: text("account_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    status: text("status").notNull().default("pending"),
    createdAtMs: integer("created_at_ms").notNull(),
    expiresAtMs: integer("expires_at_ms").notNull(),
  },
  (table) => [index("idx_device_auth_codes_user_code").on(table.userCode)],
);

export const devices = sqliteTable(
  "devices",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    hostId: text("host_id"),
    tokenHash: text("token_hash").notNull().unique(),
    apnsToken: text("apns_token"),
    apnsEnvironment: text("apns_environment"),
    lastSeenAtMs: integer("last_seen_at_ms").notNull(),
    createdAtMs: integer("created_at_ms").notNull(),
    revokedAtMs: integer("revoked_at_ms"),
  },
  (table) => [index("idx_devices_account").on(table.accountId)],
);

export const billingSchema = {
  subscriptions,
  checkoutAttempts,
  deviceAuthCodes,
  devices,
} as const;
