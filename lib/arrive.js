// 「當約會開始」掣（純函數）：未拍拖，你突然去到搵佢，故仔入面佢見到你，但冇人開約會。
// 佢覆你嗰陣填 arrived（或者你句嘢好明顯），對話下面就出個掣；撳先開，唔撳就照傾。
import { hkNow } from './time.js';
import { RANK } from './unlock.js';
import { liveDate, upcomingDate } from './together.js';
import { saidArrive, saidLeave } from './nearby.js';

const HOUR = 3600000;
export const KEEP = 3 * HOUR;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

const allowed = (st, ts) => st.stage !== 'together' && RANK[st.stage] >= 1 && !liveDate(st, ts)
  // 撳過 ✕，或者啱啱約完會：靜一陣，唔好又彈返出嚟
  && !(ts - (st.arrive?.off || 0) < KEEP)
  && !(st.dates || []).some((d) => d.status === 'done' && d.fast && ts - d.fastAt < KEEP);

// 你 send 訊息嗰刻：講走就收掣，仲傾緊就續住
export function arriveInput(st, text, ts = Date.now()) {
  if (!st.arrive?.at) return;
  if (saidLeave(text)) st.arrive = { ...st.arrive, at: 0 };
  else if (ts - st.arrive.at < KEEP) st.arrive.at = ts;
}
// 覆完之後；said = 你今次嗰幾句
export function applyArrive(c, st, value, { mode = 'reply', said = [], ts = Date.now() } = {}) {
  if (mode === 'proactive' || !allowed(st, ts)) return false;
  if (said.some(saidLeave)) return false;
  let place = str(value).slice(0, 40);
  if (/^(冇|無|空|none|no|false|null|n\/a)$/i.test(place)) place = '';
  if (!place && said.some(saidArrive)) place = st.arrive?.place || `${st.settings?.displayName || c.name}嗰度`;
  if (!place) return false;
  st.arrive = { at: ts, place, off: 0 };
  return true;
}
// 掣要唔要出；今日本身有約就開返嗰個
export function arriveOffer(st, ts = Date.now()) {
  if (!st.arrive?.at || ts - st.arrive.at >= KEEP || !allowed(st, ts)) return null;
  const d = upcomingDate(st, ts);
  return d && d.day === hkNow(ts).date ? { id: d.id, place: d.place, met: true } : { place: st.arrive.place, met: true };
}
export const clearArrive = (st, ts = Date.now()) => { st.arrive = { at: 0, place: '', off: ts }; };

export const ARRIVE_FORMAT = '"arrived": "佢講明自己已經親身到咗你面前、而家仲喺度（唔係隔住電話、講笑、發夢或者「就到」）：寫你哋而家喺邊，短短一個地方名，去過嘅用返原名；其他情況留空",';
