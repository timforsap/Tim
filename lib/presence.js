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
      if (hk.hour >= o.from && hk.hour < o.to) p = { status: o.status, activity: o.activity };
    }
  }
  return { ...datePresence(state, nearPresence(state, humanPresence(char, state, lowPointPresence(state, p), hk, ts), ts), ts), hk };
}

export const STATUS_LABEL = { online: '在線', busy: '忙緊', asleep: '瞓咗' };
