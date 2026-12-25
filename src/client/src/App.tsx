import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
  BellRing, Cake, CalendarClock, Check, ChevronRight, Clock3, Gift, HeartHandshake,
  MessageCircleHeart, Pencil, Plus, Search, Snowflake, Thermometer, Trash2, Users, X,
} from "lucide-react";

const FIELDS = actionFields<typeof Actions>();
type State = ApiResponse<typeof api, "getState">;
type Contact = State["contacts"][number];
type Interaction = State["interactions"][number];
type GiftRow = State["gifts"][number];

const RELATIONS = ["家人", "好友", "朋友", "伴侣", "同事", "同学", "客户", "老师", "邻居", "其他"];
const CHANNELS = ["微信", "电话", "见面", "视频", "邮件", "其他"];
const CADENCES = [
  { days: 3, label: "每3天" }, { days: 7, label: "每周" }, { days: 14, label: "每2周" },
  { days: 30, label: "每月" }, { days: 60, label: "每2月" }, { days: 90, label: "每季度" },
  { days: 180, label: "每半年" }, { days: 365, label: "每年" },
];
const AVATAR_COLORS = ["#e94f37", "#1f7a8c", "#e9a23b", "#7c4d8c", "#2e8b6e", "#c44b7a", "#4a6fc5", "#b05c2a"];

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function parseDay(s: string): Date { return new Date(`${s}T00:00:00`); }
function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86400000);
}
function addDays(base: string, n: number): string {
  const d = parseDay(base); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtDay(s: string): string {
  const d = parseDay(s);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function agoLabel(days: number): string {
  if (days <= 0) return "今天";
  if (days === 1) return "昨天";
  if (days < 30) return `${days}天前`;
  if (days < 365) return `${Math.floor(days / 30)}个月前`;
  return `${(days / 365).toFixed(1).replace(/\.0$/, "")}年前`;
}

interface BirthdayInfo { daysUntil: number; dateLabel: string; turning: number | null }
function birthdayInfo(birthday: string | null, today: string): BirthdayInfo | null {
  if (!birthday) return null;
  const parts = birthday.split("-").map(Number);
  let year: number | null = null; let month = 0; let day = 0;
  if (parts.length === 3) { year = parts[0] ?? null; month = parts[1] ?? 0; day = parts[2] ?? 0; }
  else if (parts.length === 2) { month = parts[0] ?? 0; day = parts[1] ?? 0; }
  if (!month || !day) return null;
  const t = parseDay(today);
  let next = new Date(t.getFullYear(), month - 1, day);
  if (next.getTime() < t.getTime()) next = new Date(t.getFullYear() + 1, month - 1, day);
  const daysUntil = Math.round((next.getTime() - t.getTime()) / 86400000);
  return {
    daysUntil,
    dateLabel: `${month}月${day}日`,
    turning: year ? next.getFullYear() - year : null,
  };
}

interface Enriched {
  contact: Contact; last: Interaction | null; daysSince: number | null;
  ratio: number | null; score: number | null; tempC: number | null;
  label: string; color: string; birthday: BirthdayInfo | null;
  snoozed: boolean; inQueue: boolean; priority: number; queueReason: string;
}
function enrich(contact: Contact, interactions: Interaction[], today: string): Enriched {
  const mine = interactions.filter((i) => i.contactId === contact.id);
  const last = mine[0] ?? null;
  const daysSince = last ? Math.max(0, daysBetween(last.date, today)) : null;
  const ratio = daysSince !== null ? daysSince / contact.cadenceDays : null;
  const score = ratio !== null ? Math.round(100 * Math.exp(-0.65 * ratio)) : null;
  const tempC = score !== null ? Math.round((34.6 + score * 0.039) * 10) / 10 : null;
  let label = "未记录"; let color = "var(--dim)";
  if (score !== null) {
    if (score >= 75) { label = "热络"; color = "#e94f37"; }
    else if (score >= 55) { label = "温暖"; color = "#e97a37"; }
    else if (score >= 38) { label = "正常"; color = "#e9a23b"; }
    else if (score >= 22) { label = "微凉"; color = "#5b9aa8"; }
    else if (score >= 10) { label = "凉了"; color = "#1f7a8c"; }
    else { label = "冰点附近"; color = "#2a5f9e"; }
  }
  const birthday = birthdayInfo(contact.birthday, today);
  const snoozed = !!contact.snoozeUntil && contact.snoozeUntil > today;
  const birthdaySoon = birthday !== null && birthday.daysUntil <= 14;
  const due = ratio === null || ratio >= 0.85;
  const inQueue = !snoozed && (due || birthdaySoon);
  const priority = (ratio ?? 1.2) + (birthdaySoon && birthday ? ((14 - birthday.daysUntil) / 14) * 0.9 : 0);
  let queueReason = "";
  if (birthday && birthday.daysUntil === 0) queueReason = "今天生日";
  else if (birthdaySoon && birthday) queueReason = `生日还有${birthday.daysUntil}天`;
  else if (!last) queueReason = "还没记过联系";
  else if (ratio !== null && ratio >= 1 && daysSince !== null) queueReason = `超期${daysSince - contact.cadenceDays}天没联系`;
  else if (daysSince !== null) queueReason = `快到联系节奏了（${agoLabel(daysSince)}）`;
  return { contact, last, daysSince, ratio, score, tempC, label, color, birthday, snoozed, inQueue, priority, queueReason };
}

function avatarColor(name: string): string {
  let h = 0; for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 997;
  return AVATAR_COLORS[h % AVATAR_COLORS.length] ?? AVATAR_COLORS[0]!;
}
function cadenceLabel(days: number): string {
  return CADENCES.find((c) => c.days === days)?.label ?? `每${days}天`;
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [tab, setTab] = useState<"queue" | "all" | "birthday">("queue");
  const [search, setSearch] = useState("");
  const [relationFilter, setRelationFilter] = useState("全部");
  const [sort, setSort] = useState<"cold" | "recent" | "birthday" | "name">("cold");
  const [notice, setNotice] = useState("");
  const [showAdd, setShowAdd] = useState<{ relation: string; cadenceDays: number } | null>(null);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [logFor, setLogFor] = useState<Contact | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const fail = (e: unknown) => setNotice(e instanceof Error ? e.message : "操作失败，请重试");

  const snooze = useMutation({
    mutationFn: (v: { id: number; until: string | null; name: string }) => api.snoozeContact({ id: v.id, until: v.until }),
    onSuccess: (_d, v) => { setNotice(v.until ? `已把${v.name}延后到${fmtDay(v.until)}再提醒` : `已恢复提醒${v.name}`); invalidate(); },
    onError: fail,
  });
  const removeContact = useMutation({
    mutationFn: (id: number) => api.deleteContact({ id }),
    onSuccess: () => { setNotice("已删除"); setDetailId(null); invalidate(); },
    onError: fail,
  });

  const today = todayStr();
  const data = state.data;
  const enriched = useMemo(
    () => (data ? data.contacts.map((c) => enrich(c, data.interactions, today)) : []),
    [data, today],
  );
  const queue = useMemo(
    () => enriched.filter((e) => e.inQueue).sort((a, b) => b.priority - a.priority),
    [enriched],
  );
  const scored = enriched.filter((e) => e.tempC !== null);
  const avgTemp = scored.length ? Math.round((scored.reduce((s, e) => s + (e.tempC ?? 0), 0) / scored.length) * 10) / 10 : null;
  const birthdays30 = enriched.filter((e) => e.birthday && e.birthday.daysUntil <= 30).length;
  const detail = detailId !== null ? enriched.find((e) => e.contact.id === detailId) ?? null : null;

  const filtered = useMemo(() => {
    let list = enriched.filter((e) =>
      (relationFilter === "全部" || e.contact.relation === relationFilter) &&
      (e.contact.name.includes(search.trim()) || e.contact.notes.includes(search.trim()) || (e.last?.topic ?? "").includes(search.trim())),
    );
    list = [...list].sort((a, b) => {
      if (sort === "name") return a.contact.name.localeCompare(b.contact.name, "zh");
      if (sort === "recent") return (a.daysSince ?? 99999) - (b.daysSince ?? 99999);
      if (sort === "birthday") return (a.birthday?.daysUntil ?? 9999) - (b.birthday?.daysUntil ?? 9999);
      return (a.score ?? -1) - (b.score ?? -1);
    });
    return list;
  }, [enriched, search, relationFilter, sort]);

  const birthdayList = useMemo(
    () => enriched.filter((e) => e.birthday).sort((a, b) => (a.birthday?.daysUntil ?? 9999) - (b.birthday?.daysUntil ?? 9999)),
    [enriched],
  );

  if (state.isPending) return <Shell><p className="py-16 text-center text-[var(--dim)]">正在量温度…</p></Shell>;
  if (state.error || !data) return (
    <Shell>
      <div className="py-16 text-center">
        <p className="text-[var(--dim)]">读取失败，请重试。</p>
        <button type="button" onClick={() => state.refetch()} className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 font-medium text-[var(--on-accent)]">重新读取</button>
      </div>
    </Shell>
  );

  const top = queue[0] ?? null;

  return (
    <Shell>
      {/* Hero thermometer */}
      <section className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm ring-1 ring-[var(--border)]">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm text-[var(--dim)]"><Thermometer size={16} /> 人际平均温度</p>
            <p className="font-display mt-1 text-5xl font-semibold leading-none">
              {avgTemp !== null ? <>{avgTemp.toFixed(1)}<span className="text-2xl">°C</span></> : "—"}
            </p>
            <p className="mt-2 text-sm text-[var(--dim)]">
              {enriched.length === 0
                ? "还没有联系人，先添加你在乎的人。"
                : queue.length > 0
                  ? `有 ${queue.length} 个人在等你联系${birthdays30 ? `，30 天内 ${birthdays30} 个生日` : ""}。`
                  : "都保持得不错，暂时没人需要联系。"}
            </p>
          </div>
          <div className="grid shrink-0 grid-cols-1 gap-2 text-center">
            <Stat value={String(enriched.length)} label="联系人" />
            <Stat value={String(queue.length)} label="该联系" accent={queue.length > 0} />
            <Stat value={String(birthdays30)} label="近30天生日" />
          </div>
        </div>
        <ThermoScale tempC={avgTemp} />
        <button
          type="button"
          onClick={() => setShowAdd({ relation: "朋友", cadenceDays: 30 })}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3 font-medium text-[var(--on-accent)] active:opacity-80"
        >
          <Plus size={18} /> 添加联系人
        </button>
      </section>

      {notice && (
        <p role="status" className="mt-3 flex items-center justify-between rounded-2xl bg-[var(--surface2)] px-4 py-2.5 text-sm">
          <span>{notice}</span>
          <button type="button" aria-label="关闭提示" onClick={() => setNotice("")} className="p-1"><X size={16} /></button>
        </p>
      )}

      {/* Tabs */}
      <nav aria-label="视图" className="mt-5 grid grid-cols-3 gap-1 rounded-full bg-[var(--surface2)] p-1">
        {([
          { key: "queue", label: `该联系${queue.length ? ` (${queue.length})` : ""}`, icon: <BellRing size={16} /> },
          { key: "all", label: "全部联系人", icon: <Users size={16} /> },
          { key: "birthday", label: "生日礼物", icon: <Cake size={16} /> },
        ] as const).map((t) => (
          <button
            key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => setTab(t.key)}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-medium ${tab === t.key ? "bg-[var(--surface)] shadow-sm" : "text-[var(--dim)]"}`}
          >
            {t.icon}{t.label}
          </button>
        ))}
      </nav>

      {enriched.length === 0 ? (
        <EmptyState onAdd={(relation, cadenceDays) => setShowAdd({ relation, cadenceDays })} />
      ) : tab === "queue" ? (
        <section className="mt-5 space-y-3">
          {top && (
            <article className="rounded-3xl p-5 text-white shadow-sm" style={{ background: `linear-gradient(135deg, ${top.color}, #2b1b2e)` }}>
              <p className="text-sm opacity-85">先找 TA · {top.queueReason}</p>
              <div className="mt-2 flex items-center gap-3">
                <Avatar name={top.contact.name} size={52} />
                <div className="min-w-0">
                  <h2 className="font-display truncate text-2xl font-semibold">{top.contact.name}</h2>
                  <p className="text-sm opacity-85">
                    {top.contact.relation} · {top.tempC !== null ? `${top.tempC.toFixed(1)}°C ${top.label}` : "还没记过联系"}
                    {top.daysSince !== null ? ` · 上次${agoLabel(top.daysSince)}` : ""}
                  </p>
                </div>
              </div>
              {top.last?.topic && <p className="mt-3 rounded-2xl bg-white/15 px-4 py-3 text-sm">上次聊到：{top.last.topic}</p>}
              {top.birthday && top.birthday.daysUntil <= 14 && (
                <p className="mt-2 text-sm opacity-90">生日 {top.birthday.dateLabel}{top.birthday.daysUntil === 0 ? "，就是今天" : `，还有 ${top.birthday.daysUntil} 天`}
                  {top.contact.giftIdeas ? ` · 礼物想法：${top.contact.giftIdeas}` : ""}</p>
              )}
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setLogFor(top.contact)} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-white py-3 font-medium text-[#2b1b2e] active:opacity-85">
                  <MessageCircleHeart size={18} /> 聊过了，记一次
                </button>
                <button type="button" aria-label={`把${top.contact.name}延后7天提醒`} onClick={() => snooze.mutate({ id: top.contact.id, until: addDays(today, 7), name: top.contact.name })} className="rounded-full bg-white/20 px-4 py-3 text-sm font-medium active:opacity-85">
                  延后7天
                </button>
              </div>
            </article>
          )}
          {queue.length === 0 ? (
            <div className="rounded-3xl bg-[var(--surface)] p-8 text-center ring-1 ring-[var(--border)]">
              <HeartHandshake className="mx-auto text-[var(--accent)]" size={36} />
              <p className="font-display mt-3 text-lg font-semibold">队列清空了</p>
              <p className="mt-1 text-sm text-[var(--dim)]">每个人都在自己的联系节奏里。有人快到时间或生日临近时，会自动出现在这里。</p>
            </div>
          ) : queue.slice(1).map((e) => (
            <ContactCard key={e.contact.id} e={e} showReason
              onLog={() => setLogFor(e.contact)} onOpen={() => setDetailId(e.contact.id)}
              onSnooze={() => snooze.mutate({ id: e.contact.id, until: addDays(today, 7), name: e.contact.name })} />
          ))}
          {enriched.some((e) => e.snoozed) && (
            <p className="pt-1 text-center text-xs text-[var(--dim)]">
              已延后提醒：{enriched.filter((e) => e.snoozed).map((e) => `${e.contact.name}（${e.contact.snoozeUntil ? fmtDay(e.contact.snoozeUntil) : ""}）`).join("、")}
            </p>
          )}
        </section>
      ) : tab === "all" ? (
        <section className="mt-5">
          <div className="flex gap-2">
            <label className="flex flex-1 items-center gap-2 rounded-full bg-[var(--surface)] px-4 ring-1 ring-[var(--border)]">
              <Search size={16} className="shrink-0 text-[var(--dim)]" />
              <input aria-label="搜索联系人" value={search} onChange={(ev) => setSearch(ev.target.value)} placeholder="搜名字、上次话题…" className="w-full bg-transparent py-2.5 outline-none" />
            </label>
            <select aria-label="排序方式" value={sort} onChange={(ev) => setSort(ev.target.value as typeof sort)} className="rounded-full bg-[var(--surface)] px-3 ring-1 ring-[var(--border)]">
              <option value="cold">最凉优先</option>
              <option value="recent">最近联系</option>
              <option value="birthday">生日临近</option>
              <option value="name">按名字</option>
            </select>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {["全部", ...RELATIONS.filter((r) => enriched.some((e) => e.contact.relation === r))].map((r) => (
              <button key={r} type="button" aria-pressed={relationFilter === r} onClick={() => setRelationFilter(r)}
                className={`rounded-full px-3.5 py-1.5 text-sm ${relationFilter === r ? "bg-[var(--text)] text-[var(--bg)]" : "bg-[var(--surface)] ring-1 ring-[var(--border)]"}`}>
                {r}
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {filtered.map((e) => (
              <ContactCard key={e.contact.id} e={e}
                onLog={() => setLogFor(e.contact)} onOpen={() => setDetailId(e.contact.id)} />
            ))}
          </div>
          {filtered.length === 0 && <p className="py-10 text-center text-sm text-[var(--dim)]">没有符合的联系人。</p>}
        </section>
      ) : (
        <BirthdayTab list={birthdayList} gifts={data.gifts} enriched={enriched}
          onOpen={(id) => setDetailId(id)} onLog={(c) => setLogFor(c)} />
      )}

      <p className="mt-8 text-center text-xs leading-relaxed text-[var(--dim)]">
        温度按「距上次联系 ÷ 你设定的联系频率」计算：刚聊完最热，超过节奏越久越凉。
      </p>

      {showAdd && (
        <Modal title="添加联系人" onClose={() => setShowAdd(null)}>
          <ContactForm key={`${showAdd.relation}-${showAdd.cadenceDays}`}
            initial={{ name: "", relation: showAdd.relation, cadenceDays: showAdd.cadenceDays, birthday: "", giftIdeas: "", notes: "" }}
            isNew onDone={(msg) => { setShowAdd(null); setNotice(msg); invalidate(); }} onError={fail} />
        </Modal>
      )}
      {editing && (
        <Modal title={`编辑 ${editing.name}`} onClose={() => setEditing(null)}>
          <ContactForm key={editing.id} contactId={editing.id}
            initial={{ name: editing.name, relation: editing.relation, cadenceDays: editing.cadenceDays, birthday: editing.birthday ?? "", giftIdeas: editing.giftIdeas, notes: editing.notes }}
            onDone={(msg) => { setEditing(null); setNotice(msg); invalidate(); }} onError={fail} />
        </Modal>
      )}
      {logFor && (
        <Modal title={`和 ${logFor.name} 聊过了`} onClose={() => setLogFor(null)}>
          <LogForm contact={logFor} onDone={() => { setLogFor(null); setNotice(`已记下和${logFor.name}的联系，温度回升了`); invalidate(); }} onError={fail} />
        </Modal>
      )}
      {detail && (
        <Modal title={detail.contact.name} onClose={() => setDetailId(null)}>
          <Detail e={detail}
            interactions={data.interactions.filter((i) => i.contactId === detail.contact.id)}
            gifts={data.gifts.filter((g) => g.contactId === detail.contact.id)}
            onLog={() => { setDetailId(null); setLogFor(detail.contact); }}
            onEdit={() => { setDetailId(null); setEditing(detail.contact); }}
            onDelete={() => removeContact.mutate(detail.contact.id)}
            onSnooze={(until) => snooze.mutate({ id: detail.contact.id, until, name: detail.contact.name })}
            onChanged={() => invalidate()} onError={fail} today={today} />
        </Modal>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10 pt-4">{children}</main>
    </div>
  );
}
function Stat({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl px-3 py-2 ${accent ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>
      <p className="text-lg font-semibold leading-none">{value}</p>
      <p className={`mt-1 text-[11px] ${accent ? "opacity-85" : "text-[var(--dim)]"}`}>{label}</p>
    </div>
  );
}
function ThermoScale({ tempC }: { tempC: number | null }) {
  const pct = tempC === null ? 0 : Math.min(100, Math.max(0, ((tempC - 34.6) / 3.9) * 100));
  return (
    <div className="mt-5">
      <div className="relative h-3.5 rounded-full" style={{ background: "linear-gradient(90deg,#2a5f9e,#1f7a8c 35%,#e9a23b 65%,#e94f37)" }}>
        {tempC !== null && (
          <div className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[var(--text)] shadow" style={{ left: `${pct}%` }} />
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-[var(--dim)]">
        <span className="flex items-center gap-1"><Snowflake size={12} />冰点 34.6°</span>
        <span>正常 36.5°</span>
        <span>热络 38.5°</span>
      </div>
    </div>
  );
}
function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: avatarColor(name), fontSize: size * 0.42 }}>
      {name.slice(0, 1)}
    </span>
  );
}

function ContactCard({ e, showReason, onLog, onOpen, onSnooze }: {
  e: Enriched; showReason?: boolean; onLog: () => void; onOpen: () => void; onSnooze?: () => void;
}) {
  const c = e.contact;
  return (
    <article className="rounded-3xl bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
      <div className="flex items-start gap-3">
        <Avatar name={c.name} />
        <button type="button" onClick={onOpen} aria-label={`查看${c.name}详情`} className="min-w-0 flex-1 text-left">
          <span className="flex items-center gap-2">
            <span className="font-display truncate text-lg font-semibold">{c.name}</span>
            <span className="shrink-0 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-xs text-[var(--dim)]">{c.relation}</span>
            <ChevronRight size={16} className="shrink-0 text-[var(--dim)]" />
          </span>
          <span className="mt-0.5 block text-sm text-[var(--dim)]">
            {e.last
              ? <>上次{agoLabel(e.daysSince ?? 0)} · {e.last.channel}{e.last.topic ? ` · ${e.last.topic}` : ""}</>
              : "还没记过联系"}
          </span>
          <span className="mt-0.5 block text-xs text-[var(--dim)]">
            {cadenceLabel(c.cadenceDays)}联系一次
            {e.birthday ? ` · ${e.birthday.dateLabel}${e.birthday.daysUntil === 0 ? "（今天）" : `（${e.birthday.daysUntil}天后）`}` : ""}
            {e.snoozed && c.snoozeUntil ? ` · 已延后到${fmtDay(c.snoozeUntil)}` : ""}
          </span>
          {showReason && e.queueReason && <span className="mt-1 block text-xs font-medium" style={{ color: e.color }}>{e.queueReason}</span>}
        </button>
        <div className="shrink-0 text-right">
          <p className="text-lg font-semibold leading-none" style={{ color: e.color }}>
            {e.tempC !== null ? `${e.tempC.toFixed(1)}°` : "—"}
          </p>
          <p className="mt-1 text-xs" style={{ color: e.color }}>{e.label}</p>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" aria-hidden>
        <div className="h-full rounded-full transition-all" style={{ width: `${e.score ?? 0}%`, background: e.color }} />
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onLog} aria-label={`记一次和${c.name}的联系`}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--surface2)] py-2.5 text-sm font-medium active:opacity-75">
          <MessageCircleHeart size={16} /> 聊过了
        </button>
        {onSnooze && (
          <button type="button" onClick={onSnooze} aria-label={`把${c.name}延后7天提醒`}
            className="flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm text-[var(--dim)] ring-1 ring-[var(--border)] active:opacity-75">
            <Clock3 size={15} /> 延后7天
          </button>
        )}
      </div>
    </article>
  );
}

function EmptyState({ onAdd }: { onAdd: (relation: string, cadenceDays: number) => void }) {
  const presets: { relation: string; cadenceDays: number; hint: string }[] = [
    { relation: "家人", cadenceDays: 7, hint: "每周联系" },
    { relation: "好友", cadenceDays: 30, hint: "每月联系" },
    { relation: "同事", cadenceDays: 14, hint: "每2周联系" },
    { relation: "同学", cadenceDays: 90, hint: "每季度联系" },
  ];
  return (
    <section className="mt-5 rounded-3xl bg-[var(--surface)] p-6 text-center ring-1 ring-[var(--border)]">
      <Thermometer className="mx-auto text-[var(--accent)]" size={40} />
      <h2 className="font-display mt-3 text-xl font-semibold">把你在乎的人放进来</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--dim)]">
        给每个人设一个联系节奏，记下上次聊了什么、生日和礼物想法。谁凉了、谁生日快到了，这里会排好队提醒你。
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2 text-left">
        {presets.map((p) => (
          <button key={p.relation} type="button" onClick={() => onAdd(p.relation, p.cadenceDays)}
            aria-label={`添加一位${p.relation}，${p.hint}`}
            className="rounded-2xl bg-[var(--surface2)] px-4 py-3 active:opacity-75">
            <span className="block font-medium">添加{p.relation}</span>
            <span className="text-xs text-[var(--dim)]">{p.hint}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function BirthdayTab({ list, gifts, enriched, onOpen, onLog }: {
  list: Enriched[]; gifts: GiftRow[]; enriched: Enriched[];
  onOpen: (id: number) => void; onLog: (c: Contact) => void;
}) {
  const ideas = gifts.filter((g) => g.status === "idea");
  const given = gifts.filter((g) => g.status === "given");
  const nameOf = (id: number) => enriched.find((e) => e.contact.id === id)?.contact.name ?? "";
  return (
    <section className="mt-5 space-y-6">
      <div>
        <h2 className="font-display flex items-center gap-2 text-lg font-semibold"><Cake size={19} className="text-[var(--accent)]" /> 生日倒计时</h2>
        {list.length === 0
          ? <p className="mt-3 rounded-3xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)] ring-1 ring-[var(--border)]">还没有人填生日。在联系人详情里编辑，填上生日就会出现在这里。</p>
          : <div className="mt-3 space-y-2.5">
              {list.map((e) => (
                <article key={e.contact.id} className={`flex items-center gap-3 rounded-3xl p-4 ring-1 ${e.birthday && e.birthday.daysUntil <= 14 ? "bg-[var(--surface2)] ring-[var(--accent)]/40" : "bg-[var(--surface)] ring-[var(--border)]"}`}>
                  <Avatar name={e.contact.name} size={40} />
                  <button type="button" onClick={() => onOpen(e.contact.id)} aria-label={`查看${e.contact.name}详情`} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-medium">{e.contact.name}
                      {e.birthday?.turning ? <span className="ml-2 text-xs text-[var(--dim)]">满{e.birthday.turning}岁</span> : null}
                    </span>
                    <span className="block truncate text-xs text-[var(--dim)]">
                      {e.birthday?.dateLabel}
                      {e.contact.giftIdeas ? ` · 礼物想法：${e.contact.giftIdeas}` : " · 还没想好礼物"}
                    </span>
                  </button>
                  <span className="shrink-0 text-right">
                    <span className="block text-lg font-semibold leading-none" style={{ color: e.birthday && e.birthday.daysUntil <= 14 ? "var(--accent)" : undefined }}>
                      {e.birthday?.daysUntil === 0 ? "今天" : `${e.birthday?.daysUntil}天`}
                    </span>
                    <span className="text-[11px] text-[var(--dim)]">{e.birthday?.daysUntil === 0 ? "生日快乐" : "后生日"}</span>
                  </span>
                  <button type="button" onClick={() => onLog(e.contact)} aria-label={`记一次和${e.contact.name}的联系`} className="shrink-0 rounded-full bg-[var(--surface)] px-3 py-2 text-xs font-medium ring-1 ring-[var(--border)]">聊过了</button>
                </article>
              ))}
            </div>}
      </div>

      <div>
        <h2 className="font-display flex items-center gap-2 text-lg font-semibold"><Gift size={19} className="text-[var(--accent)]" /> 礼物想法</h2>
        {ideas.length === 0
          ? <p className="mt-3 rounded-3xl bg-[var(--surface)] p-5 text-sm text-[var(--dim)] ring-1 ring-[var(--border)]">平时想到适合谁的礼物，就记到 TA 的详情里，送礼时不用临时想。</p>
          : <ul className="mt-3 space-y-2">
              {ideas.map((g) => (
                <li key={g.id} className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3 ring-1 ring-[var(--border)]">
                  <Gift size={16} className="shrink-0 text-[var(--warm)]" />
                  <span className="min-w-0 flex-1 truncate text-sm"><b>{g.name}</b><span className="text-[var(--dim)]"> · 送{nameOf(g.contactId)}（{g.occasion}）{g.note ? ` · ${g.note}` : ""}</span></span>
                </li>
              ))}
            </ul>}
      </div>

      {given.length > 0 && (
        <div>
          <h2 className="font-display flex items-center gap-2 text-lg font-semibold"><Check size={19} className="text-[var(--cold)]" /> 已送出</h2>
          <ul className="mt-3 space-y-2">
            {given.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3 text-sm ring-1 ring-[var(--border)]">
                <Check size={16} className="shrink-0 text-[var(--cold)]" />
                <span className="min-w-0 flex-1 truncate">{g.name}<span className="text-[var(--dim)]"> · {nameOf(g.contactId)}{g.dateGiven ? ` · ${g.dateGiven}` : ""}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--bg)] p-5 pb-8 sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button type="button" aria-label="关闭" onClick={onClose} className="rounded-full bg-[var(--surface2)] p-2"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls = "w-full rounded-2xl bg-[var(--surface)] px-4 py-3 ring-1 ring-[var(--border)] outline-none focus:ring-[var(--accent)]";
const labelCls = "mb-1.5 block text-sm font-medium";

interface ContactFormValue { name: string; relation: string; cadenceDays: number; birthday: string; giftIdeas: string; notes: string }
function ContactForm({ initial, contactId, isNew, onDone, onError }: {
  initial: ContactFormValue; contactId?: number; isNew?: boolean;
  onDone: (msg: string) => void; onError: (e: unknown) => void;
}) {
  const [v, setV] = useState(initial);
  const [lastDate, setLastDate] = useState("");
  const [lastTopic, setLastTopic] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const payload = { ...v, name: v.name.trim(), birthday: v.birthday || null };
      if (contactId) { await api.updateContact({ id: contactId, ...payload }); return "已保存"; }
      await api.addContact({ ...payload, lastDate: lastDate || null, lastTopic: lastTopic.trim(), lastChannel: "微信" });
      return `已添加${payload.name}`;
    },
    onSuccess: onDone, onError,
  });
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!v.name.trim()) { setError("请填写名字"); return; }
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="cf-name" className={labelCls}>名字 *</label>
        <input id="cf-name" {...FIELDS.addContact.name} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="比如：小林" className={inputCls} />
        {error && <p className="mt-1 text-sm text-[var(--accent)]">{error}</p>}
      </div>
      <div>
        <span className={labelCls}>关系</span>
        <div className="flex flex-wrap gap-2">
          {RELATIONS.map((r) => (
            <button key={r} type="button" aria-pressed={v.relation === r} onClick={() => setV({ ...v, relation: r })}
              className={`rounded-full px-3.5 py-2 text-sm ${v.relation === r ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] ring-1 ring-[var(--border)]"}`}>{r}</button>
          ))}
        </div>
      </div>
      <div>
        <span className={labelCls}>希望多久联系一次</span>
        <div className="flex flex-wrap gap-2">
          {CADENCES.map((c) => (
            <button key={c.days} type="button" aria-pressed={v.cadenceDays === c.days} onClick={() => setV({ ...v, cadenceDays: c.days })}
              className={`rounded-full px-3.5 py-2 text-sm ${v.cadenceDays === c.days ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] ring-1 ring-[var(--border)]"}`}>{c.label}</button>
          ))}
        </div>
      </div>
      {isNew && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cf-last" className={labelCls}>上次联系（可选）</label>
            <input id="cf-last" aria-label="上次联系日期" type="date" max={todayStr()} value={lastDate} onChange={(e) => setLastDate(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="cf-topic" className={labelCls}>上次聊了什么</label>
            <input id="cf-topic" {...FIELDS.addContact.lastTopic} value={lastTopic} onChange={(e) => setLastTopic(e.target.value)} placeholder="比如：聊了新工作" className={inputCls} />
          </div>
        </div>
      )}
      <div>
        <label htmlFor="cf-birthday" className={labelCls}>生日（可选，填年份可算年龄）</label>
        <input id="cf-birthday" aria-label="生日" type="date" value={v.birthday} onChange={(e) => setV({ ...v, birthday: e.target.value })} className={inputCls} />
      </div>
      <div>
        <label htmlFor="cf-gift" className={labelCls}>礼物想法</label>
        <input id="cf-gift" {...FIELDS.addContact.giftIdeas} value={v.giftIdeas} onChange={(e) => setV({ ...v, giftIdeas: e.target.value })} placeholder="比如：喜欢黑胶、想去看展" className={inputCls} />
      </div>
      <div>
        <label htmlFor="cf-notes" className={labelCls}>备注（喜好、近况、雷区…）</label>
        <textarea id="cf-notes" {...FIELDS.addContact.notes} rows={3} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} className={inputCls} />
      </div>
      <button type="submit" disabled={save.isPending} className="w-full rounded-full bg-[var(--accent)] py-3 font-medium text-[var(--on-accent)] disabled:opacity-50">
        {save.isPending ? "保存中…" : contactId ? "保存修改" : "添加联系人"}
      </button>
    </form>
  );
}

function LogForm({ contact, onDone, onError }: { contact: Contact; onDone: () => void; onError: (e: unknown) => void }) {
  const [date, setDate] = useState(todayStr());
  const [channel, setChannel] = useState("微信");
  const [topic, setTopic] = useState("");
  const save = useMutation({
    mutationFn: () => api.logContact({ contactId: contact.id, date, channel, topic: topic.trim() }),
    onSuccess: onDone, onError,
  });
  return (
    <form onSubmit={(ev) => { ev.preventDefault(); save.mutate(); }} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="log-date" className={labelCls}>日期</label>
          <input id="log-date" aria-label="联系日期" type="date" max={todayStr()} required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </div>
        <div>
          <span className={labelCls}>方式</span>
          <div className="flex flex-wrap gap-1.5">
            {CHANNELS.map((ch) => (
              <button key={ch} type="button" aria-pressed={channel === ch} onClick={() => setChannel(ch)}
                className={`rounded-full px-3 py-1.5 text-sm ${channel === ch ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] ring-1 ring-[var(--border)]"}`}>{ch}</button>
            ))}
          </div>
        </div>
      </div>
      <div>
        <label htmlFor="log-topic" className={labelCls}>聊了什么（下次打开就能接上）</label>
        <input id="log-topic" {...FIELDS.logContact.topic} value={topic} onChange={(e) => setTopic(e.target.value)}
          placeholder="比如：TA 下个月搬家，说好帮忙；聊了孩子升学" className={inputCls} />
      </div>
      <button type="submit" disabled={save.isPending || !date} className="w-full rounded-full bg-[var(--accent)] py-3 font-medium text-[var(--on-accent)] disabled:opacity-50">
        {save.isPending ? "记录中…" : "记下这次联系"}
      </button>
    </form>
  );
}

function Detail({ e, interactions, gifts, onLog, onEdit, onDelete, onSnooze, onChanged, onError, today }: {
  e: Enriched; interactions: Interaction[]; gifts: GiftRow[];
  onLog: () => void; onEdit: () => void; onDelete: () => void;
  onSnooze: (until: string | null) => void; onChanged: () => void;
  onError: (err: unknown) => void; today: string;
}) {
  const c = e.contact;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [giftName, setGiftName] = useState("");
  const [giftOccasion, setGiftOccasion] = useState("生日");
  const [giftError, setGiftError] = useState("");

  const delInteraction = useMutation({ mutationFn: (id: number) => api.deleteInteraction({ id }), onSuccess: onChanged, onError });
  const addGift = useMutation({
    mutationFn: () => api.addGift({ contactId: c.id, name: giftName.trim(), occasion: giftOccasion, status: "idea", dateGiven: null, note: "" }),
    onSuccess: () => { setGiftName(""); onChanged(); }, onError,
  });
  const toggleGift = useMutation({
    mutationFn: (g: GiftRow) => api.updateGift({ id: g.id, status: g.status === "idea" ? "given" : "idea", dateGiven: g.status === "idea" ? today : null }),
    onSuccess: onChanged, onError,
  });
  const delGift = useMutation({ mutationFn: (id: number) => api.deleteGift({ id }), onSuccess: onChanged, onError });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Avatar name={c.name} size={52} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-[var(--dim)]">{c.relation} · {cadenceLabel(c.cadenceDays)}联系一次</p>
          <p className="font-medium" style={{ color: e.color }}>
            {e.tempC !== null ? `${e.tempC.toFixed(1)}°C · ${e.label}` : "还没记过联系"}
            {e.daysSince !== null ? <span className="text-[var(--dim)]"> · 上次{agoLabel(e.daysSince)}</span> : null}
          </p>
          {e.birthday && <p className="text-sm text-[var(--dim)]">{e.birthday.dateLabel}{e.birthday.turning ? `，满${e.birthday.turning}岁` : ""} · {e.birthday.daysUntil === 0 ? "就是今天" : `还有${e.birthday.daysUntil}天`}</p>}
        </div>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface2)]" aria-hidden>
        <div className="h-full rounded-full" style={{ width: `${e.score ?? 0}%`, background: e.color }} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onLog} className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--on-accent)]"><MessageCircleHeart size={16} /> 记一次联系</button>
        <button type="button" onClick={onEdit} className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 py-2.5 text-sm ring-1 ring-[var(--border)]"><Pencil size={15} /> 编辑</button>
        {e.snoozed
          ? <button type="button" onClick={() => onSnooze(null)} className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 py-2.5 text-sm ring-1 ring-[var(--border)]"><BellRing size={15} /> 恢复提醒</button>
          : <button type="button" onClick={() => onSnooze(addDays(today, 30))} className="flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 py-2.5 text-sm ring-1 ring-[var(--border)]"><Clock3 size={15} /> 延后30天</button>}
      </div>

      {(c.giftIdeas || c.notes) && (
        <div className="space-y-2 rounded-3xl bg-[var(--surface)] p-4 ring-1 ring-[var(--border)]">
          {c.giftIdeas && <p className="text-sm"><span className="text-[var(--dim)]">礼物想法：</span>{c.giftIdeas}</p>}
          {c.notes && <p className="whitespace-pre-wrap text-sm"><span className="text-[var(--dim)]">备注：</span>{c.notes}</p>}
        </div>
      )}

      <section>
        <h3 className="font-display flex items-center gap-2 font-semibold"><CalendarClock size={17} className="text-[var(--accent)]" /> 联系记录</h3>
        {interactions.length === 0
          ? <p className="mt-2 text-sm text-[var(--dim)]">还没有记录。聊完点「记一次联系」，下次就知道上次聊到哪了。</p>
          : <ul className="mt-3 space-y-2">
              {interactions.map((i) => (
                <li key={i.id} className="flex items-start gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3 ring-1 ring-[var(--border)]">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{i.date} · {i.channel}<span className="ml-2 text-xs font-normal text-[var(--dim)]">{agoLabel(Math.max(0, daysBetween(i.date, today)))}</span></p>
                    {i.topic && <p className="mt-0.5 text-sm text-[var(--dim)]">{i.topic}</p>}
                  </div>
                  <button type="button" aria-label={`删除${i.date}的联系记录`} onClick={() => delInteraction.mutate(i.id)} className="p-1.5 text-[var(--dim)]"><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>}
      </section>

      <section>
        <h3 className="font-display flex items-center gap-2 font-semibold"><Gift size={17} className="text-[var(--accent)]" /> 礼物</h3>
        {gifts.length > 0 && (
          <ul className="mt-3 space-y-2">
            {gifts.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3 ring-1 ring-[var(--border)]">
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-medium ${g.status === "given" ? "text-[var(--dim)] line-through" : ""}`}>{g.name}</p>
                  <p className="text-xs text-[var(--dim)]">{g.occasion}{g.status === "given" ? ` · 已送${g.dateGiven ? `（${g.dateGiven}）` : ""}` : " · 想法"}</p>
                </div>
                <button type="button" onClick={() => toggleGift.mutate(g)} aria-label={g.status === "idea" ? `标记${g.name}已送出` : `把${g.name}改回想法`}
                  className="shrink-0 rounded-full bg-[var(--surface2)] px-3 py-1.5 text-xs font-medium">
                  {g.status === "idea" ? "标记已送" : "改回想法"}
                </button>
                <button type="button" aria-label={`删除礼物${g.name}`} onClick={() => delGift.mutate(g.id)} className="p-1.5 text-[var(--dim)]"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
        <form className="mt-3 flex gap-2" onSubmit={(ev) => {
          ev.preventDefault();
          if (!giftName.trim()) { setGiftError("先写下礼物名字"); return; }
          setGiftError(""); addGift.mutate();
        }}>
          <input aria-label="新礼物想法" {...FIELDS.addGift.name} value={giftName} onChange={(ev) => setGiftName(ev.target.value)} placeholder="新礼物想法…" className={`${inputCls} flex-1`} />
          <select aria-label="礼物场合" value={giftOccasion} onChange={(ev) => setGiftOccasion(ev.target.value)} className="rounded-2xl bg-[var(--surface)] px-2 ring-1 ring-[var(--border)]">
            {["生日", "节日", "探望", "感谢", "随手礼"].map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <button type="submit" disabled={addGift.isPending} className="shrink-0 rounded-full bg-[var(--accent)] px-4 font-medium text-[var(--on-accent)] disabled:opacity-50">添加</button>
        </form>
        {giftError && <p className="mt-1 text-sm text-[var(--accent)]">{giftError}</p>}
      </section>

      <section className="border-t border-[var(--border)] pt-4">
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <p className="flex-1 text-sm">确定删除{c.name}及全部记录？</p>
            <button type="button" onClick={onDelete} className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)]">确定删除</button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full px-4 py-2 text-sm ring-1 ring-[var(--border)]">取消</button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="flex items-center gap-1.5 text-sm text-[var(--dim)]"><Trash2 size={15} /> 删除这位联系人</button>
        )}
      </section>
    </div>
  );
}
