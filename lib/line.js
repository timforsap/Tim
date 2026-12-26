// 主線（純函數）：角色同你之間一條慢慢行嘅線（characters.js 嘅 line）。每段隔幾日、睇熟唔熟；內容由 Claude 按你講過嘅嘢即席寫。
// 只係鋪排到知己；表白照樣要去到曖昧（play.js）。
import { atLeast } from './unlock.js';
import { hkNow } from './time.js';
import { LINES, EPISODES, REVEAL, BEATS } from './stories.js';

const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
export const LINE_GAP = 6 * DAY;
const WAIT = 7 * DAY; // 等你答，唔會追
const ASK = 'play.ask 填問題同 2–3 個短選項，要真係會帶去唔同反應，冇正確答案；泡泡唔好列出選項。';

export const lineOf = (c) => c.line || LINES[c.id] || null;

// 加咗新情節嗰日唔好六個人一齊搵你：每人錯開一日
const stagger = (c) => ({ coco: 0, kaka: 0, hana: 1, ning: 2, dahye: 3, yau: 2 })[c.id] || 0;

export function ensureLine(st) {
  st.line ||= { step: 0, at: 0, waiting: false, log: [], choices: [] };
  return st.line;
}

export function lineDue(c, st, ts = Date.now()) {
  if (!lineOf(c)) return null;
  if (!st.line) ensureLine(st).at = ts - LINE_GAP + stagger(c) * DAY;
  const p = ensureLine(st);
  let s = lineOf(c).steps[p.step];
  // 有關嗰章行緊就等佢完；有咗結果就用新版本
  if (s?.alt && st.chapter?.key === s.alt.after) return null;
  const over = s?.alt && (st.chaptersDone || []).find((x) => x.key === s.alt.after);
  if (over) s = { min: s.min, s: `「${over.title}」已經有結果：${over.outcome}。${s.alt.s}`, ask: s.alt.ask };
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
  if (!lineOf(c)) return '';
  const p = ensureLine(st);
  const say = st.stage === 'crush' || st.stage === 'together' ? lineOf(c).answers[3] : atLeast(st, 70) ? lineOf(c).answers[2] : atLeast(st, 50) ? lineOf(c).answers[1] : lineOf(c).answers[0];
  return `# 你同佢之間嘅主線（唔使成日提）\n${lineOf(c).core}\n- 佢如果問起：${say}${p.log.length ? `\n- 已經發生過：${p.log.join(' → ')}` : ''}`;
}

// ── 小插曲：每個階段一批，靜咗兩日以上先出，出過唔重複 ──────────
const EP_GAP = 4 * DAY;
const EP_FRESH = 8 * DAY; // 嗰個階段嘅出晒：Claude 自己諗新嘅，疏啲
export function episodeDue(c, st, ts = Date.now()) {
  const stage = st.stage || 'new';
  const pool = EPISODES[c.id]?.[stage];
  if (!pool) return null;
  st.eps ||= { at: ts - EP_GAP + stagger(c) * DAY, used: [] };
  const e = st.eps;
  const hk = hkNow(ts);
  if (hk.hour < 11 || hk.hour >= 23 || ts - (st.stageAt || 0) < DAY) return null;
  if (st.playDay && (Date.parse(hk.date) - Date.parse(st.playDay)) / DAY < 2) return null; // 有其他大事就唔迫
  const i = pool.findIndex((_, n) => !e.used.includes(`${stage}-${n}`));
  const rv = REVEAL[c.id];
  const reveal = rv && stage !== 'new' && !e.used.includes(`reveal-${rv.id}`) ? rv : null;
  if (!reveal && ts - e.at < (i < 0 ? EP_FRESH : EP_GAP)) return null;
  const raw = reveal ? reveal.s : i < 0 ? '由你最近嘅生活、圈子或者你哋傾過嘅嘢諗一件新嘅、好笑或者有趣嘅小事，唔可以同之前講過嘅一樣。' : pool[i];
  const ask = raw.startsWith('*');
  return {
    key: `ep-${hk.date}`, kind: 'play', psub: 'episode', ep: reveal ? `reveal-${reveal.id}` : i < 0 ? '' : `${stage}-${i}`,
    ask: ask ? { kind: 'episode', ref: 'episode', optional: true } : null,
    seed: `一件小插曲：${raw.replace(/^\*/, '')}（同而家嘅事實或者你哋傾過嘅嘢唔夾，就改到夾。）當係啱啱發生，講一兩個具體細節，留個位俾佢接、俾佢改變件事點收尾。${ask ? ASK : ''}${stage === 'crush' ? '可以有少少曖昧，但今次唔係表白。' : stage === 'together' ? '' : '唔好表白、唔好暗示鍾意佢。'}1–4 個泡泡，用你自己語言同性格。play.story 用一句寫低發生咗咩。`,
  };
}
export function markEpisode(st, sp, { out = null, ts = Date.now() } = {}) {
  st.eps ||= { at: ts, used: [] };
  st.eps.at = ts;
  if (sp.ep) st.eps.used = [...st.eps.used, sp.ep].slice(-90);
  const story = str(out?.play?.story).slice(0, 160);
  return story ? [{ text: story, category: 'my_life', importance: 2 }] : [];
}

// ── 階段專屬：好朋友一星期一次；曖昧三日一次，跟次序升溫 ──────────
const BEAT_GAP = { close: 7 * DAY, crush: 3 * DAY };
export function beatDue(c, st, ts = Date.now()) {
  const stage = st.stage;
  const list = BEATS[c.id]?.[stage];
  if (!list || (stage === 'crush' && st.friendOnly)) return null;
  const b = (st.beats ||= { at: 0, used: [] });
  const hk = hkNow(ts);
  if (hk.hour < 11 || hk.hour >= 23.5 || ts - (st.stageAt || 0) < 1.5 * DAY || ts - b.at < BEAT_GAP[stage]) return null;
  const i = list.findIndex((_, n) => !b.used.includes(`${stage}-${n}`));
  if (i < 0) return null;
  const [s, question, options] = list[i];
  const fallback = question ? { question, options } : null;
  const mood = stage === 'crush'
    ? '你哋而家係曖昧：兩個都感覺到，但冇人講破。要有心跳、有停頓、有少少逃避，忍住唔好直接講鍾意、唔好表白（表白會喺第二次）。佢退縮就俾空間，唔好迫。'
    : '呢個係你同佢變熟咗嘅證明，自己可能都有啲意外。淨係朋友，唔好表白、唔好暗示鍾意佢。';
  return {
    key: `beat-${hk.date}`, kind: 'play', psub: 'beat', beat: `${stage}-${i}`,
    ask: fallback ? { kind: 'beat', ref: 'beat', fallback } : null,
    seed: `你同佢之間有件小事：${s}（同你哋傾過嘅嘢或者而家嘅事實唔夾，就改到夾；佢未做過嘅嘢唔好當佢做咗。）${mood}1–4 個泡泡，用你自己語言同性格，要具體，唔好似劇本。${fallback ? ASK : '唔使出選擇，留個位俾佢接。'}play.story 用一句寫低發生咗咩。`,
  };
}
export function markBeat(st, sp, { out = null, ts = Date.now() } = {}) {
  const b = (st.beats ||= { at: 0, used: [] });
  b.at = ts;
  b.used = [...new Set([...b.used, sp.beat])];
  const story = str(out?.play?.story).slice(0, 160);
  return story ? [{ text: story, category: 'us', importance: 3 }] : [];
}
