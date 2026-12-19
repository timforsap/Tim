// 記憶：全部訊息保留；檢索按 相關性＋重要性＋新近度；近重複 dedupe
function grams(text) {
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

export function addMemory(state, mem, idFn) {
  const text = String(mem.text || '').trim();
  if (!text) return null;
  const dup = state.memories.find((m) => similarity(m.text, text) > 0.72);
  if (dup) {
    // merge：較新版本取代，重要性取高
    dup.text = text.length >= dup.text.length ? text : dup.text;
    dup.importance = Math.max(dup.importance, mem.importance || 3);
    dup.updated = Date.now();
    return dup;
  }
  const m = { id: idFn(), text, category: mem.category || 'fact', importance: mem.importance || 3, ts: Date.now(), updated: Date.now() };
  state.memories.push(m);
  return m;
}

export function retrieve(state, recentText, budget = 48) {
  const q = grams(recentText);
  const now = Date.now();
  const scored = state.memories.map((m) => {
    const g = grams(m.text);
    let inter = 0;
    for (const x of g) if (q.has(x)) inter++;
    const rel = g.size ? inter / Math.sqrt(g.size) : 0;
    const ageDays = (now - (m.updated || m.ts)) / 86400000;
    const recency = Math.exp(-ageDays / 21);
    const pinned = m.category === 'promise' || m.category === 'inside_joke' ? 1.5 : 0;
    return { m, score: rel * 2 + (m.importance || 3) * 0.6 + recency * 1.2 + pinned };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, budget).map((s) => s.m);
}
