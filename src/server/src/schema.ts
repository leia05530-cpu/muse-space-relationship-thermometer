import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const contacts = sqliteTable("contacts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  relation: text("relation").notNull().default("朋友"),
  cadenceDays: integer("cadence_days").notNull().default(30),
  birthday: text("birthday"),
  giftIdeas: text("gift_ideas").notNull().default(""),
  notes: text("notes").notNull().default(""),
  snoozeUntil: text("snooze_until"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const interactions = sqliteTable("interactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  contactId: integer("contact_id").notNull(),
  date: text("date").notNull(),
  channel: text("channel").notNull().default("微信"),
  topic: text("topic").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const gifts = sqliteTable("gifts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  contactId: integer("contact_id").notNull(),
  name: text("name").notNull(),
  occasion: text("occasion").notNull().default("生日"),
  status: text("status", { enum: ["idea", "given"] }).notNull().default("idea"),
  dateGiven: text("date_given"),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
