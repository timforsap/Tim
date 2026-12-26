// 按每個角色作息、星期幾、當日計劃（例如同朋友出街）決定 online／忙／瞓咗
import { hkNow } from './time.js';
import { lowPointPresence } from './extras.js';
import { datePresence } from './together.js';
import { humanPresence } from './human.js';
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
      if (hk.hour >= o.from && hk.hour < o.to) p = { status: o.status, activity: o.activity };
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

export const STATUS_LABEL = { online: '在線', busy: '忙緊', asleep: '瞓咗' };
