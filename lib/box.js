// 我哋嘅盒仔（純函數）：傾偈入面真係出現過、對你哋有意思嘅實物。有來歷、有嗰句原話、之後會變。
// 同「約會紀念品」共用 st.objects，唔整兩套。每件都要喺對話搵得返，搵唔到就唔收。
import { similarity } from './memory.js';
import { heartBusy } from './heart.js';
import { hash01 } from './human.js';
import { hkNow } from './time.js';

const DAY = 86400000;
const ADD_GAP = 2 * DAY;
const RECALL_GAP = 6 * DAY;
const OLD = 7 * DAY; // 收咗一個禮拜先有「返睇」嘅感覺
const REST = 21 * DAY; // 同一件唔好成日提
const NEED = 40; // 傾過咁多句先值得執一次舊物
const RETRY = DAY;
export const BOX_MAX = 100;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const norm = (t) => str(t).toLowerCase().replace(/\s+/g, ' ');
const label = (ts) => { const d = hkNow(ts).date; return `${+d.slice(5, 7)}月${+d.slice(8)}日`; };
const textOf = (m) => `${m.text || ''} ${m.photo?.scene || ''} ${m.photoDesc || ''}`;
const same = (a, b) => norm(a) === norm(b) || similarity(a, b) > 0.75;

export function ensureBox(c, st, ts = Date.now()) {
  st.objects ||= [];
  st.box ||= { addAt: 0, recallAt: ts - hash01(`${c.id}|box`) * RECALL_GAP, fillAt: 0, tryAt: 0, gone: [] };
  st.objects.forEach((o, i) => { o.id ||= `o${(o.at || 0).toString(36)}${i}`; });
  return st.box;
}

const blocked = (st, ts) => !!(st.conflict || heartBusy(st, ts) || st.vent?.open || st.lowPoint || st.mood?.grievance);
const lastTouch = (o) => o.touchedAt || o.at || 0;

// 今次可以提返邊件：放得耐、最耐冇提嗰件
export function recallDue(c, st, mode = 'reply', ts = Date.now()) {
  if (mode !== 'reply' || blocked(st, ts)) return null;
  const b = ensureBox(c, st, ts);
  if (ts - b.recallAt < RECALL_GAP) return null;
  return st.objects.filter((o) => ts - o.at >= OLD && ts - lastTouch(o) >= REST).sort((x, y) => lastTouch(x) - lastTouch(y))[0] || null;
}

const line = (o) => `- ${o.name}（${o.from || label(o.at)}）${o.story ? `：${o.story}` : ''}${o.log?.length ? `｜而家：${o.log.at(-1).text}` : ''}`;

export function boxNotes(c, st, { mode = 'reply', msgs = [], ts = Date.now() } = {}) {
  const b = ensureBox(c, st, ts);
  const have = st.objects.filter((o) => o.at <= ts);
  const said = norm(msgs.filter((m) => m.role === 'user').slice(-3).map((m) => m.text || '').join(' '));
  const asked = have.filter((o) => said && [o.match, o.name].some((k) => norm(k).length >= 2 && said.includes(norm(k)))).slice(-3);
  const r = asked.length ? null : recallDue(c, st, mode, ts);
  const show = [...new Set([...asked, ...(r ? [r] : []), ...have.slice(-8)])];
  const out = [];
  if (show.length) out.push(`# 你哋嘅盒仔（有意思嘅實物，你記得每件嘅來歷）
${show.map(line).join('\n')}
- send 喺屋企、袋或者枱面嘅相時，間中（大約四份一）可以自然咁出現喺相入面（photo_scene 寫明），唔使特登講。
- 件嘢而家喺邊、變成點，要同上面夾。提起咗又有新情況（搬咗位、舊咗、用咗），就填 keepsake_now。`);
  if (r) out.push(`# 今次可以提返舊物
如果夾到話題，就自然咁講返「${r.name}」半句：而家擺喺邊、你點樣又見到佢，或者件嘢有咩細變化。唔好由頭講晒個來歷，唔好問佢記唔記得。佢趕時間、唔開心或者講緊正經嘢就算。有提就填 keepsake_now。`);
  if (!blocked(st, ts) && ts - b.addAt >= ADD_GAP) out.push(`# 新嘅信物
今次對話入面如果**真係已經有**一件實物對你哋有意思（你為佢整嘅、佢俾你嘅、留低做紀念嘅），就填 keepsake。大部分時候冇，就留空：唔好為咗填而作一件出嚟，唔好同佢講「收入盒仔」。食完就冇嘅嘢、純粹提過嘅嘢、相片、檔案都唔計。`);
  return out.join('\n\n');
}

export const BOX_FORMAT = `"keepsake": {"name": "件實物，短，用你平時講嘢嘅語言；冇就空", "match": "對話入面逐字出現過、講呢件嘢嘅短字眼", "icon": "一個 emoji", "story": "點嚟、點解有意思，一句，你第一身"},
  "keepsake_now": {"name": "盒仔入面今次提起咗邊件；冇就空", "now": "佢而家點，一句"},`;

// 對話入面邊句真係講過；最近嗰句優先
function anchor(msgs, match) {
  const k = norm(match);
  if (k.length < 2) return null;
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].type !== 'card' && norm(textOf(msgs[i])).includes(k)) return i;
  return null;
}

