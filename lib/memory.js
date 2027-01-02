// 記憶：全部訊息保留；檢索按 聯想（內文＋關鍵字＋cues＋同類＋人物）＋重要性＋新近度；
// 「一定記得」（健康、底線、重要日子）唔使爭位；改變會留低歷史；估嘅同親口講嘅分開；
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
const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// ── 係咪同一件事？─────────────────────────────────────
// 'same' = 同一件事（可以合併）｜'changed' = 同一件事但意思反轉咗（留低變化）｜'' = 兩件事
const NEG = /唔係|唔好|唔再|唔會|唔想|唔|冇|無|未|沒有|不再|不|没|别|戒咗|戒掉|停咗|\bno longer\b|\bnot\b|\bnever\b|n't\b|안 |않/gi;
const NOT_NEG = /唔該|唔錯|不错|唔單止|冇錯|唔少|不少|差唔多|差不多|未來|未来|不過|不过/g;
const TIME = /星期[一二三四五六日天]|周[一二三四五六日]|禮拜[一二三四五六日]|今日|聽日|琴日|尋日|後日|上個?月|下個?月|上年|下年|今年|舊年|上星期|下星期|上個禮拜|下個禮拜|\d+/g;
const NAMED = /阿[\u3400-\u9fff]|[\u3400-\u9fff](?:生|太|sir)(?![\u3400-\u9fff]*日)|[A-Za-z][A-Za-z0-9]+/g;
const FILLER = /^(?:都|好|最|成日|而家|其實|真係|一直|仲|又|已經|平時|通常|有時|間中|特別|非常|很|最近|近排|開始|會|想|就|仍然|還是)*$/;
const SOFT = new Set('嘅咗啦呀係好有都喺同個啲嘢的了是在很也就又仲會要，。、；：！？,.!?~ ');
const tokens = (s, re) => new Set((s.match(re) || []).map((x) => x.toLowerCase()));
const subset = (a, b) => [...a].every((x) => b.has(x));
const clash = (a, b) => a.size && b.size && !subset(a, b) && !subset(b, a);
const extra = (a, b) => { const B = new Set(b); return [...a].filter((x) => !B.has(x) && !SOFT.has(x)); };

export function relate(a, b) {
  a = str(a).toLowerCase();
  b = str(b).toLowerCase();
  if (a === b) return 'same';
  const neg = (s) => (s.replace(NOT_NEG, '').match(NEG) || []).length % 2;
  const strip = (s) => s.replace(NOT_NEG, '').replace(NEG, '').replace(/每朝|每日|每晚|日日|晚晚|而家|以前|成日|一直|最近|近排|已經|再/g, '');
  const flipped = neg(a) !== neg(b);
  const x = flipped ? strip(a) : a;
  const y = flipped ? strip(b) : b;
  const sim = similarity(x, y);
  if (sim <= 0.72) return '';
  if ((x[0] === '我') !== (y[0] === '我')) return ''; // 我（角色）≠ 佢（用戶）
  if (clash(tokens(a, TIME), tokens(b, TIME)) || clash(tokens(a, NAMED), tokens(b, NAMED))) return '';
  // 「佢鍾意食魚」≠「佢媽媽鍾意食魚」：主角後面插咗個人
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  const head = s[0];
  if ((head === '佢' || head === '他' || head === '我') && l[0] === head) {
    const at = l.indexOf(s.slice(1, 4), 1);
    if (at > 1 && at <= 8 && !FILLER.test(l.slice(1, at))) return '';
  }
  // 兩邊都有對方冇嘅實質內容（食魚／食肉）：唔係同一件事
  if (extra(x, y).length && extra(y, x).length && sim < 0.9) return '';
  return flipped ? 'changed' : 'same';
}

// ── 一定記得：健康、敏感、底線、重要日子 ──
const CORE_RE = /敏感|過敏|过敏|allerg|長期病|哮喘|糖尿|心臟病|高血壓|食素|素食|唔食得|不能吃|生日|忌日|結婚紀念|過咗身|過身|去世|底線|最怕|恐懼症|創傷/i;
export const isCore = (m) => m.core ?? (!/^我/.test(m.text) && m.category !== 'my_life' && m.src !== 'guess' && CORE_RE.test(m.text));

const words = (s) => [...new Set(str(s).split(/[\s、，,；;／/|]+/).filter(Boolean))];
const addWords = (a, b, max = 200) => { let out = ''; for (const w of words(`${a || ''} ${b || ''}`)) { if (out.length + w.length + 1 > max) break; out += (out ? ' ' : '') + w; } return out; };
const pushHist = (m, old) => { m.hist = [...(old.hist || []), { text: old.text, at: old.ts }].slice(-4); };

