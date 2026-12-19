// 相片：即時生成，唔預備。identity sheet 逐字放最前，明確 negatives。
// 生成器（揀其一）：
//   1. WaveSpeed：設定 WAVESPEED_API_KEY。有「定妝照」就用 edit 模型跟住張臉畫，冇就用文字生圖。
//   2. 自訂 endpoint：設定 IMAGE_GEN_URL（例如本地 Stable Diffusion WebUI）。
//   都冇：只存相片描述（UI 顯示「相片描述卡」）。
import fs from 'node:fs';
import path from 'node:path';
import { PHOTO_DIR, DATA_DIR } from './store.js';

export const REF_DIR = path.join(DATA_DIR, 'refs'); // refs/<id>.jpg = 揀好嘅定妝照；refs/candidates/<id>-n.jpg = 候選
const WS_BASE = 'https://api.wavespeed.ai/api/v3';
// WaveSpeed 模型次序：第一個失敗（出錯、拒絕、逾時）就試下一個。可以用 WAVESPEED_MODELS（逗號分隔）改。
const GPT = { aspect_ratio: '3:4', resolution: '1k', output_format: 'jpeg' };
const MODEL_INFO = {
  'openai/gpt-image-2.6-flare': { t2i: 'openai/gpt-image-2.6-flare/text-to-image', edit: 'openai/gpt-image-2.6-flare/edit', params: GPT },
  'openai/gpt-image-2.5-flare': { t2i: 'openai/gpt-image-2.5-flare/text-to-image', edit: 'openai/gpt-image-2.5-flare/edit', params: GPT },
  'openai/gpt-image-2': { t2i: 'openai/gpt-image-2/text-to-image', edit: 'openai/gpt-image-2/edit', params: GPT },
  'bytedance/seedream-v5.5': { t2i: 'bytedance/seedream-v5.5', edit: 'bytedance/seedream-v5.5/edit', params: { aspect_ratio: '3:4', resolution: '1.5k', output_format: 'jpeg' } },
};
const DEFAULT_CHAIN = Object.keys(MODEL_INFO);
const modelChain = () =>
  (process.env.WAVESPEED_MODELS ? process.env.WAVESPEED_MODELS.split(',').map((x) => x.trim()).filter(Boolean) : DEFAULT_CHAIN).map(
    (name) => MODEL_INFO[name] || { t2i: `${name}/text-to-image`, edit: `${name}/edit`, params: { aspect_ratio: '3:4' } },
  );

export const imageGenEnabled = () => !!(process.env.WAVESPEED_API_KEY || process.env.IMAGE_GEN_URL);
export const refPath = (charId) => path.join(REF_DIR, `${charId}.jpg`);
export const hasRef = (charId) => fs.existsSync(refPath(charId));

export function buildImagePrompt(c, { scene, showsFace, flirty }, { withRef = false } = {}) {
  const parts = [];
  if (!showsFace) parts.push('IMPORTANT: her face must NOT appear in this photo at all (crop below the chin, shoot from behind, hands only, or the phone covers her face).');
  if (withRef) {
    parts.push('Same woman as in the reference image: keep her face, hairstyle, glasses (if any) and signature accessories exactly the same. Do NOT copy the reference photo\'s clothing, lanyard, background or pose: outfit, pose and setting follow the new scene.');
  }
  if (showsFace) parts.push(c.look); // identity sheet：逐字、放最前
  else parts.push(`Photo taken by a ${c.age}-year-old Hong Kong-based young woman of everyday life. No face anywhere in the frame: show the scene, objects, or at most her hands, arms, legs or back. Her vibe for small details (nails, rings, sleeves, hair from behind): ${c.photoStyle.wardrobe}.`);
  parts.push(`Scene: ${scene}.`);
  parts.push(`Photo style: real smartphone photo taken in Hong Kong, ${c.photoStyle.vibe}; natural skin texture, slightly imperfect casual framing, pretty everyday makeup as described, not a model shoot, no beauty filter, not a documentary snapshot. The image IS the photo itself: do not show a phone frame, phone screen or camera UI around it.`);
  parts.push(`Wardrobe reference: ${c.photoStyle.wardrobe}.`);
  if (flirty) parts.push('Tasteful, fully clothed partial close-up (e.g. lips, neck, collarbone, shoulder, waist or legs within clothing). Suggestive but never nude, never explicit, no cleavage close-up.');
  if (showsFace) parts.push(`Age must read clearly as ${c.age} (younger-looking is fine).`);
  return {
    prompt: parts.join('\n'),
    negative: `${c.never}, nudity, explicit content, cleavage close-up, deformed hands, extra fingers, text, watermark, logo, older woman, middle-aged, phone frame around the picture`,
  };
}

// 定妝照：清楚嘅日常大頭 selfie，用嚟做之後所有相嘅參考
export function refPrompt(c) {
  return buildImagePrompt(c, {
    scene: 'clear, well-lit casual selfie, head and shoulders, looking at the camera with a natural relaxed expression, plain light wall behind her at home, wearing a plain solid-colour top with no logos, no lanyard, no badge',
    showsFace: true,
    flirty: false,
  });
}

