// 提示長度控制：每段有上限；成份太長就逐級減（對話泡泡 → 記憶 → 次要段落），重要嘅（性格、拗交、承諾、格式）永遠保留。
const enc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
export const bytesOf = (s) => (enc ? enc.encode(s || '').length : Buffer.byteLength(s || ''));

export const SOFT_BYTES = 110 * 1024; // 目標：超過就開始剪（快啲、慳啲、模型唔會睇漏）
export const HARD_FALLBACK = 250 * 1024;

// 次要段落嘅字數上限（scale 會再縮）
export const SECTION_CAPS = { together: 3000, human: 2500, bond: 4500, people: 2200, journal: 3200 };

// 逐級：對話泡泡數、記憶條數、次要段落縮放
export const STEPS = [
  { window: 120, memories: 64, scale: 1 },
  { window: 96, memories: 56, scale: 1 },
  { window: 72, memories: 48, scale: 1 },
  { window: 56, memories: 40, scale: 0.8 },
  { window: 44, memories: 32, scale: 0.6 },
  { window: 32, memories: 24, scale: 0.45 },
  { window: 24, memories: 16, scale: 0.3 },
];

export function capSection(text, maxChars) {
  if (!text || text.length <= maxChars) return text || '';
  const cut = text.lastIndexOf('\n', maxChars);
  return text.slice(0, cut > maxChars * 0.5 ? cut : maxChars) + '\n…（其餘略）';
}

// build(step) → [{ key, label, text, cap? }]；cap = 呢段可以被剪（用 SECTION_CAPS[key] × scale）
export function fitPrompt(build, { soft = SOFT_BYTES, hard = HARD_FALLBACK } = {}) {
  let last = null;
  for (let i = 0; i < STEPS.length; i++) {
    const step = STEPS[i];
    const parts = build(step).filter((p) => p && p.text);
    for (const p of parts) {
      if (p.cap && SECTION_CAPS[p.key]) {
        const before = p.text.length;
        p.text = capSection(p.text, Math.round(SECTION_CAPS[p.key] * step.scale));
        if (p.text.length < before) p.cut = before - p.text.length;
      }
    }
    const text = parts.map((p) => p.text).join('\n\n');
    const bytes = bytesOf(text);
    last = { text, bytes, step: i, stepInfo: step, soft, hard, sections: parts.map((p) => ({ key: p.key, label: p.label, chars: p.text.length, bytes: bytesOf(p.text), cut: p.cut || 0 })) };
    if (bytes <= soft) return last;
  }
  last.overSoft = true;
  last.overHard = last.bytes > hard;
  return last;
}

export function budgetLabel(info) {
  if (!info) return '';
  const kb = (n) => `${Math.round(n / 1024)} KB`;
  const s = info.stepInfo || STEPS[0];
  const trimmed = info.step > 0 ? `；剪咗：對話 ${STEPS[0].window} → ${s.window} 個泡泡、記憶 ${STEPS[0].memories} → ${s.memories} 條${s.scale < 1 ? `、次要段落縮到 ${Math.round(s.scale * 100)}%` : ''}` : '；冇剪';
  return `提示 ${kb(info.bytes)}（目標 ${kb(info.soft)}）${trimmed}${info.overHard ? '；⚠ 超出上限' : ''}`;
}
