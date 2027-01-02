// 長期記憶三件事（純函數，兩個版本共用）：
// 1. 每日日誌：每個香港日一篇短日誌（佢第一身寫「今日同你傾咗咩」），問起「琴日／上個禮拜／3月5號」就翻得返。
// 2. 人物表：你生活入面嘅人（老闆、同事、屋企人…）同進行中嘅事（project、搬屋、考試…）。
// 3. 每週整理：將重複、零碎嘅記憶合併，標走過時嘅，好似人瞓覺時整理記憶咁。
import { hkNow } from './time.js';
import { grams, similarity, relate, isCore, shortId } from './memory.js';

const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const hkDate = (ts) => hkNow(ts).date;
const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);

export const PEOPLE_MAX = 40;
export const EVENTS_MAX = 30;
export const JOURNAL_LOOKBACK = 21; // 最多補寫幾多日前嘅日誌

// ── 1. 每日日誌 ─────────────────────────────────────────

// 有用戶訊息、又未寫日誌、唔係今日嘅日子（舊到新）
export function journalDaysMissing(msgs, journals = {}, today = hkDate(Date.now()), max = 2, now = Date.now()) {
  const days = new Set();
  for (const m of msgs) {
    if (m.role !== 'user' || (m.deliverAt || m.ts) > now) continue;
    const d = hkDate(m.ts);
    if (d < today && diffDays(d, today) <= JOURNAL_LOOKBACK && !journals[d]) days.add(d);
  }
  return [...days].sort().slice(-max);
}

export const messagesOn = (msgs, date, now = Date.now()) => msgs.filter((m) => (m.deliverAt || m.ts) <= now && hkDate(m.ts) === date);

export function normalizeJournal(out, date) {
  const text = str(out?.text).slice(0, 600);
  if (!text) return null;
  const people = (Array.isArray(out.people) ? out.people : []).map((p) => str(p?.name || p)).filter(Boolean).slice(0, 8);
  return { date, text, mood: str(out.mood).slice(0, 20), people, at: Date.now() };
}

const CN_NUM = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const num = (s) => (/^\d+$/.test(s) ? +s : s === '十' ? 10 : s.length === 2 && s[0] === '十' ? 10 + CN_NUM[s[1]] : s.length === 2 && s[1] === '十' ? CN_NUM[s[0]] * 10 : CN_NUM[s] || NaN);

// 訊息入面提到嘅日子 → 日期清單
export function datesMentioned(text, today) {
  const t = String(text || '');
  const out = new Set();
  if (/琴日|尋日|昨日|昨天|yesterday/i.test(t)) out.add(addDays(today, -1));
  if (/(?<!大)前日|前天/.test(t)) out.add(addDays(today, -2));
  if (/大前日|大前天/.test(t)) out.add(addDays(today, -3));
  for (const m of t.matchAll(/([0-9一二兩三四五六七八九十]{1,3})\s*(?:日|天)前/g)) {
    const n = num(m[1]);
    if (n > 0 && n <= 60) out.add(addDays(today, -n));
  }
  const week = /上(?:個)?(?:禮拜|星期|週|周)|last week/i.test(t);
  if (week) for (let i = 7; i <= 13; i++) out.add(addDays(today, -i));
  if (/呢(?:個)?(?:禮拜|星期)|this week/i.test(t)) for (let i = 1; i <= 6; i++) out.add(addDays(today, -i));
  for (const m of t.matchAll(/([0-9一二兩三四五六七八九十]{1,3})\s*月\s*([0-9一二兩三四五六七八九十]{1,3})\s*(?:日|號|号)/g)) {
    const mo = num(m[1]);
    const d = num(m[2]);
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) continue;
    let y = +today.slice(0, 4);
    let date = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (date > today) date = `${y - 1}${date.slice(4)}`;
    out.add(date);
  }
  return { dates: [...out], month: /上(?:個)?月|last month/i.test(t) ? addDays(today.slice(0, 7) + '-01', -1).slice(0, 7) : '' };
}

