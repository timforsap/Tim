// 口頭禪防悶：講得太密嘅梗、句式、撒嬌方式同 emoji 抖一排，之後先返嚟。
// 由 Claude 每隔幾日睇返佢自己講過嘅嘢揀出嚟；app 數過真係有咁多次先算。角色性格同語言唔會當係口頭禪。
import { similarity } from './memory.js';

const DAY = 86400000;
const EVERY = 4 * DAY;
const RETRY = DAY / 4;
const NEED = 40; // 新講咗幾多句先再檢查
const REST = 10 * DAY;
const BACK = 5 * DAY;
const MAX = 5;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const norm = (t) => str(t).toLowerCase().replace(/[\s，。、！？!?,.~～…「」"'’“”]/g, '');
const mineOf = (msgs, ts) => msgs.filter((m) => m.role === 'char' && m.type !== 'card' && str(m.text) && (m.deliverAt || m.ts) <= ts);

export function staleDue(st, msgs, ts = Date.now()) {
  const x = st.stale || {};
  if (ts - Math.max(x.at || 0) < EVERY || ts - (x.tryAt || 0) < RETRY) return false;
  const mine = mineOf(msgs, ts);
  return mine.length >= 60 && mine.filter((m) => (m.deliverAt || m.ts) > (x.at || 0)).length >= NEED;
}

export function stalePrompt(c, st, msgs, ts = Date.now()) {
  const lines = mineOf(msgs, ts).slice(-140).map((m) => `- ${str(m.text).slice(0, 160)}`).join('\n');
  return `以下係「${c.name}」最近 send 俾同一個人嘅訊息。佢性格：${c.personality.core}
幽默：${c.personality.humor}

${lines}

搵出最多 ${MAX} 樣**講得太密、再講落去會悶**嘅嘢：同一個梗、同一句口頭禪、同一種句式或者比喻、同一招撒嬌、同一個 emoji。

唔好揀：
- 佢嘅性格、語言、口音、粗口、語氣詞（呢啲係佢個人，唔係重複）
- 人名、對用戶嘅稱呼、地方名、正在傾緊嘅正經事
- 出現少過三次嘅嘢

淨係回覆一個 JSON object（冇就俾空 list）：
{"items": [{"what": "用一句講係咩（20 字內）", "match": ["原文入面會搵到嘅短字眼，1–3 個，逐字照抄"], "instead": "一個夾佢性格嘅新方向（25 字內）"}]}`;
}

export function applyStale(c, st, out, msgs, user, ts = Date.now()) {
  if (!Array.isArray(out?.items)) { st.stale = { ...(st.stale || { items: [] }), tryAt: ts }; return null; }
  const mine = mineOf(msgs, ts).slice(-140).map((m) => norm(m.text));
  const names = [c.name, c.fullName, st.settings?.displayName, st.settings?.callUser, st.nickname, user?.name, st.pet?.name, st.pet?.her?.name, ...c.circle.map((p) => p.name)].map(norm).filter(Boolean);
  const old = (st.stale?.items || []).filter((x) => ts < x.until + BACK);
  const add = [];
  for (const it of out.items) {
    const match = (Array.isArray(it?.match) ? it.match : [it?.match]).map(str).filter((m) => norm(m).length >= (/\p{Extended_Pictographic}/u.test(m) ? 1 : 2) && !names.includes(norm(m))).slice(0, 3);
    const what = str(it?.what).slice(0, 40);
    if (!what || !match.length) continue;
    const n = mine.filter((t) => match.some((m) => t.includes(norm(m)))).length;
    if (n < 3 || add.some((x) => x.match.some((m) => match.includes(m)))) continue;
    add.push({ what, match, instead: str(it.instead).slice(0, 50), n, at: ts, until: ts + REST });
  }
  add.splice(MAX);
  st.stale = { at: ts, tryAt: 0, items: [...old.filter((x) => !add.some((y) => y.match.some((m) => x.match.includes(m)))), ...add].slice(-10) };
  return add;
}

export const restingItems = (st, ts = Date.now()) => (st.stale?.items || []).filter((x) => ts < x.until).slice(-MAX);
const hits = (x, t) => x.match.some((m) => norm(t).includes(norm(m)));

// 即刻數：最近廿四句入面同一個 emoji 用咗四句以上
function busyEmoji(mine) {
  const n = {};
  for (const m of mine.slice(-24)) for (const e of new Set(str(m.text).match(/\p{Extended_Pictographic}/gu) || [])) n[e] = (n[e] || 0) + 1;
  return Object.entries(n).filter(([, k]) => k >= 4).sort((a, b) => b[1] - a[1]).map(([e]) => e).slice(0, 3);
}

export function staleNotes(st, msgs, ts = Date.now()) {
  const rest = restingItems(st, ts);
  const back = (st.stale?.items || []).filter((x) => ts >= x.until && ts < x.until + BACK).slice(-2);
  const emo = busyEmoji(mineOf(msgs, ts));
  if (!rest.length && !back.length && !emo.length) return '';
  const last = [...msgs].reverse().find((m) => m.role === 'user');
  const asked = rest.filter((x) => last && hits(x, last.text || ''));
  const list = rest.filter((x) => !asked.includes(x));
  return [
    '# 呢排講得太密，抖一抖',
    ...list.map((x) => `- 唔好用住：${x.what}（${x.match.map((m) => `「${m}」`).join('、')}）${x.instead ? `。可以改為：${x.instead}` : ''}`),
    ...asked.map((x) => `- 「${x.what}」係佢今次自己提起：照接，接完唔好再延續。`),
    emo.length ? `- 呢個 emoji 用得太多，今次唔好用：${emo.join(' ')}。多數句子唔使 emoji；要用就跟內容揀個唔同嘅。` : '',
    ...back.map((x) => `- 「${x.what}」抖夠喇：啱位可以返嚟一次，最好有少少新變化。`),
    '唔好因此變得平淡或者冇晒性格：性格、語言、吐槽同撒嬌程度照舊，淨係換過新嘅講法。唔好同佢講你喺度避開啲咩。',
  ].filter(Boolean).join('\n');
}

// ── 共同笑話：同一個笑話唔好記幾次；俾佢睇嘅次序日日輪住轉 ──
const core = (t) => norm(str(t).split(/[：:（(]/)[0]);
const same = (a, b) => (core(a).length > 1 && core(b).length > 1 && (core(a) === core(b) || norm(a).includes(core(b)) || norm(b).includes(core(a)))) || similarity(a, b) > 0.6;
export function addJoke(list, joke) {
  const j = str(joke).slice(0, 120);
  if (!j) return list;
  return [...list.filter((x) => !same(x, j)), j].slice(-40);
}
export function jokesFor(st, ts = Date.now(), n = 6) {
  const rest = restingItems(st, ts);
  const uniq = (st.insideJokes || []).reduce((l, x) => addJoke(l, x), []).filter((j) => !rest.some((x) => hits(x, j)));
  if (uniq.length <= n) return uniq;
  const keep = uniq.slice(-2); // 最新兩個一定喺度
  const pool = uniq.slice(0, -2);
  const off = Math.floor(ts / DAY) % pool.length;
  return [...Array.from({ length: n - 2 }, (_, i) => pool[(off + i) % pool.length]), ...keep];
}
