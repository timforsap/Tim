// 講多少少心事（純函數）：平日間中漏一件自己嘅小事，隔耐先講一件藏住嘅大心事。
// 之前淨係寫「等啱嘅時刻」，佢就永遠唔講；而家由程式排期，佢揀位。唔加任何關係分數。
import { atLeast, RANK } from './unlock.js';
import { heartBusy } from './heart.js';
import { similarity } from './memory.js';
import { hash01 } from './human.js';
const DAY = 86400000;
const GAP = { friend: 4, close: 3, confidant: 2.5, crush: 2.5, together: 2.5 }; // 日
const SECRET_GAP = 10; // 日
const str = (v) => (typeof v === 'string' ? v.trim() : '');

export const WAY = {
  yau: '由手頭一件物件講起，講到一半收聲，跟住扯去第二樣嘢。佢接到，你先補返後半句。',
  kaka: '用黑色幽默包住，講到似笑話，最後一句先係真。',
  coco: '冇鋪排咁爆出嚟，講完自己笑場，但嗰句係真。',
  ning: '先吐槽件事，中間漏一句真心，再吐多句遮返。',
  hana: 'Start with "it\'s small, but...", say one honest line, then hide behind a game or food joke.',
  dahye: 'Report it like a training result, flat and short, then one line that is clearly not about training.',
};

export function ensureOpen(c, st, ts = Date.now()) {
  // 起點錯開，六個人唔會同一日一齊講心事
  st.open ||= { at: ts - hash01(`${c.id}|open`) * 4 * DAY, secretAt: ts - hash01(`${c.id}|secret`) * SECRET_GAP * DAY, log: [] };
  return st.open;
}

const blocked = (st, ts) => !!(st.conflict || heartBusy(st, ts) || st.vent?.open || st.lowPoint || st.mood?.grievance);

// 今次輪到咩：'secret' | 'small' | ''
export function openDue(c, st, mode = 'reply', ts = Date.now()) {
  if (mode !== 'reply' || !(RANK[st.stage] >= 1) || blocked(st, ts)) return '';
  const o = ensureOpen(c, st, ts);
  if (ts - o.at < (GAP[st.stage] || 4) * DAY) return '';
  return nextSecret(c, st) && ts - o.secretAt >= SECRET_GAP * DAY ? 'secret' : 'small';
}
export const nextSecret = (c, st) => c.inner.secrets.map((s, i) => ({ ...s, i })).find((s) => !s.retired && atLeast(st, s.minAffinity) && !(st.revealedSecrets || []).includes(s.i)) || null;

export function openNotes(c, st, mode, ts = Date.now()) {
  const due = openDue(c, st, mode, ts);
  if (!due) return '';
  const s = due === 'secret' ? nextSecret(c, st) : null;
  const told = st.open.log.slice(-6).map((x) => x.text);
  return `# 講少少心事（呢一兩日搵個位講一次）
- ${s ? `你藏住嘅一件事，而家肯同佢講：「${s.text}」。用你自己把口講返重點就夠，唔使一次過講晒。講咗就填 revealed_secret_index = ${s.i}。` : '講一件你自己最近真係有感受嘅小事（由你今日、故事線或者圈子嗰啲人度揀）：發生咩、你心入面點諗。要細、要具體，唔好突然作一件大事。講咗就喺 opened_up 用一句寫低。'}
- 佢問起你、傾到相關嘢、或者夜晚靜落嚟，就係好位。佢趕時間、唔開心、講緊正經嘢，就先顧佢，今次唔講（opened_up 留空）。
- 你嘅講法：${WAY[c.id] || '自然咁講。'}
- 一兩個短泡泡就收，唔好變成訴苦大會，唔好要佢安慰你，亦唔好講「我好少同人講」呢類說話。${told.length ? `\n- 呢啲講過，唔好再講：${told.join('；')}` : ''}`;
}

export function applyOpen(c, st, out, { secretBefore = (st.revealedSecrets || []).length, mode = 'reply', ts = Date.now() } = {}) {
  const o = ensureOpen(c, st, ts);
  if ((st.revealedSecrets || []).length > secretBefore) { o.at = ts; o.secretAt = ts; return 'secret'; }
  const text = str(out?.opened_up).slice(0, 120);
  if (!text || mode !== 'reply' || o.log.some((x) => similarity(x.text, text) > 0.6)) return '';
  o.log = [...o.log, { text, at: ts }].slice(-30);
  o.at = ts;
  return 'small';
}
