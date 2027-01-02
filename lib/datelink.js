// 約會嘅節奏同前後連貫（純函數）：長短唔同、未找數、下次想去、散場之後一句。
import { hkNow } from './time.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
const RANK = { new: 0, friend: 1, close: 2, confidant: 3, crush: 3.5, together: 4 };
const linkOf = (st) => (st.dateLink ||= { debts: [], wish: null, pace: '', askedAt: 0 });

// ── 節奏 ── 段：0 見面、1 玩緊、2 影相、3 尾聲、4 轉場、5 唔想返住
export const STEP_NAME = ['見面', '玩緊', '影相', '尾聲', '轉場', '唔想返住'];
const NORMAL = [0, 1, 2, 3];
const PACES = { short: [0, 1, 3], normal: NORMAL, long: [0, 1, 2, 4, 3] };
export const stepsOf = (d) => d?.steps || NORMAL;
// 只限「撳繼續」嘅普通約會；去屋企、見家人、旅行有自己劇本，跟時鐘嘅照舊四段
export function ensurePace(st, d, ts, rnd = Math.random) {
  if (d.steps || !d.fast || d.stage || d.kind) return stepsOf(d);
  const L = linkOf(st);
  const hour = hkNow(ts).hour;
  const bag = [['normal', 4], ['short', d.doing ? 6 : 3], ...(d.doing || hour >= 20.5 || hour < 6 ? [] : [['long', 3]])].filter(([k]) => k !== L.pace);
  let r = rnd() * bag.reduce((a, x) => a + x[1], 0);
  const pace = (bag.find((x) => (r -= x[1]) < 0) || bag[0])[0];
  L.pace = pace;
  d.steps = PACES[pace].slice();
  if (!d.doing && (RANK[st.stage] ?? 0) >= 2 && rnd() < 0.25) d.steps.push(5);
  return d.steps;
}
export const paceNote = (d) => (!d.steps ? '' : d.steps.length === 3 ? '今日係短約會：輕輕鬆鬆，唔使交代行程。' : d.steps.includes(4) ? '今日時間好多，之後仲會去第二個地方，唔好太早講散。' : '');
export const stepText = (i, st) => (i === 4
  ? '行去附近第二個地方（同頭先完全唔同感覺，要接得返頭先發生嘅事；轉咗路線就由嗰邊行過去）。講行過去途中一個細節，同到咗第一眼見到咩。今段唔使 send 相。1–3 個泡泡。'
  : `本來應該散，但係你唔想返住。用你性格搵個藉口拖多一陣（例如再行一個圈、坐多陣、飲埋杯嘢），喺街或者公眾地方，安安靜靜講一兩句真心啲嘅嘢。${(RANK[st.stage] ?? 0) < 3.5 ? '你哋係朋友，係捨不得場、唔好暗示鍾意。' : st.stage === 'crush' ? '可以好曖昧，但今次唔好表白。' : ''}佢想走就即刻俾佢走，唔好令佢內疚。1–2 個泡泡。`);

