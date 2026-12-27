// 每月新一季：大約每四個禮拜，由 Claude 按你哋真係傾過嘅嘢寫六場戲（一條三段嘅線＋三件單獨小事）。
// 呢度淨係管時間、檢查同派戲；每場點講，到時先即席演。
import { hkNow } from './time.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
export const SEASON_LEN = 28 * DAY;
const SEASON_MAX = 42 * DAY; // 條線未行完最多等到呢個時候
const GAP = 4 * DAY;
const RETRY = 6 * HOUR; // 寫唔到：隔一陣先再試
const ORDER = [['arc', 0], ['extras', 0], ['arc', 1], ['extras', 1], ['arc', 2], ['extras', 2]];
// 唔好六個人同一日出
const stagger = { ning: 1, hana: 2, kaka: 0, dahye: 1, coco: 0, yau: 3 };
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const ASK = 'play.ask 填問題同 2–3 個短選項，要真係會帶去唔同結果，冇正確答案；泡泡唔好列出選項。';

const arcDone = (s) => !s.scenes.some((x) => x.arc && !x.at);

// 夠熟（傾過幾日、有返咁上下料）、最近仲有傾，先寫新一季
export function seasonDue(c, st, msgs, ts = Date.now()) {
  if (st.seasonTry && ts - st.seasonTry < RETRY) return false;
  if (st.conflict || st.lowPoint || st.mood?.grievance) return false;
  const mine = msgs.filter((m) => m.role === 'user');
  if (mine.length < 30 || ts - mine[0].ts < 4 * DAY || ts - mine[mine.length - 1].ts > 10 * DAY) return false;
  const s = st.season;
  if (!s) return true;
  const age = ts - s.at;
  return age >= SEASON_LEN && (arcDone(s) || age >= SEASON_MAX);
}

export const SEASON_FORMAT = `{"title": "呢季嘅名（12 字內，有趣，唔好劇透）",
 "arc": {"title": "條線嘅名（10 字內）", "steps": ["第一場：點開始", "第二場：有個位要用戶幫手決定", "第三場：收尾（留返空間跟用戶嘅決定）"]},
 "extras": ["單獨小事一", "單獨小事二", "單獨小事三"]}`;

// ctx：由 brain 砌好嘅文字（性格、摘要、日誌、已經定咗嘅事……）
export function seasonPrompt(c, st, ctx, ts = Date.now()) {
  const past = (st.seasonLog || []).slice(-4).map((x) => `「${x.title}」：${x.log.join('；')}`);
  return `你係寫連續劇嘅編劇，幫以下角色寫之後四個禮拜嘅新一季。用戶係真人，角色淨係用手機訊息同佢傾偈。今日係 ${hkNow(ts).date}。

${ctx}
${past.length ? `\n之前幾季（唔好重複，但可以有下文）：\n${past.map((x) => `- ${x}`).join('\n')}\n` : ''}
要寫：
- 一條三場嘅線：由你哋**真係傾過**嘅一樣細嘢發展出嚟（一個笑話、一個賭約、佢提過嘅一件事、圈子入面一個人）。有開頭、有轉折、有收尾。
- 三件單獨小事：至少一件同圈子嘅人有關，至少一件好好笑。
- 每場 40–110 字，寫「你」（= 角色）遇到咩、做咗咩、有咩具體細節，令人忍唔住想覆。淨係寫起點，唔好寫對白，唔好寫用戶講咗咩、做咗咩、諗緊咩。

唔准：
- 寫表白、一齊、分手、呷醋對象、前度返嚟、關係升級，或者劇透角色未講過嘅秘密；關係點行由用戶決定。
- 寫死亡、重病、意外、捉姦呢類狗血大事。日常、具體、有趣先耐睇。
- 令已經定咗嘅事打交；將進行中嘅大事、故事線或者約會寫到有結果；當未發生嘅約會或者承諾已經發生。
- 作真實新聞、比分、天氣、真人或者品牌嘅事。
- 每場都要用戶幫手，或者催佢覆、令佢內疚。

淨係回覆一個 JSON object：
${SEASON_FORMAT}`;
}

