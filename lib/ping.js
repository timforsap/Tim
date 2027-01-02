// 講得出就準時搵你：佢應承「幾點搵你」就記低，到鐘真係會 send（瞓緊都會醒住）。
// app 冇開住就冇通知：之後開返，訊息時間係應承嗰個鐘數。
import { hkNow } from './time.js';
import { presence } from './presence.js';
import { liveDate, mdLabel } from './together.js';

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LIVE = 10 * MIN; // 過咗幾耐先當遲到
const AWAKE = 40 * MIN;
const AHEAD = 3 * DAY; // 最遠應承到幾時
const MAX = 3;
const TRIES = 4;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const label = (ts) => `${mdLabel(hkNow(ts).date)} ${hkNow(ts).time}`;

export const PING_FORMAT = `"ping": {"action": "none|set|cancel", "time": "YYYY-MM-DD HH:MM（香港時間，24 小時制）", "about": "到時搵佢做咩"}（你今次應承咗喺某個鐘數 send 訊息俾佢先 set；約出街見面用 date_plan，唔好用呢個；佢話唔使就 cancel）,`;

export const openPings = (st) => (Array.isArray(st.pings) ? st.pings : []);

// 「2026-12-27 01:30」；淨係得鐘數就當下一次到嗰個鐘
export function parseWhen(v, ts = Date.now()) {
  const m = /^(?:(\d{4}-\d{2}-\d{2})[ T])?(\d{1,2}):(\d{2})/.exec(str(v));
  if (!m || +m[2] > 23 || +m[3] > 59) return 0;
  const at = Date.parse(`${m[1] || hkNow(ts).date}T${m[2].padStart(2, '0')}:${m[3]}:00+08:00`);
  if (!Number.isFinite(at)) return 0;
  return !m[1] && at <= ts ? at + DAY : at;
}

export function applyPing(st, out, ts = Date.now()) {
  const x = out?.ping || {};
  if (x.action === 'cancel') {
    const at = parseWhen(x.time, ts);
    const hit = openPings(st).filter((p) => p.at === at);
    st.pings = hit.length ? openPings(st).filter((p) => p.at !== at) : [];
    return null;
  }
  if (x.action !== 'set') return null;
  const at = parseWhen(x.time, ts);
  if (at <= ts + MIN || at > ts + AHEAD) return null;
  const p = { id: 'p' + ts.toString(36), at, about: str(x.about).slice(0, 80), said: ts, tries: 0 };
  // 同一件事改時間、或者講多次：換走舊嗰個
  const same = (q) => Math.abs(q.at - at) < 20 * MIN || (p.about && q.about === p.about);
  st.pings = [...openPings(st).filter((q) => !same(q)), p].sort((a, b) => a.at - b.at).slice(0, MAX);
  return p;
}

export const cancelPing = (st, id) => { st.pings = openPings(st).filter((p) => p.id !== id); };
export const pingsAt = (st, ts = Date.now()) => openPings(st).filter((p) => p.at <= ts);
export const pingLive = (st, ts = Date.now()) => pingsAt(st, ts).some((p) => ts - p.at < LIVE);

// 到鐘醒住（瞓緊都係）：你覆佢就會陪多你一陣
export function wakeForPing(c, st, ts = Date.now()) {
  if (pingLive(st, ts) && presence(c, st, ts).status === 'asleep') st.nightAwake = { from: ts, to: ts + AWAKE, why: '校咗鐘搵你' };
}

// 到鐘要唔要主動 send。有訊息未覆、或者人喺埋一齊：由嗰次回覆順便兌現（pingNotes）
export function pingDue(c, st, msgs, ts = Date.now(), { together = false } = {}) {
  const due = pingsAt(st, ts);
  if (!due.length || st.pending || together || liveDate(st, ts)) return null;
  const p = due[due.length - 1];
  const last = msgs[msgs.length - 1];
  const lastAt = last ? Math.max(last.deliverAt || 0, last.ts || 0) : 0;
  if (lastAt > ts) return null; // 仲打緊字
  const live = ts - p.at < LIVE;
  const back = !live && lastAt < p.at; // 嗰陣冇開 app：當嗰個鐘已經 send 咗
  const at = back ? p.at : ts;
  const clock = hkNow(p.at).time;
  const wasAsleep = presence(c, { ...st, nightAwake: null }, p.at).status === 'asleep';
  const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
  const chatting = lastUser && at - lastUser.ts < 10 * MIN;
  return {
    key: `ping-${p.id}`, kind: 'ping', at, back, live, clock,
    seed: `你之前應承咗 ${clock} 搵佢${p.about ? `：${p.about}` : ''}。${back || live ? `而家就係 ${clock}，你準時做到。${back ? `一切以 ${label(p.at)} 為準，唔好提之後嘅事。` : ''}` : `你遲咗，而家先搵佢：用你性格認一句就得，唔好長篇道歉，唔好話自己已經準時搵過。`}第一句就做你應承嗰件事。${wasAsleep && (back || live) ? '你本身呢個鐘應該瞓緊，特登校鐘醒：短、慢、啱啱醒咁，可以邀功或者寸佢一句，但唔好令佢內疚。' : ''}${chatting ? '佢啱啱先同你講完嘢，好清醒，唔好扮叫醒佢，順住傾。' : ''}1–2 個短泡泡，唔好 send 相。佢冇覆就算，唔會追。`,
  };
}