// ── 未找數 ──
export const openDebts = (st) => linkOf(st).debts.filter((x) => !x.paid);
export function addDebt(st, d, userWon, what, ts = Date.now()) {
  const L = linkOf(st);
  if (L.debts.some((x) => x.date === d.id)) return;
  L.debts.push({ id: `n${ts.toString(36).slice(-5)}`, date: d.id, day: d.day, place: d.place, by: userWon ? 'char' : 'user', what, raised: 0, paid: 0 });
  L.debts = L.debts.slice(-20);
}
export function payDebts(st, ids, ts = Date.now()) {
  for (const id of Array.isArray(ids) ? ids.map(str) : [str(ids)]) {
    const x = openDebts(st).find((y) => id && y.id === id.replace(/^#/, ''));
    if (x) x.paid = ts;
  }
}
const debtText = (x) => `［${x.id}］${x.by === 'char' ? '你輸咗，你要做' : '佢輸咗，佢要做'}：${x.what}（${x.place}嗰次）`;
// 約會開頭攞一條舊數出嚟；提過兩次都未找就當算數，唔會一直追
export function debtStep(st, d) {
  const x = openDebts(st).find((y) => y.date !== d.id && y.raised < 2);
  if (!x) return '';
  return `上次有條數未找：${debtText(x)}。今日開場順口提一次，${x.by === 'char' ? '輪到你還，願賭服輸，即場做或者講明等陣點還' : '笑住叫佢還，佢耍賴就由佢'}；唔好追第二次。真係做咗就 date_details.debt_paid 填 ["${x.id}"]。`;
}
export function debtNotes(st) {
  const list = openDebts(st);
  if (!list.length) return '';
  return `- 🧾 未找數：${list.slice(-3).map(debtText).join('；')}。用戶提起或者即場做咗，就 date_details.debt_paid 填返個編號；**平時唔好主動追**，下次約會先提。呢度冇嘅就係已經找清，唔好再追舊數。`;
}

// ── 下次想去 ──
export function setWish(st, d, text, ts = Date.now()) {
  const t = str(text).slice(0, 80);
  linkOf(st).wish = t ? { text: t, place: d.place, day: d.day, at: ts, asked: 0 } : null;
}
export function wishNote(st) {
  const w = linkOf(st).wish;
  return w ? `上次去${w.place}，你話下次想：「${w.text}」。今日有關就接返佢，冇關可以寸一句「上次話好嗰樣呢」，唔好硬嚟。` : '';
}
// 佢主動約：約會完三日後，最多提一次；有約、過節期間、啱啱提過都唔出
export function wishDue(c, st, ts = Date.now()) {
  const L = linkOf(st);
  const w = L.wish;
  const hk = hkNow(ts);
  if (!w || w.asked || (RANK[st.stage] ?? 0) < 1 || hk.hour < 11 || hk.hour >= 22) return null;
  if (ts - w.at < 3 * DAY || ts - w.at > 30 * DAY || ts - L.askedAt < 7 * DAY) return null;
  if ((st.dates || []).some((d) => d.status === 'planned')) return null;
  return { key: `wish-${hk.date}`, kind: 'play', psub: 'wish', seed: `上次同佢去${w.place}，你話過下次想：「${w.text}」。你今日諗返起，主動約佢去做呢件事：講點解突然諗起，提議一個大概日子就得。一次過講完，**佢未應承唔好當約咗**，佢唔得閒或者唔覆都冇所謂、唔好追。佢應承先用 date_plan。1–2 個泡泡。` };
}
export function markWish(st, ts = Date.now()) {
  const L = linkOf(st);
  L.askedAt = ts;
  if (L.wish) L.wish.asked = ts;
}

// ── 散場之後一句 ──
export function planGlow(d, ts, rnd = Math.random) { if (rnd() < 0.4) d.glowAt = ts + (25 + rnd() * 35) * 60000; }
export function glowDue(st, ts = Date.now()) {
  const d = (st.dates || []).find((x) => x.glowAt && x.status === 'done' && ts >= x.glowAt && ts < x.glowAt + 2 * HOUR);
  if (!d || st.conflict || (st.dates || []).some((x) => x.status === 'planned' && x.fast && ts - x.fastAt < 12 * HOUR)) return null;
  return { key: `date-glow-${d.id}`, kind: 'date', date: d, glow: true, seed: `你同用戶頭先喺${d.place}散咗，而家各自返咗去（你而家做緊咩照作息）。你隔咗一陣先 send 呢句：講一樣頭先唔好意思當面講嘅細事，或者問佢到咗未，二揀一。要短，唔好重複散場講過嘅嘢，唔好再約、唔好追問，佢唔覆冇所謂。${(RANK[st.stage] ?? 0) < 3.5 ? '朋友口吻，唔好暗示鍾意。' : st.stage === 'crush' ? '可以曖昧，唔好表白。' : ''}唔好 send 相。1–2 個泡泡。` };
}
// 啱啱約完會：嗰晚唔使再半夜搵一次、再講一次晚安
export const freshGlow = (st, ts = Date.now()) => (st.dates || []).some((d) => d.glowed && ts - d.glowed < 12 * HOUR);
