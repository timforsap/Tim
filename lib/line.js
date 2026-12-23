// 主線（純函數）：角色同你之間一條慢慢行嘅線（characters.js 嘅 line）。每段隔幾日、睇熟唔熟；內容由 Claude 按你講過嘅嘢即席寫。
// 只係鋪排到知己；表白照樣要去到曖昧（play.js）。
import { atLeast } from './unlock.js';

const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
export const LINE_GAP = 6 * DAY;
const WAIT = 7 * DAY; // 等你答，唔會追
const ASK = 'play.ask 填問題同 2–3 個短選項，要真係會帶去唔同反應，冇正確答案；泡泡唔好列出選項。';

export function ensureLine(st) {
  st.line ||= { step: 0, at: 0, waiting: false, log: [], choices: [] };
  return st.line;
}

export function lineDue(c, st, ts = Date.now()) {
  if (!c.line) return null;
  const p = ensureLine(st);
  const s = c.line.steps[p.step];
  if (!s || !atLeast(st, s.min) || ts - p.at < (p.waiting ? WAIT : LINE_GAP)) return null;
  const last = p.choices.at(-1);
  const prior = [
    p.log.length ? `之前：${p.log.slice(-4).join(' → ')}。` : '',
    p.waiting ? '上次佢冇答，唔好怪佢，照你自己性格行落去。' : last ? `上次你問「${last.q}」，佢話「${last.label}」，今次要接得返，佢講過嘅真係影響到你。` : '',
  ].join('');
  return {
    key: `line-${p.step}`, kind: 'play', psub: 'line', step: p.step,
    ask: s.ask ? { kind: 'line', ref: `line-${p.step}`, fallback: s.ask } : null,
    seed: `${prior}今次：${s.s}（同你哋傾過嘅嘢或者「你人生已經改變咗嘅事」唔夾，就改到夾。）${s.ask ? ASK : ''}${st.stage === 'crush' || st.stage === 'together' ? '' : '唔好表白。'}1–4 個泡泡，用你自己語言同性格，唔好似讀劇本。play.story 用一句寫低今次實際發生咗咩。`,
  };
}

export function markLine(st, sp, { asked = false, out = null, ts = Date.now() } = {}) {
  const p = ensureLine(st);
  const story = str(out?.play?.story).slice(0, 160);
  if (story) p.log = [...p.log, story].slice(-10);
  p.step = sp.step + 1;
  p.at = ts;
  p.waiting = asked;
  return story ? [{ text: story, category: 'us', importance: 4 }] : [];
}

export function answerLine(st, q, label, ts = Date.now()) {
  const p = ensureLine(st);
  p.choices = [...p.choices, { q, label }].slice(-6);
  p.waiting = false;
  p.at = ts;
}
export const lineCardOpen = (st, ref) => !!st.line?.waiting && ref === `line-${st.line.step - 1}`;

export function lineNotes(c, st) {
  if (!c.line) return '';
  const p = ensureLine(st);
  const say = st.stage === 'crush' || st.stage === 'together' ? c.line.answers[3] : atLeast(st, 70) ? c.line.answers[2] : atLeast(st, 50) ? c.line.answers[1] : c.line.answers[0];
  return `# 你同佢之間嘅主線（唔使成日提）\n${c.line.core}\n- 佢如果問起：${say}${p.log.length ? `\n- 已經發生過：${p.log.join(' → ')}` : ''}`;
}