// 帶入 prompt 嘅日誌：最近 3 日 + 提到嘅日子 + 內容最相關嘅 3 篇
export function relevantJournals(journals = {}, query = '', today = hkDate(Date.now()), { recent = 3, top = 3 } = {}) {
  const all = Object.values(journals).filter((j) => j?.date && j.date < today).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!all.length) return [];
  const pick = new Map();
  for (const j of all.slice(-recent)) pick.set(j.date, j);
  const { dates, month } = datesMentioned(query, today);
  for (const d of dates) if (journals[d]) pick.set(d, journals[d]);
  if (month) for (const j of all.filter((j) => j.date.startsWith(month)).slice(-4)) pick.set(j.date, j);
  const q = grams(query);
  if (q.size) {
    const docs = all.map((j) => grams(j.text + ' ' + (j.people || []).join(' ')));
    const df = new Map();
    for (const g of docs) for (const x of g) if (q.has(x)) df.set(x, (df.get(x) || 0) + 1);
    const N = docs.length;
    const scored = [];
    docs.forEach((g, i) => {
      let s = 0;
      let hits = 0;
      for (const x of g) if (q.has(x)) { s += Math.log((N + 1) / df.get(x)); hits++; }
      if (hits >= 2 && s >= 3) scored.push({ j: all[i], s });
    });
    scored.sort((a, b) => b.s - a.s);
    for (const { j } of scored.slice(0, top)) pick.set(j.date, j);
  }
  return [...pick.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-10);
}

const WD = '日一二三四五六';
export function journalNotes(list, today) {
  if (!list.length) return '';
  const label = (d) => {
    const n = diffDays(d, today);
    const rel = n === 1 ? '琴日' : n === 2 ? '前日' : `${n} 日前`;
    return `${+d.slice(5, 7)}月${+d.slice(8)}日（星期${WD[new Date(d + 'T00:00:00Z').getUTCDay()]}，${rel}）`;
  };
  return `# 你嘅日誌（你自己每晚寫低同佢傾過咩）\n${list.map((j) => `- ${label(j.date)}：${j.text}`).join('\n')}\n用戶問起某日發生咩、或者講「琴日／上個禮拜」，以日誌為準；日誌冇寫到嘅細節唔好作，可以老實講唔記得。`;
}

export const JOURNAL_FORMAT = `{"text": "80–200 字，第一身（我 = 你，佢 = 用戶）：今日傾咗咩、佢發生咩事、佢心情、我哋之間有咩特別；具體人名地方要寫低",
 "mood": "佢今日整體心情（兩三個字）",
 "people": [{"name": "佢提過嘅人（老闆、同事、屋企人、朋友…；唔包括你自己圈子嘅人）", "relation": "同佢關係", "note": "今日關於呢個人嘅新資訊"}],
 "events": [{"title": "佢生活入面進行中嘅事（project、考試、搬屋、睇醫生…）", "when": "YYYY-MM-DD 或空", "status": "upcoming|ongoing|done", "note": "最新情況"}]}`;

// ── 2. 人物表 ─────────────────────────────────────────

export function ensurePeople(st) {
  st.people ||= [];
  st.events ||= [];
  st.lastConsolidated ??= 0;
  return st;
}

const nameKey = (s) => str(s).toLowerCase().replace(/^(我|佢|阿)(?=.)/, '').replace(/\s+/g, '');
function findPerson(st, name) {
  const k = nameKey(name);
  if (!k) return null;
  return st.people.find((p) => [p.name, ...(p.aliases || [])].some((n) => nameKey(n) === k)) || null;
}

export function applyPeopleUpdates(st, updates, date) {
  ensurePeople(st);
  let changed = 0;
  for (const u of Array.isArray(updates) ? updates : []) {
    const name = str(u?.name).slice(0, 30);
    if (!name) continue;
    const note = str(u.note).slice(0, 160);
    const relation = str(u.relation).slice(0, 30);
    let p = findPerson(st, name) || (relation && st.people.find((x) => x.relation && nameKey(x.relation) === nameKey(relation) && nameKey(x.name) === nameKey(x.relation)));
    if (!p) {
      p = { name, relation, notes: [], first: date, lastMentioned: date };
      st.people.push(p);
    } else if (p.name !== name && nameKey(p.name) === nameKey(p.relation) && name.length) {
      // 之前只知道係「老闆」，而家知道名
      p.aliases = [...new Set([...(p.aliases || []), p.name])].slice(0, 4);
      p.name = name;
    }
    if (relation && !p.relation) p.relation = relation;
    if (note && !p.notes.some((n) => relate(n.text, note) === 'same')) p.notes.push({ date, text: note });
    p.notes = p.notes.slice(-6);
    p.lastMentioned = date > (p.lastMentioned || '') ? date : p.lastMentioned;
    changed++;
  }
  if (st.people.length > PEOPLE_MAX) {
    st.people.sort((a, b) => (a.lastMentioned < b.lastMentioned ? 1 : -1));
    st.people = st.people.slice(0, PEOPLE_MAX);
  }
  return changed;
}

