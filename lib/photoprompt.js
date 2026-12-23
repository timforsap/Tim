// 相片 prompt 同模型次序：server 版（lib/photos.js）同 claude.ai 版（artifact/photogen.js）共用，唔好用 Node API。
// WaveSpeed 模型次序（預設 GPT 2.5 Flare 先）：第一個失敗（出錯、拒絕、逾時）就試下一個。可以用 WAVESPEED_MODELS（逗號分隔）改。
const GPT = { aspect_ratio: '3:4', resolution: '1k', output_format: 'jpeg' };
// price：每張估計（US$，WaveSpeed get_price，2026-12）
export const MODEL_INFO = {
  'openai/gpt-image-2.5-flare': { t2i: 'openai/gpt-image-2.5-flare/text-to-image', edit: 'openai/gpt-image-2.5-flare/edit', params: GPT, price: { t2i: 0.024, edit: 0.039 } },
  'openai/gpt-image-2.6-flare': { t2i: 'openai/gpt-image-2.6-flare/text-to-image', edit: 'openai/gpt-image-2.6-flare/edit', params: GPT, price: { t2i: 0.045, edit: 0.0585 } },
  'openai/gpt-image-2': { t2i: 'openai/gpt-image-2/text-to-image', edit: 'openai/gpt-image-2/edit', params: GPT, price: { t2i: 0.057, edit: 0.0665 } },
  'bytedance/seedream-v5.5': { t2i: 'bytedance/seedream-v5.5', edit: 'bytedance/seedream-v5.5/edit', params: { aspect_ratio: '3:4', resolution: '1.5k', output_format: 'jpeg' }, price: { t2i: 0.019, edit: 0.0266 } },
};
export const DEFAULT_CHAIN = Object.keys(MODEL_INFO);

export function buildImagePrompt(c, { scene, showsFace, flirty, outfit, byUser, hair, season, couple }, { withRef = false } = {}) {
  const parts = [];
  if (!showsFace) parts.push('IMPORTANT: her face must NOT appear in this photo at all (crop below the chin, shoot from behind, hands only, or the phone covers her face).');
  if (withRef) {
    parts.push(hair
      ? 'Same woman as in the reference image: keep her face, glasses (if any) and signature accessories exactly the same, but her HAIRSTYLE HAS CHANGED (see below). Do NOT copy the reference photo\'s hairstyle, clothing, lanyard, background or pose.'
      : 'Same woman as in the reference image: keep her face, hairstyle, glasses (if any) and signature accessories exactly the same. Do NOT copy the reference photo\'s clothing, lanyard, background or pose: outfit, pose and setting follow the new scene.');
  }
  if (showsFace) parts.push(c.look); // identity sheet：逐字、放最前
  if (showsFace) parts.push('She is genuinely beautiful and attractive, with features true to her own ethnicity and nationality as described (do not change her ethnicity or make her look mixed or Western).');
  else parts.push(`Photo taken by a ${c.age}-year-old Hong Kong-based young woman of everyday life. No face anywhere in the frame: show the scene, objects, or at most her hands, arms, legs or back. Her vibe for small details (nails, rings, sleeves, hair from behind): ${c.photoStyle.wardrobe}.`);
  parts.push(`Scene: ${scene}.`);
  if (couple) parts.push('This is a couple photo of two adults, but NOBODY\'s face is visible. Hint at the second person only through hands holding, two drinks, two shadows, two pairs of shoes or a sleeve. The second person is gender-neutral and never shown above the elbow; no head, no reflection of a face. Warm, tasteful, fully clothed.');
  if (hair && showsFace) parts.push(`Her current hairstyle (overrides any hairstyle described above): ${hair}.`);
  if (season) parts.push(`Season: ${season}; clothes fit the season unless the scene says otherwise.`);
  if (byUser) parts.push('Candid photo of her taken by the person she is on a date with, using their phone from a short distance: she is the subject (laughing, glancing at the camera, or caught off guard). NOT a selfie: no arm holding a phone, no mirror.');
  if (outfit) parts.push(`She is wearing exactly this outfit: ${outfit}.`);
  parts.push(`Photo style: real smartphone photo taken in Hong Kong, ${c.photoStyle.vibe}; flattering soft light and a flattering angle, like the best photo on her phone; clear healthy skin with subtle natural texture, casual framing, pretty everyday makeup as described. She looks genuinely beautiful but like a real person: not a studio model shoot, no plastic AI airbrushing, no heavy filter. The image IS the photo itself: do not show a phone frame, phone screen or camera UI around it.`);
  parts.push(`Wardrobe reference: ${c.photoStyle.wardrobe}.`);
  if (flirty) parts.push('Tasteful, fully clothed partial close-up (e.g. lips, neck, collarbone, shoulder, waist or legs within clothing). Suggestive but never nude, never explicit, no cleavage close-up.');
  if (showsFace) parts.push(`Age must read clearly as ${c.age} (younger-looking is fine).`);
  return {
    prompt: parts.join('\n'),
    negative: `${c.never}, nudity, explicit content, cleavage close-up, deformed hands, extra fingers, text, watermark, logo, older woman, middle-aged, phone frame around the picture`,
  };
}

// 定妝照：清楚見到樣、但每個角色有自己嘅場景同表情；四張候選用唔同角度，唔會個個一樣
const REF_LOOK = {
  yau: { place: 'in the corner of her small leather workshop, warm window light, blurred tools and leather pieces behind her', mood: 'a warm, slightly amused half-smile as if she just heard a bad joke and is trying not to laugh, soft kind eyes' },
  kaka: { place: 'outdoors at a harbourfront park after a run, bright daylight, city blurred behind', mood: 'a big bright genuine smile with her dimple showing' },
  coco: { place: 'behind a small cozy bar counter, warm lights and bottles softly blurred behind, phone flash on', mood: 'a bold, cheeky grin' },
  ning: { place: 'by the window of a bright café, daylight, street blurred behind', mood: 'a lively cheerful laugh showing her little snaggletooth' },
  hana: { place: 'at her cosy desk at night, warm desk lamp, small figures and a game controller blurred behind', mood: 'a gentle, slightly shy smile' },
  dahye: { place: 'at an outdoor swimming pool or seaside in bright sunshine, water sparkling behind', mood: 'a confident, charismatic smile' },
};
const REF_ANGLES = [
  'shot from a slight three-quarter angle from her left, eye level',
  'phone held a little above eye level, head slightly tilted',
  'straight-on at eye level, shoulders turned a little to the side',
  'three-quarter angle from her right, glancing back at the camera',
];
export function refPrompt(c, i = 0) {
  const l = REF_LOOK[c.id] || { place: 'at home, soft daylight', mood: 'a natural relaxed expression' };
  return buildImagePrompt(c, {
    scene: `casual selfie, head and shoulders, her whole face clearly visible and in focus, ${REF_ANGLES[i % REF_ANGLES.length]}, ${l.mood}, ${l.place}; wearing a simple top in her own style with no logos, no lanyard, no badge`,
    showsFace: true,
    flirty: false,
  });
}

// 呢啲模型冇 negative_prompt 欄位
export const promptWithAvoid = (p) => `${p.prompt}\nAvoid: ${p.negative}`;

// 某個模型 ID 每張大約幾錢（US$）
export function modelPrice(model) {
  for (const m of Object.values(MODEL_INFO)) {
    if (m.t2i === model) return m.price?.t2i ?? 0.05;
    if (m.edit === model) return m.price?.edit ?? 0.06;
  }
  return 0.05;
}