// ── WaveSpeed ──────────────────────────────────────────
async function wavespeed(model, body) {
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${process.env.WAVESPEED_API_KEY}` };
  const r = await fetch(`${WS_BASE}/${model}`, { method: 'POST', headers, body: JSON.stringify({ ...body, enable_sync_mode: true, enable_base64_output: true }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.code && j.code !== 200 && j.code !== 5004)) throw new Error(`HTTP ${r.status}: ${j.message || ''}`);
  let d = j.data || {};
  // 同步等唔切：轉做輪詢（最多 3 分鐘）
  const until = Date.now() + 180000;
  while (d.status !== 'completed') {
    if (['failed', 'cancelled', 'timeout', 'deleted'].includes(d.status)) throw new Error(`${d.status}: ${d.error || ''}`);
    if (!d.id || Date.now() > until) throw new Error('等太耐');
    await new Promise((res) => setTimeout(res, 3000));
    const p = await fetch(`${WS_BASE}/predictions/${d.id}/result`, { headers });
    d = (await p.json().catch(() => ({}))).data || {};
  }
  const out = d.outputs?.[0];
  if (!out) throw new Error('冇圖');
  if (/^https?:\/\//.test(out)) return Buffer.from(await (await fetch(out)).arrayBuffer());
  return Buffer.from(out, 'base64');
}

// 按次序試每個模型；ref = 定妝照 data URI（冇就文字生圖）
async function wavespeedChain(prompt, ref) {
  const errors = [];
  for (const m of modelChain()) {
    const model = ref ? m.edit : m.t2i;
    try {
      const buf = await wavespeed(model, { ...m.params, prompt, ...(ref ? { images: [ref] } : {}) });
      if (errors.length) console.warn(`[photo] 用咗後備模型 ${model}（之前：${errors.join('；')}）`);
      return buf;
    } catch (e) {
      errors.push(`${model} → ${e.message}`);
    }
  }
  throw new Error(`WaveSpeed 全部模型都失敗：${errors.join('；')}`);
}

function wsPrompt(p) {
  return `${p.prompt}\nAvoid: ${p.negative}`; // 呢啲模型冇 negative_prompt 欄位
}

// ── 自訂 endpoint ───────────────────────────────────────
async function customEndpoint(p) {
  const headers = { 'content-type': 'application/json' };
  if (process.env.IMAGE_GEN_TOKEN) headers.authorization = `Bearer ${process.env.IMAGE_GEN_TOKEN}`;
  const r = await fetch(process.env.IMAGE_GEN_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ prompt: p.prompt, negative_prompt: p.negative, width: 768, height: 1024 }),
  });
  if (!r.ok) throw new Error(`image gen HTTP ${r.status}`);
  const type = r.headers.get('content-type') || '';
  if (type.startsWith('image/')) return Buffer.from(await r.arrayBuffer());
  const j = await r.json();
  const b64 = j.b64 || j.image || j.b64_json || j.images?.[0] || j.data?.[0]?.b64_json; // images[]：Stable Diffusion WebUI（A1111／Forge）
  if (b64) return Buffer.from(String(b64).replace(/^data:image\/\w+;base64,/, ''), 'base64');
  if (j.url || j.data?.[0]?.url) return Buffer.from(await (await fetch(j.url || j.data[0].url)).arrayBuffer());
  throw new Error('image gen: no image in response');
}

// 生成角色嘅相：有定妝照就跟住佢畫
export async function generatePhoto(c, photo, photoId) {
  let buf;
  if (process.env.WAVESPEED_API_KEY) {
    const withRef = hasRef(c.id) && photo.showsFace; // 唔出樣嘅相唔帶參考，否則模型會畫埋張臉
    const p = buildImagePrompt(c, photo, { withRef });
    if (withRef) {
      const ref = `data:image/jpeg;base64,${fs.readFileSync(refPath(c.id)).toString('base64')}`;
      buf = await wavespeedChain(wsPrompt(p), ref);
    } else buf = await wavespeedChain(wsPrompt(p));
  } else if (process.env.IMAGE_GEN_URL) {
    buf = await customEndpoint(buildImagePrompt(c, photo));
  } else return null;
  const file = `${photoId}.jpg`;
  fs.writeFileSync(path.join(PHOTO_DIR, file), buf);
  return `/media/photos/${file}`;
}

// ── 定妝照：生候選、揀一張 ─────────────────────────────────
export async function generateRefCandidates(c, n = 4) {
  if (!process.env.WAVESPEED_API_KEY) throw new Error('定妝照要用 WaveSpeed（設定 WAVESPEED_API_KEY）');
  const dir = path.join(REF_DIR, 'candidates');
  fs.mkdirSync(dir, { recursive: true });
  const p = refPrompt(c);
  const stamp = Date.now();
  const results = await Promise.allSettled(Array.from({ length: n }, () => wavespeedChain(wsPrompt(p))));
  const files = [];
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled') return console.error('[ref]', r.reason?.message);
    const f = `${c.id}-${stamp}-${i}.jpg`;
    fs.writeFileSync(path.join(dir, f), r.value);
    files.push(f);
  });
  if (!files.length) throw new Error(results.find((r) => r.status === 'rejected')?.reason?.message || '生唔到');
  return files;
}

export function listRefCandidates(charId) {
  const dir = path.join(REF_DIR, 'candidates');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.startsWith(`${charId}-`) && f.endsWith('.jpg')).sort().reverse().slice(0, 12);
}

export function pickRef(charId, file) {
  const src = path.join(REF_DIR, 'candidates', path.basename(file));
  if (!path.basename(file).startsWith(`${charId}-`) || !fs.existsSync(src)) throw new Error('冇呢張候選相');
  fs.mkdirSync(REF_DIR, { recursive: true });
  fs.copyFileSync(src, refPath(charId));
}