export function applyEventUpdates(st, updates, date) {
  ensurePeople(st);
  let changed = 0;
  for (const u of Array.isArray(updates) ? updates : []) {
    const title = str(u?.title).slice(0, 40);
    if (!title) continue;
    const status = ['upcoming', 'ongoing', 'done'].includes(u.status) ? u.status : '';
    const when = DATE_RE.test(str(u.when)) ? str(u.when) : '';
    const note = str(u.note).slice(0, 160);
    let e = st.events.find((x) => similarity(x.title, title) > 0.5);
    if (!e) {
      e = { title, status: status || 'ongoing', when, note, first: date, updated: date };
      st.events.push(e);
    } else {
      if (status) e.status = status;
      if (when) e.when = when;
      if (note) e.note = note;
      e.updated = date;
    }
    changed++;
  }
  // 過咗期又冇更新嘅 upcoming → 當 ongoing（等佢講結果）
  for (const e of st.events) if (e.status === 'upcoming' && e.when && e.when < date) e.status = 'ongoing';
  if (st.events.length > EVENTS_MAX) {
    const rank = (e) => (e.status === 'done' ? 0 : 1);
    st.events.sort((a, b) => rank(b) - rank(a) || (a.updated < b.updated ? 1 : -1));
    st.events = st.events.slice(0, EVENTS_MAX);
  }
  return changed;
}

export function peopleNotes(st, query = '', today = hkDate(Date.now())) {
  ensurePeople(st);
  const q = String(query || '');
  const mentioned = (p) => [p.name, p.relation, ...(p.aliases || [])].some((n) => n && n.length >= 2 && q.includes(n));
  const people = [...st.people].sort((a, b) => mentioned(b) - mentioned(a) || (a.lastMentioned < b.lastMentioned ? 1 : -1)).slice(0, 15);
  const active = st.events.filter((e) => e.status !== 'done').sort((a, b) => (a.when || '9999') < (b.when || '9999') ? -1 : 1).slice(0, 8);
  const done = st.events.filter((e) => e.status === 'done' && diffDays(e.updated, today) <= 7).slice(-3);
  if (!people.length && !active.length && !done.length) return '';
  const lines = ['# 佢生活入面嘅人同事（你記得嘅；用佢哋嘅名，唔好問返佢講過嘅嘢）'];
  for (const p of people) lines.push(`- ${p.name}${p.relation && p.relation !== p.name ? `（${p.relation}）` : ''}：${p.notes.slice(-3).map((n) => n.text).join('；') || '—'}（最後提起 ${p.lastMentioned}）`);
  if (active.length) lines.push('進行中：', ...active.map((e) => `- ${e.title}${e.when ? `（${e.when}）` : ''}：${e.note || e.status}${e.when && e.when < today && e.status !== 'done' ? '（日子過咗，未知結果：搵機會自然咁問）' : ''}`));
  if (done.length) lines.push('最近完咗：', ...done.map((e) => `- ${e.title}：${e.note}`));
  return lines.join('\n');
}

export const PEOPLE_FORMAT = `"people_updates": [{"name": "用戶提到佢生活入面嘅人（例如老闆、同事、屋企人；唔係你圈子嘅人）", "relation": "同佢關係", "note": "新資訊"}]（冇就 []）,
  "event_updates": [{"title": "用戶生活入面進行中嘅事", "when": "YYYY-MM-DD 或空", "status": "upcoming|ongoing|done", "note": "最新情況"}]（冇就 []）,`;

// ── 3. 每週整理 ─────────────────────────────────────────

export const CONSOLIDATE_EVERY = 7 * DAY;
export function consolidationDue(st, now = Date.now(), min = 20) {
  ensurePeople(st);
  if (now - (st.lastConsolidated || 0) < CONSOLIDATE_EVERY) return false;
  return st.memories.filter((m) => !m.outdated && !m.pinned).length >= min;
}

// ◇ = 未有聯想詞（舊記憶）：每次整理補最多 60 條，重要嘅先
export function consolidationInput(st, limit = 260) {
  const live = st.memories.filter((m) => !m.outdated && !m.pinned).slice(-limit);
  const bare = new Set(live.filter((m) => !m.cues).sort((a, b) => (b.importance || 3) - (a.importance || 3)).slice(0, 60));
  return live.map((m) => `${bare.has(m) ? '◇' : ''}#${shortId(m)} [${m.category}｜${m.importance}｜${hkDate(m.ts)}] ${m.src === 'guess' ? '（你估）' : ''}${m.text}`).join('\n');
}

