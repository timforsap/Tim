// 語音訊息：經 WaveSpeed 連接器錄，聲檔（base64）存喺你私人嘅資料庫。要聽嗰陣先攞，唔會拖慢開 app。
import { runRaw } from './photogen.js';
import { voiceInput, voicePrice, KEEP } from './lib/say.js';

const MAX_DOC = 240000; // 一份 doc 上限 256 KiB
const urls = new Map(); // 訊息 id -> blob url（只喺今次開住嘅頁面）

const clean = (b64) => String(b64).replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
function toUrl(id, b64) {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([u], { type: 'audio/mpeg' }));
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  urls.set(id, url);
  return url;
}

export const cachedClip = (id) => urls.get(id) || '';

export async function generateVoice(store, c, m) {
  const req = voiceInput(c, m);
  const b64 = clean(await runRaw(req.model, req.input));
  const url = toUrl(m.id, b64); // 唔係聲檔就喺度掟錯
  store.addVoiceCost(voicePrice(req));
  m.voice.dur = Math.max(1, Math.round((b64.length * 0.75) / 8000)); // 64 kbps
  m.voice.status = 'done';
  delete m.voice.error;
  // 存唔到都照聽到，只係下次開要重錄
  m.voice.saved = b64.length < MAX_DOC && await store.saveClip(c.id, m.id, b64, KEEP).catch((e) => (console.warn('[voice]', e), false));
  store.saveMessages(c.id, [m]);
  return url;
}

// 攞返存低咗嘅聲；冇就返空字串
export async function loadClip(store, m) {
  if (urls.has(m.id)) return urls.get(m.id);
  const b64 = m.voice?.saved ? await store.getClip(m.id) : '';
  return b64 ? toUrl(m.id, b64) : '';
}