function enrich(m, mem) {
  const kw = str(mem.keywords);
  if (kw) m.kw = addWords(m.kw, kw);
  if (str(mem.cues)) m.cues = addWords(m.cues, mem.cues);
  if (str(mem.feeling)) m.feel = str(mem.feeling).slice(0, 100);
  if (mem.source === 'said') m.src = 'said'; // 親口講過：估嘅升做事實
  else if (mem.source === 'guess' && !m.src) m.src = 'guess';
  if (mem.core === true && m.core == null && m.src !== 'guess') m.core = true;
  if (DATE_RE.test(mem.follow_up_date || '')) { m.due = mem.follow_up_date; m.followed = false; }
}

export function addMemory(state, mem, idFn) {
  const text = String(mem.text || '').trim();
  if (!text) return null;
  const now = Date.now();
  let old = null;
  if (mem.replaces) old = findShort(state, mem.replaces);
  if (!old || old.outdated) {
    old = null;
    for (const m of state.memories) {
      if (m.outdated) continue;
      const r = relate(m.text, text);
      if (r === 'same' && !(mem.source === 'guess' && m.src !== 'guess')) {
        // 同一件事：留資料多嗰句，重要性取高；再提起一次就記得更實。📌 嘅字眼唔郁
        if (!m.pinned && text.length >= m.text.length) m.text = text;
        m.importance = Math.max(m.importance, mem.importance || 3);
        const fresh = m.src !== 'said' && mem.source === 'said';
        if (fresh && !m.src) m.src = 'said';
        enrich(m, mem);
        m.uses = (m.uses || 0) + 1;
        m.updated = now;
        return m;
      }
      if (r === 'changed' && mem.source !== 'guess') { old = m; break; }
    }
  }
  const m = { id: idFn(), text, category: mem.category || 'fact', importance: mem.importance || 3, ts: now, updated: now };
  enrich(m, mem);
  if (old && !(mem.source === 'guess')) {
    // 佢變咗：舊嗰句留低做歷史，唔會消失
    pushHist(m, old);
    if (old.core) m.core ??= true;
    if (old.cues) m.cues = addWords(m.cues, old.cues);
    if (!old.pinned) { old.outdated = true; old.updated = now; }
  }
  state.memories.push(m);
  return m;
}

