// 香港時間工具（UTC+8，冇夏令時間）
const HK_OFFSET = 8 * 3600 * 1000;

export function hkNow(ts = Date.now()) {
  const d = new Date(ts + HK_OFFSET);
  const dow = d.getUTCDay();
  const hour = d.getUTCHours() + d.getUTCMinutes() / 60;
  // ISO 週數單雙（用嚟輪更）
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 3 - ((dow + 6) % 7)));
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((thursday - yearStart) / 86400000 - 3 + ((yearStart.getUTCDay() + 6) % 7)) / 7);
  return {
    ts,
    dow,
    hour,
    week,
    weekParity: week % 2,
    date: d.toISOString().slice(0, 10),
    time: d.toISOString().slice(11, 16),
  };
}

const DOW_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

export function hkLabel(ts = Date.now()) {
  const h = hkNow(ts);
  const part = h.hour < 5 ? '凌晨' : h.hour < 12 ? '朝早' : h.hour < 14 ? '中午' : h.hour < 18 ? '下晝' : h.hour < 23 ? '夜晚' : '深夜';
  return `${h.date} ${DOW_ZH[h.dow]} ${part} ${h.time}（香港時間）`;
}

export function agoLabel(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return '啱啱';
  if (m < 60) return `${m} 分鐘前`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} 個鐘前`;
  return `${Math.round(h / 24)} 日前`;
}
