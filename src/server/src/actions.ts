import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const contactOut = z.object({
  id: z.number(), name: z.string(), relation: z.string(), cadenceDays: z.number(),
  birthday: z.string().nullable(), giftIdeas: z.string(), notes: z.string(),
  snoozeUntil: z.string().nullable(), createdAt: z.string(),
});
const interactionOut = z.object({
  id: z.number(), contactId: z.number(), date: z.string(), channel: z.string(), topic: z.string(),
});
const giftOut = z.object({
  id: z.number(), contactId: z.number(), name: z.string(), occasion: z.string(),
  status: z.enum(["idea", "given"]), dateGiven: z.string().nullable(), note: z.string(),
});
const ok = z.object({ ok: z.literal(true) });

const contactInput = {
  name: z.string().trim().min(1, "请填写名字").max(40),
  relation: z.string().trim().min(1).max(20),
  cadenceDays: z.number().int().min(1).max(730),
  birthday: z.string().max(10).nullable(),
  giftIdeas: z.string().max(500),
  notes: z.string().max(1000),
};

export const Actions = {
  getState: defineAction({
    description: "读取全部联系人、联系记录与礼物清单",
    request: z.object({}),
    response: z.object({
      contacts: z.array(contactOut),
      interactions: z.array(interactionOut),
      gifts: z.array(giftOut),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [contacts, interactions, gifts] = await Promise.all([
        db.select().from(schema.contacts).orderBy(asc(schema.contacts.id)),
        db.select().from(schema.interactions).orderBy(desc(schema.interactions.date), desc(schema.interactions.id)),
        db.select().from(schema.gifts).orderBy(desc(schema.gifts.id)),
      ]);
      return {
        contacts: contacts.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
        interactions: interactions.map(({ id, contactId, date, channel, topic }) => ({ id, contactId, date, channel, topic })),
        gifts: gifts.map(({ id, contactId, name, occasion, status, dateGiven, note }) => ({ id, contactId, name, occasion, status, dateGiven, note })),
      };
    },
  }),

  addContact: defineAction({
    description: "新增一位联系人，可同时记下上次联系日期与聊了什么",
    request: z.object({
      ...contactInput,
      lastDate: z.string().max(10).nullable(),
      lastTopic: z.string().max(200),
      lastChannel: z.string().max(20),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { lastDate, lastTopic, lastChannel, ...contact } = args;
      const [row] = await db.insert(schema.contacts).values(contact).returning();
      if (!row) throw new Error("添加失败，请重试");
      if (lastDate) {
        await db.insert(schema.interactions).values({
          contactId: row.id, date: lastDate, channel: lastChannel || "微信", topic: lastTopic,
        });
      }
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateContact: defineAction({
    description: "修改联系人的关系、联系频率、生日、礼物想法与备注",
    request: z.object({ id: z.number().int().positive(), ...contactInput }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const { id, ...rest } = args;
      await db.update(schema.contacts).set(rest).where(eq(schema.contacts.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteContact: defineAction({
    description: "删除一位联系人及其联系记录与礼物",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.interactions).where(eq(schema.interactions.contactId, args.id)),
        db.delete(schema.gifts).where(eq(schema.gifts.contactId, args.id)),
        db.delete(schema.contacts).where(eq(schema.contacts.id, args.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  snoozeContact: defineAction({
    description: "把某人从该联系队列里延后提醒到指定日期（传 null 取消延后）",
    request: z.object({ id: z.number().int().positive(), until: z.string().max(10).nullable() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.contacts).set({ snoozeUntil: args.until }).where(eq(schema.contacts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  logContact: defineAction({
    description: "记一次联系：日期、方式、上次聊了什么",
    request: z.object({
      contactId: z.number().int().positive(),
      date: z.string().min(10).max(10),
      channel: z.string().trim().min(1).max(20),
      topic: z.string().max(200),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.interactions).values(args).returning();
      if (!row) throw new Error("记录失败，请重试");
      await db.update(schema.contacts).set({ snoozeUntil: null }).where(eq(schema.contacts.id, args.contactId));
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteInteraction: defineAction({
    description: "删除一条联系记录",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.interactions).where(eq(schema.interactions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addGift: defineAction({
    description: "为某人添加一个礼物想法或已送记录",
    request: z.object({
      contactId: z.number().int().positive(),
      name: z.string().trim().min(1, "请填写礼物").max(80),
      occasion: z.string().trim().min(1).max(20),
      status: z.enum(["idea", "given"]),
      dateGiven: z.string().max(10).nullable(),
      note: z.string().max(300),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.gifts).values(args).returning();
      if (!row) throw new Error("添加失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateGift: defineAction({
    description: "更新礼物状态（想法 / 已送）",
    request: z.object({
      id: z.number().int().positive(),
      status: z.enum(["idea", "given"]),
      dateGiven: z.string().max(10).nullable(),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.update(schema.gifts).set({ status: args.status, dateGiven: args.dateGiven }).where(eq(schema.gifts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteGift: defineAction({
    description: "删除一条礼物记录",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.gifts).where(eq(schema.gifts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