// 今次真係講起咗嘅記憶：提得多就記得實
export function markRecalled(state, ids = []) {
  for (const sid of [...new Set(ids)].slice(0, 6)) {
    const m = findShort(state, sid);
    if (m && !m.outdated) { m.uses = (m.uses || 0) + 1; m.updated = Date.now(); }
  }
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

// ── 聯想 ──────────────────────────────────────────────
// 字眼對唔中都諗得起：同一類嘅嘢會互相勾起（每條記憶仲有自己嘅 cues）
const CONCEPTS = [
  /飲|茶|咖啡|奶茶|可樂|汽水|啤酒|口渴|drink|coffee|\btea\b|喝|마시/i,
  /食|餐|煮|整飯|肚餓|好餓|外賣|宵夜|零食|沙嗲|火鍋|糖水|甜品|餸|吃|饿|饭|food|eat|hungry|lunch|dinner|먹/i,
  /病|痛|睇醫生|醫院|手術|敏感|過敏|發燒|感冒|身體|健康|藥|sick|ill|doctor|hospital|医|아프/i,
  /屋企人|媽|爸|阿爺|阿嫲|婆婆|公公|細佬|妹|家姐|大佬|哥哥|父母|家人|family|mom|dad|mum|parents|엄마/i,
  /返工|放工|收工|同事|老闆|上司|公司|開會|on-?call|\bot\b|project|客戶|人工|加班|上班|work|boss|office|일하/i,
  /考試|試|溫書|讀書|認證|證書|合格|肥佬|上堂|課程|exam|study|test|考|시험/i,
  /瞓|失眠|眼瞓|攰|好累|通宵|夢|sleep|tired|insomnia|睡|累|자다|피곤/i,
  /錢|人工|儲錢|蝕|買樓|供樓|租|貴|平咗|投資|money|rent|salary|钱|돈/i,
  /旅行|機票|酒店|去日本|去台灣|出國|放假|travel|trip|flight|holiday|旅游|여행/i,
  /貓|狗|寵物|\bcat\b|\bdog\b|\bpet\b|猫/i,
  /拍拖|女朋友|男朋友|前度|分手|暗戀|結婚|表白|date|crush|\bex\b|love|恋|애인/i,
  /做gym|健身|跑步|行山|游水|打波|踢波|運動|gym|run|swim|hike|运动|운동/i,
  /打機|遊戲|game|switch|\bps5\b|steam|游戏|게임/i,
  /音樂|歌|演唱會|樂隊|music|song|concert|band|노래/i,
  /嬲|激|鬧|嘈交|唔啱|傷心|喊|壓力|辛苦|唔開心|好煩|焦慮|stress|angry|\bsad\b|upset|气|烦|难过|화나|슬/i,
];
const conceptsOf = (t) => { const out = new Set(); CONCEPTS.forEach((re, i) => { if (re.test(t)) out.add(i); }); return out; };

// people：人物表（講「老闆」會諗起「陳生」）；focus：用戶最新嗰幾句，份量重啲
export function retrieve(state, recentText, budget = 48, { focus = '', people = state.people || [] } = {}) {
  const now = Date.now();
  const live = state.memories.filter((m) => !m.outdated);
  const pinned = live.filter((m) => m.pinned).slice(-12);
  const core = live
    .filter((m) => !m.pinned && isCore(m))
    .sort((a, b) => (b.importance || 3) - (a.importance || 3) || (b.uses || 0) - (a.uses || 0))
    .slice(0, Math.min(16, Math.floor(budget * 0.35), Math.max(0, budget - pinned.length)));
  const taken = new Set([...pinned, ...core]);
  const names = people.map((p) => ({ all: [p.name, ...(p.aliases || [])].filter(Boolean), rel: p.relation || '' }));
  const withPeople = (t) => t + names.filter((p) => p.all.some((n) => t.includes(n))).map((p) => ` ${p.all.join(' ')} ${p.rel}`).join('');
  const side = (t) => { const x = withPeople(String(t || '')).toLowerCase(); return { t: x, g: grams(x), c: conceptsOf(x) }; };
  const near = side(focus || recentText);
  const wide = side(recentText);
  const rel = (q, g, cues, con) => {
    let r = 0;
    for (const x of g) if (q.g.has(x)) r++;
    r = g.size ? r / Math.sqrt(g.size) : 0;
    r += Math.min(3, cues.filter((w) => q.t.includes(w)).length * 1.5);
    let k = 0;
    for (const x of con) if (q.c.has(x)) k++;
    return r + Math.min(2, k) * 0.45;
  };
  const scored = live
    .filter((m) => !taken.has(m))
    .map((m) => {
      const body = withPeople(`${m.text} ${m.kw || ''}`);
      const cues = words((m.cues || '').toLowerCase()).filter((w) => w.length > 1);
      const g = grams(body);
      const con = conceptsOf(`${body} ${m.cues || ''}`);
      const r = rel(near, g, cues, con) + rel(wide, g, cues, con) * 0.35;
      const age = (now - (m.updated || m.ts)) / DAY;
      const recency = Math.exp(-age / (21 * (1 + Math.min(4, m.uses || 0)))); // 提得多就淡得慢
      const boost = m.category === 'promise' || m.category === 'inside_joke' || (m.due && !m.followed) ? 1.5 : 0;
      return { m, r, score: r * 2 + (m.importance || 3) * 0.6 + recency * 1.2 + boost };
    });
  const room = Math.max(0, budget - taken.size);
  // 先留位俾「講起先諗到」嘅，唔會俾重要但無關嘅擠走
  const linked = scored.filter((x) => x.r > 0.3).sort((a, b) => b.r - a.r || b.score - a.score).slice(0, Math.ceil(room * 0.5));
  const got = new Set(linked);
  const rest = scored.filter((x) => !got.has(x)).sort((a, b) => b.score - a.score).slice(0, room - linked.length);
  return [...pinned, ...core, ...[...linked, ...rest].sort((a, b) => b.score - a.score).map((x) => x.m)];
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

// ── 上限：滿咗先執。次序：過時 → 低星 → 4 星以上；📌 同 🛡 永遠唔刪 ──
export const MEMORY_MAX = 2000;
export function pruneMemories(list, max = MEMORY_MAX) {
  if (list.length <= max) return list;
  const rank = (m) => (m.outdated ? 0 : (m.importance || 3) >= 4 || (m.due && !m.followed) ? 2 : 1);
  const drop = new Set(list
    .filter((m) => !m.pinned && !(isCore(m) && !m.outdated))
    .sort((a, b) => rank(a) - rank(b)
      || (rank(a) ? (a.importance || 3) - (b.importance || 3) || (a.uses || 0) - (b.uses || 0) : 0)
      || (a.updated || a.ts || 0) - (b.updated || b.ts || 0))
    .slice(0, list.length - max));
  return list.filter((m) => !drop.has(m));
}
