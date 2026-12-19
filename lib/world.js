// 真實世界脈絡：只用真 fetch 返嚟嘅資料；冇來源就明確話俾模型知「唔好講實數」。
import { hkNow } from './time.js';

const cache = { weather: null, weatherAt: 0, holidays: null, holidaysAt: 0 };

async function getJSON(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'user-agent': 'pengyou-app' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

// 香港天文台開放數據
async function weather() {
  if (cache.weather && Date.now() - cache.weatherAt < 20 * 60 * 1000) return cache.weather;
  try {
    const [now, fc] = await Promise.all([
      getJSON('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc'),
      getJSON('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=flw&lang=tc'),
    ]);
    const temps = now?.temperature?.data || [];
    const hko = temps.find((t) => t.place === '香港天文台') || temps[0];
    const hum = now?.humidity?.data?.[0]?.value;
    const warn = Array.isArray(now?.warningMessage) ? now.warningMessage.filter(Boolean).join('；') : '';
    cache.weather = {
      source: '香港天文台',
      text: [
        hko ? `${hko.place}氣溫 ${hko.value}°C` : '',
        hum != null ? `相對濕度 ${hum}%` : '',
        fc?.forecastDesc ? `預報：${fc.forecastDesc}` : '',
        warn ? `警告：${warn}` : '',
      ]
        .filter(Boolean)
        .join('；'),
    };
    cache.weatherAt = Date.now();
  } catch {
    cache.weather = null;
  }
  return cache.weather;
}

// 1823 公眾假期日曆
async function holidays() {
  if (cache.holidays && Date.now() - cache.holidaysAt < 24 * 3600 * 1000) return cache.holidays;
  try {
    const j = await getJSON('https://www.1823.gov.hk/common/ical/tc.json');
    const events = j?.vcalendar?.[0]?.vevent || [];
    cache.holidays = events
      .map((e) => {
        const raw = Array.isArray(e.dtstart) ? e.dtstart[0] : e.dtstart;
        const s = String(raw || '');
        return { date: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`, name: e.summary };
      })
      .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date));
    cache.holidaysAt = Date.now();
  } catch {
    cache.holidays = null;
  }
  return cache.holidays;
}

export async function worldContext() {
  const [w, hs] = await Promise.all([weather(), holidays()]);
  const today = hkNow().date;
  const lines = [];
  lines.push(w?.text ? `天氣（來源：${w.source}，即時）：${w.text}` : '天氣：而家冇可靠來源 → 唔好講任何實際溫度或者天氣數字，最多講感覺。');
  if (hs) {
    const upcoming = hs.filter((h) => h.date >= today).slice(0, 3);
    if (upcoming.length) {
      lines.push(
        '香港公眾假期（來源：1823）：' +
          upcoming
            .map((h) => {
              const days = Math.round((Date.parse(h.date) - Date.parse(today)) / 86400000);
              return `${h.name} ${h.date}（${days === 0 ? '今日' : days + ' 日後'}）`;
            })
            .join('、'),
      );
    }
  } else {
    lines.push('假期：冇來源 → 唔好作日期。');
  }
  lines.push('足球、賽馬、股市：冇即時來源 → 永遠唔好作比分、賠率、賽果、股價或者指數數字；可以講感受同習慣，但要 hedge（「我未睇」「唔知而家點」）。唔好俾貼士，唔好鼓勵賭錢或者追數。');
  return lines.join('\n');
}
