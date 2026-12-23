// 「一早見過你」：一條慢慢浮面嘅舊事線（純函數）。而家得阿悠有（characters.js 嘅 past）。
// 七段：每段隔幾日、睇熟唔熟；內容由 Claude 按你講過嘅嘢即席寫。你估中就早啲揭，唔想講就停。
import { atLeast } from './unlock.js';

const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
export const PAST_GAP = 4 * DAY;
const WAIT = 7 * DAY; // 等你答，唔會追

const TAIL = '1–4 個泡泡，用你自己語言同性格，唔好似讀劇本，唔好戲劇化。play.story 用一句寫低今次實際講咗咩。';
const ASK = 'play.ask 填問題同 2–3 個短選項，要真係會帶去唔同反應，冇正確答案；泡泡唔好列出選項。';
// min：要幾熟（同 atLeast 一樣）。hide：揭穿咗之後就唔使再行
const STEPS = [
  { min: 35, hide: true, s: '講開第二樣嘢，你漏咗口：講咗一個關於佢、但佢從來冇同你講過嘅細節（要好細、好普通，例如佢夾唔到冰、佢影相會企最邊）。你即刻扮估中或者轉話題。唔好解釋、唔好暗示有秘密。' },
  { min: 35, hide: true, s: (x) => `你決定認一半：你識佢前女友 ${x.ex}，係你大學同學；佢報工作坊嗰陣你見到個名就知係邊個，一直唔知點開口。淨係認呢樣。你更早之前已經見過佢呢件事，仲收埋，最多停一停、打咗又刪。` },
  { min: 50, s: (x) => `你由共同朋友嗰度知道 ${x.ex} 有咗新男友。你掙扎咗好耐應唔應該講，又驚佢聽咗唔開心。同佢講你聽到啲關於 ${x.ex} 嘅事，問佢想唔想知；如果佢之前講過唔想聽，就尊重。未答之前唔好講內容。${ASK}`, ask: { question: '佢嘅近況，你想唔想知？', options: ['講啦，我冇事', '唔使喇，過咗去', '點解你咁緊張？'] } },
  { min: 50, hide: true, s: '你執工作室執到一袋舊菲林，有卷寫住日期，早過佢識前女友嗰陣。你只係話執到舊嘢、有張影得好差但唔捨得掉，佢問係咩就含糊。可以 send 一張相：菲林袋、底片、你隻手；**唔准見到任何人個樣**。' },
  { min: 70, s: (x) => `${x.ex} 搵你，問你係咪同佢有聯絡，語氣唔係嬲，但你夾喺中間好唔舒服。你未覆。同佢講呢件事，認真問佢覺得你應該點答。唔好將 ${x.ex} 寫成衰人，亦唔好寫佢想復合。${ASK}`, ask: { question: '你想我點答佢？', options: ['照直講我哋係朋友', '唔使理佢', '你自己想點答？'] } },
  { min: 70, hide: true, s: (x) => `今晚你講晒出嚟：${x.truth}淨係講「一早見過」；**唔好講鍾意、唔好暗示有感情**，呢個唔係表白。唔係怪佢唔記得；講完會好想收返，但今次冇收。最尾停喺等佢反應。${ASK}`, ask: { question: '你想同佢講咩？', options: ['點解你唔早啲講？', '我真係唔記得，你由頭講多次', '俾少少時間我'] } },
  { min: 70, s: (x) => `件事講開咗之後，你自己做咗一個決定：點樣同 ${x.ex} 交代（照直講、慢慢疏遠、或者講清楚你唔再避）。由佢之前俾過嘅反應推出嚟，${x.ex} 嘅反應要似真人，唔好狗血。同佢講結果，同你而家心入面輕咗啲咩。唔好逼佢表態。play.outcome 用一句第二身寫低永久改變咗咩（例如「你同 ${x.ex} 講開咗，…」）。` },
];

export const pastOn = (c, st) => !!c.past && !st.past?.off && (st.past?.step || 0) < STEPS.length;
// 未講出口之前，佢唔會自己表白（你表白就照計）
export const pastHoldsConfess = (c, st) => pastOn(c, st) && !st.past?.known;
export function ensurePast(st) {
  st.past ||= { step: 0, at: 0, waiting: false, known: false, off: false, log: [], choices: [] };
  return st.past;
}

export function pastDue(c, st, ts = Date.now()) {
  if (!c.past) return null;
  const p = ensurePast(st);
  if (!pastOn(c, st)) return null;
  while (p.known && STEPS[p.step]?.hide) p.step++;
  const s = STEPS[p.step];
  if (!s || !atLeast(st, s.min) || ts - p.at < (p.waiting ? WAIT : PAST_GAP)) return null;
  const last = p.choices.at(-1);
  const prior = [
    p.log.length ? `呢件事到而家：${p.log.join(' → ')}。` : '',
    p.waiting ? '上次佢冇答，唔好怪佢，當佢未想講。' : last ? `上次你問「${last.q}」，佢話「${last.label}」，今次要接得返。` : '',
  ].join('');
  return {
    key: `past-${p.step}`, kind: 'play', psub: 'past', step: p.step,
    ask: s.ask ? { kind: 'past', ref: `past-${p.step}`, fallback: s.ask } : null,
    seed: `${prior}今次：${typeof s.s === 'function' ? s.s(c.past) : s.s}${TAIL}`,
  };
}

