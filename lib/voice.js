// 語音池：預生成（本地 OmniVoice 一段要幾分鐘，唔可以即時講）。
import fs from 'node:fs';
import path from 'node:path';
import { VOICE_CATEGORIES } from './characters.js';

export const VOICE_DIR = path.resolve('voice/pool');
const ANY_COOLDOWN = 4 * 3600 * 1000; // 任何語音之間 3–6 小時（取 4 小時 ± 隨機）
const CAT_COOLDOWN = 20 * 3600 * 1000; // 同一類別 20 小時唔重複

let manifest = [];
let loadedAt = 0;
function loadManifest() {
  if (Date.now() - loadedAt < 60000) return manifest;
  loadedAt = Date.now();
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(VOICE_DIR, 'manifest.json'), 'utf8'));
  } catch {
    manifest = [];
  }
  return manifest;
}

export function clipFor(charId, category) {
  const m = loadManifest().find((x) => x.character === charId && x.category === category);
  if (!m) return null;
  const exists = fs.existsSync(path.join(VOICE_DIR, m.file));
  return { ...m, url: exists ? `/media/voice/${m.file}` : null };
}

export function availableCategories(c, st, now = Date.now()) {
  if (!c.voice || !st.settings.voice) return [];
  const jitter = (st.lastVoiceAt % 7200000) - 3600000; // 3–5 小時之間，穩定唔跳
  if (now - (st.lastVoiceAt || 0) < ANY_COOLDOWN + jitter) return [];
  return VOICE_CATEGORIES.filter((k) => now - (st.voiceLastSent[k] || 0) >= CAT_COOLDOWN);
}

export function markSent(st, category, now = Date.now()) {
  st.lastVoiceAt = now;
  st.voiceLastSent[category] = now;
}
