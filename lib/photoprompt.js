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

// 出樣相嘅鏡頭：由程式派，近排用過嘅唔再用。否則模型會照抄定妝照嘅角度、頭位同表情。
const SHOTS = {
  selfie: [
    'high-angle selfie from above, arm stretched up, chin slightly down, eyes looking up at the lens',
    'her head turned well to her left, three-quarter view of the face, eyes looking back to the lens',
    'low-angle selfie from chest height, chin slightly raised, relaxed, background ceiling or sky visible',
    'near-profile view, looking away out of frame at something in the scene, as if she forgot the camera',
    'wide arm-length selfie, she fills only the lower corner of the frame, the place takes up most of the picture',
    'her head turned well to her right, three-quarter view of the face, chin resting on her hand',
    'very close selfie, face partly cropped at the edge of the frame, head tilted, playful expression',
    'phone propped on a surface with a timer, waist-up, body turned sideways, face turned over her shoulder to the lens',
  ],
  mirror: [
    'mirror photo, full body, phone held at chest height, face visible, weight on one leg',
    'mirror photo, body turned sideways to the mirror, looking at the phone screen, waist-up',
    'mirror photo from a diagonal angle, leaning closer to the mirror, head tilted',
    'mirror photo, sitting or crouching, phone held low, looking up into the mirror',
  ],
  candid: [
    'candid from the side, near-profile, she is looking at something else and smiling',
    'taken from across a table at eye level, she leans forward on her elbows, looking straight at the camera',
    'taken from a few steps away, three-quarter body, she turns back over her shoulder mid-step',
    'taken from slightly above while she looks up, caught mid-laugh, eyes almost closed',
    'full body from a distance, she is small in the frame, the place is clearly visible',
    'from a low angle, she looks down toward the camera, hair moving',
  ],
};
// 場景自己寫明咗特別角度（正面、45 度呢類太籠統，側身係姿勢唔係鏡頭，都唔計）
const OWN_ANGLE_RE = /側面|侧面|側臉|侧脸|俯拍|仰拍|低角度|高角度|由上|由下|從上|從下|从上|从下|回頭|回头|背影|全身|遠景|远景|\b(profile|low angle|high angle|from above|from below|over (her|the) shoulder|full[- ]body|wide shot)\b/i;
const MIRROR_RE = /鏡前|镜前|對鏡(?!頭)|对镜(?!头)|鏡\s*(selfie|自拍)|大鏡|大镜|鏡入面|\bmirror\b/i;
const CANDID_RE = /candid|偷拍|幫手影|幫我影|朋友影|同事影|攝影師|摄影师|佢影|他拍|朋友拍/i;
export const isShot = (k) => { const [g, i] = String(k || '').split('-'); return !!SHOTS[g]?.[Number(i)]; };
// recent：最近出樣相用過嘅鏡頭（舊至新）。返回例如 'selfie-3'；場景自己有角度就 'scene'
export function pickShot({ scene = '', showsFace, byUser, flirty }, recent = [], rnd = Math.random) {
  if (!showsFace) return '';
  const g = byUser ? 'candid' : MIRROR_RE.test(scene) ? 'mirror' : CANDID_RE.test(scene) ? 'candid' : 'selfie';
  if (flirty) return 'scene';
  // 佢自己揀角度都唔可以張張都係：最近三張有過就由程式派
  if (g !== 'mirror' && OWN_ANGLE_RE.test(scene) && !recent.slice(-3).includes('scene')) return 'scene';
  const all = SHOTS[g].map((_, i) => `${g}-${i}`);
  const used = recent.filter((k) => all.includes(k)).slice(-Math.ceil(all.length / 2));
  const free = all.filter((k) => !used.includes(k));
  return free[Math.floor(rnd() * free.length)];
}

// 手：場景寫幾個動作，模型就會每個動作畫一隻手。所以講明最多兩隻、得一個動作、邊隻手攞電話。
function handRule({ showsFace, byUser, couple, scene = '', shot = '' }) {
  if (couple) return 'HANDS: each person has at most two hands. Every visible hand clearly belongs to one arm, with five fingers, bending in a natural direction.';
  const timer = shot === 'selfie-7';
  const phone = !showsFace || byUser || timer ? ''
    : MIRROR_RE.test(scene) || shot.startsWith('mirror') ? ' One hand holds the phone, so only ONE other hand is free.'
      : shot.startsWith('selfie') ? ' One arm holds the camera and its hand is outside the frame, so at most ONE hand is visible.' : '';
  return `HANDS AND BODY: she has exactly two arms and two hands in total.${phone} If the scene lists several actions, show only the single main one; the other hand rests naturally, or is hidden or out of frame. Every visible hand connects through a wrist and forearm to her own shoulder, has five fingers, and its palm and thumb face the anatomically correct way. Head, torso and hips turn only as far as a real body can. If a hand would be hard to draw correctly, crop it out.`;
}

export function buildImagePrompt(c, { scene, showsFace, flirty, outfit, byUser, hair, season, couple, shot, redo }, { withRef = false } = {}) {
  const parts = [];
  if (!showsFace) parts.push('IMPORTANT: her face must NOT appear in this photo at all (crop below the chin, shoot from behind, hands only, or the phone covers her face).');
  if (withRef) {
    parts.push(hair
      ? 'Same woman as in the reference image: keep her face, glasses (if any) and signature accessories exactly the same, but her HAIRSTYLE HAS CHANGED (see below). Do NOT copy the reference photo\'s hairstyle, clothing, lanyard, background or pose.'
      : 'Same woman as in the reference image: keep her face, hairstyle, glasses (if any) and signature accessories exactly the same. Do NOT copy the reference photo\'s clothing, lanyard, background or pose: outfit, pose and setting follow the new scene.');
  }
  if (showsFace && shot) {
    const own = !isShot(shot);
    const [g, i] = String(shot).split('-');
    parts.push(`${own ? 'CAMERA: follow the camera angle written in the scene below.' : `CAMERA (overrides any other angle or framing wording below): ${SHOTS[g][Number(i)]}.`}${withRef ? ' The reference image is ONLY for who she is. This must look like a different photo taken on a different day: do NOT reuse its camera angle, head direction, head tilt, crop, gaze or facial expression. Re-draw the same face correctly from the new viewpoint.' : ''} Her expression follows the scene.`);
  }
  if (showsFace) parts.push(c.look); // identity sheet：逐字、放最前
  if (showsFace) parts.push('She is genuinely beautiful and attractive, with features true to her own ethnicity and nationality as described (do not change her ethnicity or make her look mixed or Western).');
  else parts.push(`Photo taken by a ${c.age}-year-old Hong Kong-based young woman of everyday life. No face anywhere in the frame: show the scene, objects, or at most her hands, arms, legs or back. Her vibe for small details (nails, rings, sleeves, hair from behind): ${c.photoStyle.wardrobe}.`);
  parts.push(`Scene: ${scene}.`);
  parts.push(handRule({ showsFace, byUser, couple, scene, shot }));
  if (redo) parts.push('A previous attempt at this photo had a drawing mistake (wrong number of hands, a reversed hand or an impossible pose). Use a simpler pose and a tighter crop with as few hands visible as possible, and check every limb.');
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
    negative: `${c.never}, nudity, explicit content, cleavage close-up, third arm, extra hands, detached hand, backwards or reversed hand, twisted wrist, deformed hands, extra fingers, text, watermark, logo, older woman, middle-aged, phone frame around the picture`,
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
