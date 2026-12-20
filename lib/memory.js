// 記憶：全部訊息保留；檢索按 相關性（內文＋關鍵字）＋重要性＋新近度；
// 置頂（📌）一定帶；過時嘅唔再用；有跟進日期嘅到期會提醒；舊對話可以翻查。
export function grams(text) {
  const s = String(text || '').toLowerCase().replace(/\s+/g, ' ');
  const out = new Set();
  // 英文字詞
  for (const w of s.match(/[a-z0-9']{3,}/g) || []) out.add(w);
  // 中日韓：二字 gram
  const cjk = s.replace(/[^\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g, '');
  for (let i = 0; i < cjk.length - 1; i++) out.add(cjk.slice(i, i + 2));
  return out;
}

export function similarity(a, b) {
  const A = grams(a);
  const B = grams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / Math.min(A.size, B.size);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function addMemory(state, mem, idFn) {
  const text = String(mem.text || '').trim();
  if (!text) return null;
  const kw = String(mem.keywords || '').trim().slice(0, 120);
  const due = DATE_RE.test(mem.follow_up_date || '') ? mem.follow_up_date : '';
  const dup = state.memories.find((m) => !m.outdated && similarity(m.text, text) > 0.72);
  if (dup) {
    // merge：較新版本取代，重要性取高
    dup.text = text.length >= dup.text.length ? text : dup.text;
    dup.importance = Math.max(dup.importance, mem.importance || 3);
    if (kw) dup.kw = [dup.kw, kw].filter(Boolean).join(' ').slice(0, 200);
    if (due) { dup.due = due; dup.followed = false; }
    dup.updated = Date.now();
    return dup;
  }
  const m = { id: idFn(), text, category: mem.category || 'fact', importance: mem.importance || 3, ts: Date.now(), updated: Date.now() };
  if (kw) m.kw = kw;
  if (due) m.due = due;
  state.memories.push(m);
  return m;
}

export const shortId = (m) => String(m.id).slice(0, 6);
const findShort = (state, sid) => state.memories.find((m) => sid && shortId(m) === String(sid).replace(/^#/, '').slice(0, 6));

// 模型話某啲記憶已經唔再啱（例如轉咗工），標做過時：保留俾用戶睇，但唔再用
export function markOutdated(state, ids = []) {
  for (const sid of ids) {
    const m = findShort(state, sid);
    if (m && !m.pinned) { m.outdated = true; m.updated = Date.now(); }
  }
}

export function markFollowed(state, ids = []) {
  for (const sid of ids) {
    const m = findShort(state, sid);
    if (m) { m.followed = true; m.updated = Date.now(); }
  }
}

// 今日（或者過咗唔夠 4 日）要跟進嘅嘢
export function dueFollowUps(state, today) {
  return state.memories.filter((m) => !m.outdated && m.due && !m.followed && m.due <= today && daysBetween(m.due, today) <= 4);
}

function daysBetween(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

export function retrieve(state, recentText, budget = 48) {
  const q = grams(recentText);
  const now = Date.now();
  const live = state.memories.filter((m) => !m.outdated);
  const pinned = live.filter((m) => m.pinned).slice(-12);
  const scored = live
    .filter((m) => !m.pinned)
    .map((m) => {
      const g = grams(m.text + ' ' + (m.kw || ''));
      let inter = 0;
      for (const x of g) if (q.has(x)) inter++;
      const rel = g.size ? inter / Math.sqrt(g.size) : 0;
      const ageDays = (now - (m.updated || m.ts)) / 86400000;
      const recency = Math.exp(-ageDays / 21);
      const boost = m.category === 'promise' || m.category === 'inside_joke' || (m.due && !m.followed) ? 1.5 : 0;
      return { m, score: rel * 2 + (m.importance || 3) * 0.6 + recency * 1.2 + boost };
    });
  scored.sort((a, b) => b.score - a.score);
  return [...pinned, ...scored.slice(0, Math.max(0, budget - pinned.length)).map((s) => s.m)];
}

// ── 翻查舊對話：超出最近視窗嘅訊息 ─────────────────────────
const RECALL_RE = /記唔記得|記得.{0,6}(嗎|嘛|唔|未)|上次|之前|嗰次|嗰日|还记得|記住|上回|那次|remember|last time|覚えて|この前|기억/i;

// messages：全部（舊到新）；window：最近幾多個唔使翻（已經喺對話入面）
// 用罕見度加權：一個好少出現嘅詞（例如「大澳」）比「今日」「返工」更有份量
export function searchArchive(messages, query, { window = 72, limit = 3 } = {}) {
  const old = messages.slice(0, Math.max(0, messages.length - window)).filter((m) => m.text || m.photoDesc || m.photo?.scene);
  if (!old.length || !query) return [];
  const cue = RECALL_RE.test(query);
  const q = grams(String(query).replace(new RegExp(RECALL_RE.source, 'gi'), ' '));
  if (!q.size) return [];
  const docs = old.map((m) => grams(m.text || m.photoDesc || m.photo?.scene || ''));
  const df = new Map();
  for (const g of docs) for (const x of g) if (q.has(x)) df.set(x, (df.get(x) || 0) + 1);
  const N = docs.length;
  const scored = [];
  docs.forEach((g, i) => {
    let score = 0;
    let hits = 0;
    for (const x of g) if (q.has(x)) { score += Math.log((N + 1) / df.get(x)); hits++; }
    if (!hits) return;
    // 有「記唔記得／上次」呢類字眼：一個罕見詞就夠；冇嘅話要更強嘅吻合
    if (score >= (cue ? 2.5 : 7) && (cue || hits >= 2)) scored.push({ i, score });
  });
  scored.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const s of scored) {
    if (picked.some((p) => Math.abs(p.i - s.i) <= 2)) continue;
    picked.push(s);
    if (picked.length >= limit) break;
  }
  return picked
    .sort((a, b) => a.i - b.i)
    .map((p) => old.slice(Math.max(0, p.i - 1), p.i + 2)); // 前後各一句做脈絡
}