const BAD = /表白|分手|懷孕|怀孕|過身|过世|去世|自殺|自杀|癌/;
export function applySeason(c, st, out, ts = Date.now()) {
  const list = (v) => (Array.isArray(v) ? v : []).map((x) => str(x).slice(0, 220)).filter((x) => x.length >= 8 && !BAD.test(x));
  const steps = list(out?.arc?.steps);
  const extras = list(out?.extras).slice(0, 3);
  if (steps.length !== 3 || extras.length < 2 || !str(out.title)) { st.seasonTry = ts; return null; }
  const src = { arc: steps, extras };
  if (st.season) archive(st);
  const no = (st.seasonNo || 0) + 1;
  st.seasonNo = no;
  st.seasonTry = 0;
  st.season = {
    no, title: str(out.title).slice(0, 24), arc: str(out.arc?.title).slice(0, 20), at: ts,
    nextAt: ts + (1 + (stagger[c.id] || 0)) * DAY,
    scenes: ORDER.filter(([k, i]) => src[k][i]).map(([k, i]) => ({ s: src[k][i], arc: k === 'arc', n: i, at: 0, story: '', choice: '' })),
  };
  return st.season;
}
function archive(st) {
  const s = st.season;
  const log = s.scenes.filter((x) => x.at).map((x) => x.story + (x.choice ? `（佢揀：${x.choice}）` : '')).filter(Boolean);
  if (log.length) st.seasonLog = [...(st.seasonLog || []), { no: s.no, title: s.title, at: s.at, log }].slice(-12);
}

export function seasonSceneDue(c, st, ts = Date.now()) {
  const s = st.season;
  if (!s || ts < s.nextAt) return null;
  const hk = hkNow(ts);
  if (hk.hour < 11 || hk.hour >= 23) return null;
  if (st.playDay && (Date.parse(hk.date) - Date.parse(st.playDay)) / DAY < 2) return null; // 有其他大事就唔迫
  const i = s.scenes.findIndex((x) => !x.at);
  if (i < 0) return null;
  const x = s.scenes[i];
  const before = s.scenes.filter((y) => y.arc && y.at);
  const last = before.at(-1);
  const prior = x.arc && last ? `呢件事之前：${before.map((y) => y.story).filter(Boolean).join(' → ')}。${last.choice ? `佢嗰陣幫你決定「${last.choice}」，你真係照做咗，今次嘅發展要因為咁先會有。` : before.some((y) => y.n === 1) ? '佢冇幫你決定，你自己決定咗，唔好怪佢。' : ''}` : '';
  const ask = x.arc && x.n === 1;
  return {
    key: `season-${s.no}-${i}`, kind: 'play', psub: 'season', idx: i, no: s.no,
    ask: ask ? { kind: 'season', ref: `season-${s.no}-${i}`, optional: true } : null,
    seed: `${x.arc ? `你生活入面一件有下文嘅事${s.arc ? `「${s.arc}」` : ''}：${prior}今次：` : '一件小事：'}${x.s}（呢個係之前諗定嘅起點：同而家嘅事實、你哋最近傾嘅嘢或者佢嘅決定唔夾，就改到夾。）當係啱啱發生，講一兩個具體細節，留個位俾佢接。${ask ? ASK : ''}${x.arc && x.n === 2 ? '今次件事有個收尾。' : ''}${st.stage === 'together' ? '' : st.stage === 'crush' ? '可以有少少曖昧，但今次唔係表白。' : '唔好表白、唔好暗示鍾意佢。'}唔好講「新一季」「劇情」呢類字。1–4 個泡泡，用你自己語言同性格。play.story 用一句寫低發生咗咩。`,
  };
}

export function markSeason(st, sp, { asked = false, out = null, ts = Date.now() } = {}) {
  const s = st.season;
  const x = s?.no === sp.no ? s.scenes[sp.idx] : null;
  if (!x) return [];
  x.at = ts;
  x.waiting = asked;
  x.story = str(out?.play?.story).slice(0, 160);
  s.nextAt = ts + GAP;
  return x.story ? [{ text: x.story, category: 'my_life', importance: x.arc ? 3 : 2 }] : [];
}
const sceneOf = (st, ref) => { const [, no, i] = str(ref).split('-'); return st.season?.no === +no ? st.season.scenes[+i] : null; };
// 條線未行到下一場之前都答得
export const seasonCardOpen = (st, ref) => { const x = sceneOf(st, ref); return !!x?.waiting && !st.season.scenes.some((y) => y.arc && y.n > x.n && y.at); };
export function answerSeason(st, ref, label) {
  const x = sceneOf(st, ref);
  if (!x) return null;
  x.choice = str(label).slice(0, 80);
  x.waiting = false;
  return { text: `「${st.season.arc || st.season.title}」我問佢意見，佢話「${x.choice}」`, category: 'us', importance: 3 };
}

// 淨係講已經發生咗嘅；未出嘅戲唔俾佢知，免得佢自己爆
export function seasonNotes(st) {
  const s = st.season;
  const done = s?.scenes.filter((x) => x.at && x.story) || [];
  if (!done.length) return '';
  const open = done.some((x) => x.arc) && !arcDone(s);
  return `# 你最近發生嘅事\n${done.map((x) => `- ${hkNow(x.at).date}：${x.story}${x.choice ? `（佢幫你決定：${x.choice}）` : ''}`).join('\n')}${open ? `\n${s.arc ? `「${s.arc}」` : '有件事'}仲未完：可以提起，但唔好自己推進到有結果。` : ''}`;
}