export const CONSOLIDATE_FORMAT = `{"merge": [{"ids": ["#編號", "#編號"], "text": "合併後一句（保留所有具體細節：名、日子、數字）", "category": "user_fact|preference|event|promise|us|inside_joke|my_life", "importance": 1–5, "keywords": "關鍵字"}],
 "outdated_ids": ["已經唔再啱、或者已經完成咗嘅承諾 #編號"],
 "recall": [{"id": "◇ 嗰啲 #編號", "cues": "講到咩應該諗起佢，3–8 個唔同於內文嘅詞", "core": false}],
 "people": [{"name": "", "relation": "", "note": ""}],
 "events": [{"title": "", "when": "", "status": "upcoming|ongoing|done", "note": ""}]}`;

// 套用整理結果：合併（舊嘅刪走，新嘅保留最早時間同最高重要性）、標過時；📌 唔郁
export function applyConsolidation(st, out, idFn, date = hkDate(Date.now())) {
  ensurePeople(st);
  const byShort = new Map(st.memories.map((m) => [shortId(m), m]));
  const get = (sid) => byShort.get(String(sid || '').replace(/^[◇#\s]+/, '').slice(0, 6));
  const used = new Set();
  let merged = 0;
  let removed = 0;
  for (const g of Array.isArray(out?.merge) ? out.merge : []) {
    const text = str(g?.text).slice(0, 500);
    const olds = [...new Set((Array.isArray(g?.ids) ? g.ids : []).map(get).filter((m) => m && !m.pinned && !m.outdated && !used.has(m.id)))];
    if (!text || olds.length < 2) continue;
    olds.forEach((m) => used.add(m.id));
    const due = olds.find((m) => m.due && !m.followed);
    const kw = [str(g.keywords), ...olds.map((m) => m.kw || '')].filter(Boolean).join(' ').slice(0, 200);
    const nm = {
      id: idFn(),
      text,
      category: str(g.category) || olds[0].category,
      importance: Math.max(Math.min(5, Math.max(1, +g.importance || 0)), ...olds.map((m) => m.importance || 3)),
      ts: Math.min(...olds.map((m) => m.ts)),
      updated: Date.now(),
      merged: olds.length,
    };
    if (kw) nm.kw = kw;
    if (due) nm.due = due.due;
    const join = (k, max) => [...new Set(olds.map((m) => m[k]).filter(Boolean).join(k === 'cues' ? ' ' : '；').split(k === 'cues' ? ' ' : '；'))].join(k === 'cues' ? ' ' : '；').slice(0, max);
    const cues = join('cues', 200);
    const feel = join('feel', 160);
    if (cues) nm.cues = cues;
    if (feel) nm.feel = feel;
    if (olds.some(isCore)) nm.core = true;
    if (olds.some((m) => m.src === 'guess')) nm.src = 'guess';
    else if (olds.some((m) => m.src === 'said')) nm.src = 'said';
    const hist = olds.flatMap((m) => m.hist || []).sort((a, b) => a.at - b.at).slice(-4);
    if (hist.length) nm.hist = hist;
    const uses = olds.reduce((n, m) => n + (m.uses || 0), 0);
    if (uses) nm.uses = uses;
    const idx = st.memories.indexOf(olds[0]);
    st.memories = st.memories.filter((m) => !olds.includes(m));
    st.memories.splice(Math.min(idx, st.memories.length), 0, nm);
    merged++;
    removed += olds.length;
  }
  for (const x of Array.isArray(out?.recall) ? out.recall : []) {
    const m = get(x?.id);
    if (!m || used.has(m.id)) continue;
    if (str(x.cues) && !m.cues) m.cues = str(x.cues).slice(0, 200);
    if (x.core === true && m.core == null && m.src !== 'guess') m.core = true;
  }
  let outdated = 0;
  for (const sid of Array.isArray(out?.outdated_ids) ? out.outdated_ids : []) {
    const m = get(sid);
    if (m && !m.pinned && !m.outdated && !used.has(m.id) && st.memories.includes(m)) { m.outdated = true; m.updated = Date.now(); outdated++; }
  }
  applyPeopleUpdates(st, out?.people, date);
  applyEventUpdates(st, out?.events, date);
  st.lastConsolidated = Date.now();
  st.consolidations = [...(st.consolidations || []), { date, merged, removed, outdated }].slice(-8);
  return { merged, removed, outdated };
}
