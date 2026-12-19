// 相片：即時生成，唔預備。identity sheet 逐字放最前，明確 negatives。
// 生成器係可插拔：設定 IMAGE_GEN_URL 就會 POST 去嗰度；冇設定就只存相片描述（UI 顯示「相片描述卡」）。
import fs from 'node:fs';
import path from 'node:path';
import { PHOTO_DIR } from './store.js';

export function buildImagePrompt(c, { scene, showsFace, flirty }) {
  const parts = [];
  parts.push(c.look); // identity sheet：逐字、放最前
  parts.push(`Scene: ${scene}.`);
  parts.push(`Photo style: real smartphone photo taken in Hong Kong, ${c.photoStyle.vibe}; natural skin texture, slightly imperfect casual framing, pretty everyday makeup as described, not a model shoot, no beauty filter, not a documentary snapshot.`);
  parts.push(`Wardrobe reference: ${c.photoStyle.wardrobe}.`);
  if (!showsFace) parts.push('Face is NOT visible: crop below the chin, from behind, hands only, or the phone covers the face; keep her signature details (hair, rings, accessories) consistent.');
  if (flirty) parts.push('Tasteful, fully clothed partial close-up (e.g. lips, neck, collarbone, shoulder, waist or legs within clothing). Suggestive but never nude, never explicit, no cleavage close-up.');
  parts.push(`Age must read clearly as ${c.age} (younger-looking is fine).`);
  return {
    prompt: parts.join('\n'),
    negative: `${c.never}, nudity, explicit content, cleavage close-up, deformed hands, extra fingers, text, watermark, logo, older woman, middle-aged`,
  };
}

export async function generatePhoto(promptObj, photoId) {
  const url = process.env.IMAGE_GEN_URL;
  if (!url) return null;
  const headers = { 'content-type': 'application/json' };
  if (process.env.IMAGE_GEN_TOKEN) headers.authorization = `Bearer ${process.env.IMAGE_GEN_TOKEN}`;
  const r = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ prompt: promptObj.prompt, negative_prompt: promptObj.negative, width: 768, height: 1024 }),
  });
  if (!r.ok) throw new Error(`image gen HTTP ${r.status}`);
  const type = r.headers.get('content-type') || '';
  let buf;
  if (type.startsWith('image/')) {
    buf = Buffer.from(await r.arrayBuffer());
  } else {
    const j = await r.json();
    const b64 = j.b64 || j.image || j.b64_json || j.images?.[0] || j.data?.[0]?.b64_json; // images[]：Stable Diffusion WebUI（A1111／Forge）
    if (b64) buf = Buffer.from(String(b64).replace(/^data:image\/\w+;base64,/, ''), 'base64');
    else if (j.url || j.data?.[0]?.url) {
      const r2 = await fetch(j.url || j.data[0].url);
      buf = Buffer.from(await r2.arrayBuffer());
    }
  }
  if (!buf) throw new Error('image gen: no image in response');
  const file = `${photoId}.png`;
  fs.writeFileSync(path.join(PHOTO_DIR, file), buf);
  return `/media/photos/${file}`;
}