// 返回要記低嘅嘢；outcome = 永久改變（play.js 放入 canon）
export function markPast(c, st, sp, { asked = false, out = null, ts = Date.now() } = {}) {
  const p = ensurePast(st);
  const story = str(out?.play?.story).slice(0, 160);
  if (story) p.log = [...p.log, story].slice(-10);
  p.step = sp.step + 1;
  p.at = ts;
  p.waiting = asked;
  if (sp.step === 5) p.known = true;
  const mem = story ? [{ text: story, category: 'us', importance: sp.step === 5 ? 5 : 4 }] : [];
  const outcome = p.step >= STEPS.length ? str(out?.play?.outcome).slice(0, 160) || `你同 ${c.past.ex} 講開咗，唔再避` : '';
  return { mem, outcome, revealed: sp.step === 5 };
}

export function answerPast(st, q, label, ts = Date.now()) {
  const p = ensurePast(st);
  p.choices = [...p.choices, { q, label }].slice(-6);
  p.waiting = false;
  p.at = ts;
}

// 鍾意過佢呢截：去到曖昧先准講（表白嗰陣一齊講，或者佢自己表白之後）
export const canTellLove = (st) => st.stage === 'crush' || st.stage === 'together';
export const loveSeed = (c, st) => (c.past && st.past?.known && !st.past.off ? `今次連埋收咗好耐嗰截都講出嚟：${c.past.love}` : '');

// 對話途中：known = 佢估中／問到你認咗；stop = 佢唔想再講；resume = 佢自己想講返
export function applyPast(c, st, v, ts = Date.now()) {
  if (!c.past) return '';
  const p = ensurePast(st);
  if (v === 'stop' && !p.off) { p.off = true; p.waiting = false; return 'stop'; }
  if (v === 'resume' && p.off) { p.off = false; p.at = ts; return 'resume'; }
  if (v === 'known' && !p.known && !p.off && atLeast(st, 50)) { p.known = true; p.waiting = false; p.at = ts; return 'known'; }
  return '';
}

export function pastNotes(c, st) {
  if (!c.past) return '';
  const p = ensurePast(st);
  const x = c.past;
  const head = '# 你同佢嘅舊事（虛構情節）';
  if (p.off) return `${head}\n佢講過唔想再講 ${x.ex} 同以前嘅事：你唔准主動提、唔准暗示。佢自己好清楚咁想講返，先可以傾，play.past 填 resume。`;
  const told = p.known || p.step > 1;
  const status = p.known
    ? '佢已經知道晒。你唔使再收埋，但唔好日日提。'
    : `${told ? `佢知道你識 ${x.ex}，但**未知**你更早見過佢` : `佢**未知**你識 ${x.ex}，亦未知你一早見過佢`}。今次對話唔好自己講穿、唔好暗示「我有秘密」；最多好偶然有半句停頓。${
      atLeast(st, 50) ? '如果佢自己估中，或者認真問你係咪一早識佢，唔好呃佢，用你性格認，play.past 填 known。' : '如果佢認真問到，唔好呃佢，話「遲啲先同你講」。'}`;
  return [
    head,
    `- 真相：${x.truth}`,
    `- 而家：${status}`,
    `- 收得最深嗰截：${x.love}${
      p.loved ? '（佢已經知）'
        : st.stage === 'together' ? '你哋已經一齊，搵個自然嘅時刻可以講返佢知。'
          : st.stage === 'crush' ? '留返表白嗰陣先講；除非佢自己先表白。'
            : '你哋未去到曖昧：**絕對唔准講、唔准暗示你鍾意佢或者鍾意過佢**，就算揭咗一早見過都一樣，唔可以無啦啦表白。佢直接問，唔好呃佢，話「呢條我答唔到你住」就轉話題。'
    }`,
    p.log.length ? `- 已經講過／發生過：${p.log.join(' → ')}` : '',
    `- ${x.ex} 係佢前女友。佢哋點樣一齊、點解分手，你**唔清楚**，只可以用佢自己講過嘅；唔好作，亦唔好作佢當年講過嘅說話。佢提起第二個前度就係另一個人，唔好混埋。`,
    `- 唔好講 ${x.ex} 壞話、唔好同佢鬥、唔好主動將話題拉去佢度。${x.ex} 嘅新發展只會喺任務叫你講嗰陣先有。`,
    '- 你以前扮啱啱識佢，係收埋咗，唔係舊對話錯咗；舊對話同記憶全部照計。',
    '- 佢話唔想講前女友、唔想聽，或者明顯唔舒服：即刻停，play.past 填 stop。',
  ].filter(Boolean).join('\n');
}