function put(c, st, it, msgs, i, ts) {
  const name = str(it.name).slice(0, 40);
  const b = ensureBox(c, st, ts);
  if (!name || st.objects.some((o) => same(o.name, name) || (o.match && norm(o.match) === norm(it.match))) || b.gone.some((g) => same(g, name))) return null;
  const m = msgs[i];
  const k = norm(it.match);
  const at = m.deliverAt || m.ts;
  const isPic = (x) => x.role === 'char' && x.type === 'photo' && !x.photo?.throwback && norm(textOf(x)).includes(k);
  const pic = isPic(m) ? m : msgs.slice(Math.max(0, i - 15), i + 16).find((x) => isPic(x) && Math.abs((x.deliverAt || x.ts) - at) < DAY);
  const icon = [...str(it.icon)].length <= 3 && /\p{Extended_Pictographic}/u.test(str(it.icon)) ? str(it.icon) : '🎁';
  const o = { id: `o${at.toString(36)}${st.objects.length}`, name, match: str(it.match).slice(0, 30), icon, story: str(it.story).slice(0, 120), at, from: label(at) };
  if (str(m.text)) Object.assign(o, { quote: str(m.text).slice(0, 120), by: m.role });
  if (pic) o.pid = pic.id;
  st.objects.push(o);
  st.objects.sort((x, y) => x.at - y.at);
  while (st.objects.length > BOX_MAX) { // 滿咗：由從來冇提返、最舊嗰件開始收
    const j = st.objects.findIndex((x) => x !== o && !x.log?.length);
    st.objects.splice(j < 0 ? 0 : j, 1);
  }
  return o;
}

export function applyBox(c, st, out, msgs, { mode = 'reply', ts = Date.now() } = {}) {
  const b = ensureBox(c, st, ts);
  const res = { added: null, touched: null };
  const now = out?.keepsake_now;
  if (str(now?.name)) {
    const o = st.objects.find((x) => norm(x.name) === norm(now.name)) || st.objects.find((x) => same(x.name, now.name));
    if (o) {
      o.touchedAt = ts;
      b.recallAt = ts;
      const t = str(now.now).slice(0, 100);
      if (t && !(o.log || []).some((x) => similarity(x.text, t) > 0.7)) o.log = [...(o.log || []), { text: t, at: ts }].slice(-8);
      res.touched = o;
    }
  }
  const it = out?.keepsake;
  if (str(it?.name) && !blocked(st, ts) && ts - b.addAt >= ADD_GAP) {
    const near = msgs.slice(-30);
    const i = anchor(near, it.match);
    if (i != null && (res.added = put(c, st, it, near, i, ts))) b.addAt = ts;
  }
  return res;
}

export function dropObject(c, st, id) {
  const o = st.objects.find((x) => x.id === id);
  if (!o) return false;
  const b = ensureBox(c, st);
  b.gone = [...b.gone, o.name].slice(-40);
  st.objects = st.objects.filter((x) => x !== o);
  return true;
}

// ── 執返舊物：每人一次，由以前嘅對話搵返已經出現過嘅信物 ──
const real = (msgs, ts) => msgs.filter((m) => m.type !== 'card' && str(textOf(m)) && (m.deliverAt || m.ts) <= ts);
export function fillDue(c, st, msgs, ts = Date.now()) {
  const b = ensureBox(c, st, ts);
  return !b.fillAt && ts - b.tryAt >= RETRY && real(msgs, ts).length >= NEED;
}
export const fillMsgs = (msgs, ts = Date.now()) => real(msgs, ts).slice(-450);

export function fillPrompt(c, st, list) {
  return `以下係「${c.name}」同用戶嘅對話，每行有編號。

${list.map((m, i) => `#${i} ${label(m.deliverAt || m.ts)} ${m.role === 'user' ? '用戶' : c.name}：${textOf(m).trim().replace(/\s+/g, ' ').slice(0, 140)}`).join('\n')}

搵出最多 6 件對佢哋兩個有意思嘅**實物**：佢為用戶整或者留低嘅、用戶送嘅、一人一件嘅、有故仔嘅。
- 一定要對話入面真係存在。講笑作出嚟嘅、比喻、食完就冇嘅、純粹路過提過嘅、相片、檔案都唔計。寧願少，冇就空 list。
${st.objects.length ? `- 呢啲已經有，唔好再揀：${st.objects.map((o) => o.name).join('、')}\n` : ''}
淨係回覆一個 JSON object：
{"items": [{"line": 最能夠講到件嘢來歷嗰行嘅編號, "match": "嗰行入面逐字照抄、講呢件嘢嘅短字眼", "name": "件嘢，短，用${c.name}平時講嘢嘅語言", "icon": "一個 emoji", "story": "點嚟、點解有意思，一句，用${c.name}第一身同語言；淨係寫對話有嘅事"}]}`;
}

export function applyFill(c, st, out, list, ts = Date.now()) {
  const b = ensureBox(c, st, ts);
  b.tryAt = ts;
  if (!Array.isArray(out?.items)) return null;
  b.fillAt = ts;
  const add = [];
  for (const it of out.items.slice(0, 6)) {
    const n = Number(it?.line);
    const k = norm(it?.match);
    const i = k.length < 2 ? null : Number.isInteger(n) && list[n] && norm(textOf(list[n])).includes(k) ? n : anchor(list, it.match);
    const o = i == null ? null : put(c, st, it, list, i, ts);
    if (o) add.push(o);
  }
  return add;
}
