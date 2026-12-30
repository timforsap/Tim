// 記憶頁點排（純函數）：淨係顯示用，唔改記憶、唔影響佢記唔記得。
import { hkNow } from './time.js';
import { isCore } from './memory.js';

const DAY = 86400000;
const HK = 8 * 3600000;
const EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?\\.?';

// 件事幾時發生：句子開頭寫明嘅日子先算，冇就當記低嗰日
export function memDate(m) {
  const head = String(m.text || '').slice(0, 40);
  let y = 0; let mo; let d;
  let r = head.match(/^.{0,8}?(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (r) [y, mo, d] = [+r[1], +r[2], +r[3]];
  else if ((r = head.match(/^.{0,8}?(\d{1,2})\s?月\s?(\d{1,2})\s?[日號号]/))) [mo, d] = [+r[1], +r[2]];
  else if ((r = head.match(new RegExp(`^.{0,8}?\\b${MON}\\s(\\d{1,2})\\b`, 'i')))) [mo, d] = [EN.indexOf(r[1].toLowerCase()) + 1, +r[2]];
  else if ((r = head.match(new RegExp(`^.{0,8}?\\b(\\d{1,2})\\s${MON}(?=\\W|$)`, 'i')))) [d, mo] = [+r[1], EN.indexOf(r[2].toLowerCase()) + 1];
  if (!r || mo < 1 || mo > 12 || d < 1 || d > 31) return m.ts;
  const t = head.slice(r.index + r[0].length).match(/^.{0,6}?(\d{1,2}):(\d{2})/);
  const own = hkNow(m.ts);
  const at = (yy) => {
    const day = Date.UTC(yy, mo - 1, d) - HK;
    if (t && +t[1] < 24) return day + (+t[1] * 60 + +t[2]) * 60000;
    return hkNow(day).date === own.date ? m.ts : day + 12 * 3600000; // 冇寫鐘數：同日就跟記低嗰刻，否則當正午
  };
  if (y) return at(y);
  const base = +own.date.slice(0, 4); // 冇寫年份：揀最近記低嗰日嗰年
  return [base - 1, base, base + 1].map(at).sort((a, b) => Math.abs(a - m.ts) - Math.abs(b - m.ts))[0];
}

export function sortMemories(list, by = 'recent') {
  if (by === 'date') {
    const at = new Map(list.map((m) => [m, memDate(m)]));
    return [...list].sort((a, b) => !!a.outdated - !!b.outdated || at.get(b) - at.get(a));
  }
  const top = (m) => (m.outdated ? 2 : m.pinned || isCore(m) ? 0 : 1); // 一定記得 → 其他 → 過時
  return [...list].sort((a, b) => top(a) - top(b) || (b.updated || b.ts) - (a.updated || a.ts));
}

export function dayWord(at, ts = Date.now()) {
  const a = hkNow(at);
  const n = Math.round((Date.parse(hkNow(ts).date) - Date.parse(a.date)) / DAY);
  if (n === 0) return `今日 ${a.time}`;
  if (n === 1) return `${a.hour >= 18 ? '尋晚' : '尋日'} ${a.time}`;
  const md = `${+a.date.slice(5, 7)}月${+a.date.slice(8)}日`;
  return a.date.slice(0, 4) === hkNow(ts).date.slice(0, 4) ? md : `${a.date.slice(0, 4)}年${md}`;
}

// 「更新」包埋佢再講起；記低之後冇郁過就淨係寫記低
export function memStamp(m, ts = Date.now()) {
  const up = m.updated || m.ts;
  return `🕒 ${dayWord(m.ts, ts)}記低${up - m.ts > 60000 ? ` · ${dayWord(up, ts)}更新／再提起` : ''}`;
}