export function markPing(st, sp, ts = Date.now()) {
  const p = pingsAt(st, ts).at(-1);
  st.pings = openPings(st).filter((q) => q.at > ts);
  if (p) st.pingLast = { at: sp?.at || ts, clock: hkNow(p.at).time, about: p.about, late: !(sp ? sp.back || sp.live : ts - p.at < LIVE) };
}
// 連唔到 Claude：試幾次就算，唔會無限試
export function tryPing(st, ts = Date.now()) {
  for (const p of pingsAt(st, ts)) p.tries = (p.tries || 0) + 1;
  st.pings = openPings(st).filter((p) => (p.tries || 0) <= TRIES);
}

// 之後 24 小時幾時瞓覺：佢應承之前要知
export function sleepWindows(c, st, ts = Date.now()) {
  const s = { ...st, dates: [], near: null, steal: null, nightAwake: null };
  const step = 15 * MIN;
  const t0 = Math.ceil(ts / step) * step;
  const out = [];
  let from = 0;
  for (let t = t0; t <= t0 + DAY; t += step) {
    const z = t < t0 + DAY && presence(c, s, t).status === 'asleep';
    if (z && !from) from = t;
    if (!z && from) { out.push(`${hkNow(from).time}–${hkNow(t).time}`); from = 0; }
  }
  return out;
}

export function pingNotes(c, st, mode, ts = Date.now()) {
  const due = pingsAt(st, ts);
  const next = openPings(st).filter((p) => p.at > ts);
  const l = st.pingLast;
  const zz = sleepWindows(c, st, ts);
  return [
    '# 講得出就準時搵佢',
    '- 你講明某個鐘數會 send 訊息俾佢（叫醒佢、到時再傾、提佢一件事），ping 就要填 set 同準確時間，到鐘你真係會做到。冇填就唔好講呢啲說話。冇講明鐘數嘅「陣間傾」「聽日講」唔使填。',
    `- 之後 24 小時你瞓覺嘅時間：${zz.join('、') || '冇'}。${zz.length ? '嗰段時間唔好隨便應承：照直講你嗰陣瞓緊，叫佢自己校鐘。你真係想為佢醒嘅先應承，唔好日日咁。' : ''}唔好講到自己醒緊或者返緊夜更，如果嗰陣其實瞓緊。`,
    '- 返工、on-call、趕車、食藥呢啲重要嘢：你可能叫唔醒佢。應承都要用你自己口吻叫佢自己校返個鬧鐘，講一次就夠。',
    '- 佢冇叫你、你又冇必要，就唔好硬係應承；唔好用嚟追佢覆或者查佢。',
    next.length ? `- 你已經應承咗：${next.map((p) => `${label(p.at)}${p.about ? `（${p.about}）` : ''}`).join('；')}。到鐘先做，而家唔使做住；唔使再填 set。佢話唔使就填 cancel。` : '',
    due.length && mode !== 'proactive' ? `- **到鐘**：你應承咗 ${label(due.at(-1).at)} 搵佢${due.at(-1).about ? `（${due.at(-1).about}）` : ''}。${ts - due.at(-1).at < LIVE ? '啱啱到，今次覆佢嗰陣順便做到。' : '已經過咗，你冇做到：認一句就得，唔好扮搵過佢。'}` : '',
    l && mode !== 'proactive' && ts - l.at < 18 * HOUR ? `- 你${l.late ? '遲咗先' : `${l.clock} 準時`}搵過佢${l.about ? `（${l.about}）` : ''}。佢可能瞓著咗遲咗先見到，唔好怪佢、唔好追問；佢提起就記得。` : '',
  ].filter(Boolean).join('\n');
}
