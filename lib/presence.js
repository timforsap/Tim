// 按每個角色作息、星期幾、當日計劃（例如同朋友出街）決定 online／忙／瞓咗
import { hkNow } from './time.js';
import { lowPointPresence } from './extras.js';
import { datePresence } from './together.js';
import { humanPresence } from './human.js';
import { planActivity, youText } from './you.js';
import { nearPresence } from './nearby.js';

export function presence(char, state, ts = Date.now()) {
  const hk = hkNow(ts);
  let p = char.schedule(hk);
  // 跨午夜時段：例如 [23,25] 喺 0–1 點時都要對到
  if (hk.hour < 2) {
    const prev = char.schedule({ ...hk, dow: (hk.dow + 6) % 7, hour: hk.hour + 24 });
    if (prev && prev.activity && prev.status !== 'online' && p.status === 'online' && p.activity === '得閒碌手機') p = prev;
  }
  // 當日生活引擎加嘅安排（例如「19–22 同 Bobo 食飯」）
  const today = state.life?.today;
  if (today?.date === hk.date && Array.isArray(today.overrides)) {
    for (const o of today.overrides) {
      if (o.status === 'asleep' && p.status === 'busy' && !state.lowPoint) continue; // 返緊工（例如夜更）唔會寫咗去補眠就瞓著
      if (o.status !== 'asleep' && /夜更後瞓/.test(p.activity)) continue; // 通宵返完工要瞓，唔會即刻出街
      if (hk.hour >= o.from && hk.hour < o.to) p = { status: o.status, activity: o.status === 'asleep' ? youText(o.activity) : planActivity(o.activity) };
    }
  }
  return { ...datePresence(state, nearPresence(state, humanPresence(char, state, lowPointPresence(state, p), hk, ts), ts), ts), hk };
}

// 今日原本嘅作息表（未計當日安排）：生成每日生活嗰陣要跟
export function dayPlan(char, ts = Date.now()) {
  const hk = hkNow(ts);
  const out = [];
  const hm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
  for (let h = 0; h < 24; h += 0.5) {
    const p = char.schedule({ ...hk, hour: h });
    const last = out.at(-1);
    if (last && last.a === p.activity && last.s === p.status) last.to = h + 0.5;
    else out.push({ from: h, to: h + 0.5, a: p.activity, s: p.status });
  }
  return out.map((x) => `${hm(x.from)}–${hm(x.to)} ${x.a}`).join('；');
}

// 俾角色知自己今日、聽日真正返咩更（淨係知「而家做緊咩」會亂講放假同收工時間）
export function rosterLine(char, ts = Date.now()) {
  return `- 你原本嘅作息：今日 ${dayPlan(char, ts)}。聽日 ${dayPlan(char, ts + 86400000)}。
- 講自己返工、收工、瞓覺、放假，要夾呢個表（人生有變或者已經同佢講過嘅例外先跟嗰個）。講時間對返而家幾點：已經過咗嘅唔好當未發生。
- 「今日計劃」係一早諗落，發生咗乜以對話為準：佢話咗你知結果嘅事（例如場波踢完、已經食咗）就係過咗去，唔好再約、再等、再話今晚先有。半夜講嘅「今晚」係嗰晚，過咗就係琴晚。
- 佢幾點返工收工、病好未、有冇食藥，淨係跟佢自己講過嘅；你自己嘅更唔好當咗係佢嘅。`;
}

export const STATUS_LABEL = { online: '在線', busy: '忙緊', asleep: '瞓咗' };
