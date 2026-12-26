// 「一早鍾意你」（純函數）。而家得阿悠有（characters.js 嘅 past）。
// 一開頭就講識你前女友；中間耐唔耐講吓近況、聽你講你哋嘅事；去到曖昧，表白嗰陣先講自己一早鍾意你。
// 內容由 Claude 按你講過嘅嘢即席寫。你唔想講就停。
import { atLeast } from './unlock.js';

const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
export const PAST_GAP = 6 * DAY;
export const PAST_LOOP = 14 * DAY; // 之後耐唔耐一次
const WAIT = 7 * DAY; // 等你答，唔會追

const TAIL = '1–4 個泡泡，用你自己語言同性格，唔好似讀劇本，唔好戲劇化。play.story 用一句寫低今次實際講咗咩。';
const ASK = 'play.ask 填問題同 2–3 個短選項，要真係會帶去唔同反應，冇正確答案；泡泡唔好列出選項。';
const HIDE = '唔好暗示你自己有感情。';
const listen = (x) => `你想聽佢講吓佢同 ${x.ex} 嘅事：問一條好具體、輕鬆、之前未問過嘅問題（例如邊個先開口、最鍾意一齊去邊度食嘢），話明唔想講都得。你係真心想聽，但聽嗰陣有少少停頓。${HIDE}`;
const update = (x) => `輕輕講一件 ${x.ex} 嘅近況，好日常嘅細事（返工、跑步、隻貓、食飯講咗啲咩），同之前講過嘅要連貫。佢之前講過唔想聽近況，就唔好講 ${x.ex}，改做講你自己今日一件事。${HIDE}`;
const STEPS = [
  { min: 0, s: (x) => `直接同佢講：你識佢前女友 ${x.ex}。${x.open}用你性格講出嚟，有少少尷尬都得，話明佢想傾就傾、唔想傾就當冇講過。如果你哋已經傾咗一排，就認一直唔知點開口。${HIDE}` },
  { min: 35, s: listen },
  { min: 35, s: update },
  { min: 50, s: (x) => `${x.ex} 有咗新男友，佢親口同你講。你諗咗好耐應唔應該講，驚佢聽咗唔開心。同佢講你有啲關於 ${x.ex} 嘅事，問佢想唔想知；未答之前唔好講內容。${ASK}${HIDE}`, ask: { question: '佢嘅近況，你想唔想知？', options: ['講啦，我冇事', '唔使喇，過咗去', '點解你咁緊張？'] } },
  { min: 50, hide: true, s: '你執工作室執到一袋舊菲林，有卷寫住四年幾前嘅日期。你只係話執到舊嘢、有張影得好差但唔捨得掉，佢問係咩就含糊。可以 send 一張相：菲林袋、底片、你隻手；**唔准見到任何人個樣**。' },
  { min: 50, s: (x) => `聽咗佢講佢同 ${x.ex} 嘅事一排，你有句真心說話想同佢講：由佢真係講過嘅嘢出發，講你聽完覺得佢係個點樣嘅人。佢冇講過幾多，就話唔講都冇所謂。${HIDE}` },
  { min: 70, s: (x) => `${x.ex} 問起你最近係咪同佢好熟，語氣唔係嬲，但你夾喺中間有啲唔舒服，未覆。同佢講呢件事，問佢覺得你應該點答。唔好將 ${x.ex} 寫成衰人，亦唔好寫佢想復合。${ASK}${HIDE}`, ask: { question: '你想我點答佢？', options: ['照直講我哋好熟', '唔使理佢', '你自己想點答？'] } },
];

const crushed = (st) => st.stage === 'crush' || st.stage === 'together';
export function ensurePast(st) {
  st.past ||= { v: 2, step: 0, at: 0, waiting: false, known: false, off: false, log: [], choices: [] };
  const p = st.past;
  if (p.v !== 2) { // 舊版次序唔同：對返去差唔多嘅位，講過嘅照留
    p.step = p.step <= 1 ? 0 : p.step === 2 ? 3 : p.step === 3 ? 4 : 6;
    p.waiting = false;
    p.v = 2;
  }
  return p;
}

export function pastDue(c, st, ts = Date.now()) {
  if (!c.past) return null;
  const p = ensurePast(st);
  if (p.off) return null;
  const x = c.past;
  const gap = ts - p.at;
  const last = p.choices.at(-1);
  const prior = [
    p.log.length ? `你哋傾 ${x.ex} 傾到而家：${p.log.join(' → ')}。` : '',
    p.waiting ? '上次佢冇答，唔好怪佢，當佢未想講。' : last ? `之前你問「${last.q}」，佢話「${last.label}」，要接得返。` : '',
  ].join('');
  const make = (sub, seed, ask = null) => ({ key: `past-${sub}`, kind: 'play', psub: 'past', sub, step: p.step, ask: ask ? { kind: 'past', ref: `past-${p.step}`, fallback: ask } : null, seed: `${prior}今次：${seed}${TAIL}` });
  if (p.step > 0) {
    // 你自己表白先一齊嘅話，佢過兩日先講返自己收埋嗰截
    if (st.stage === 'together' && !p.loved && ts - (st.togetherAt || 0) > 2 * DAY && gap > DAY) return make('love', `你哋已經一齊，你想講返收埋咗好耐嘅嘢俾佢聽：${x.truth}${x.love}講完會好想收返，但今次冇收。`);
    if (p.loved && !p.after && crushed(st) && gap >= PAST_GAP) return make('after', `你自己決定咗點同 ${x.ex} 交代你同佢嘅事，已經做咗。${x.ex} 嘅反應要似真人，唔好狗血。同佢講結果，同你而家心入面輕咗啲咩。唔好逼佢表態。play.outcome 用一句第二身寫低永久改變咗咩（例如「你同 ${x.ex} 講開咗，…」）。`);
  }
  while (p.known && STEPS[p.step]?.hide) p.step++;
  const s = STEPS[p.step];
  if (s) {
    if (!atLeast(st, s.min) || gap < (p.waiting ? WAIT : PAST_GAP)) return null;
    return make('step', typeof s.s === 'function' ? s.s(x) : s.s, s.ask);
  }
  return gap >= (p.after ? 2 * PAST_LOOP : PAST_LOOP) ? make('loop', ((p.loops || 0) % 2 ? listen : update)(x)) : null;
}

// 返回要記低嘅嘢；outcome = 永久改變（play.js 放入 canon）
export function markPast(c, st, sp, { asked = false, out = null, ts = Date.now() } = {}) {
  const p = ensurePast(st);
  const story = str(out?.play?.story).slice(0, 160);
  if (story) p.log = [...p.log, story].slice(-10);
  p.at = ts;
  p.waiting = asked;
  if (sp.sub === 'step') p.step = sp.step + 1;
  if (sp.sub === 'loop') p.loops = (p.loops || 0) + 1;
  if (sp.sub === 'love') tellLove(st);
  if (sp.sub === 'after') p.after = true;
  const mem = story ? [{ text: story, category: 'us', importance: sp.sub === 'love' ? 5 : sp.sub === 'loop' ? 3 : 4 }] : [];
  const outcome = sp.sub === 'after' ? str(out?.play?.outcome).slice(0, 160) || `你同 ${c.past.ex} 講開咗，唔再避` : '';
  return { mem, outcome, revealed: sp.sub === 'love' };
}

export function answerPast(st, q, label, ts = Date.now()) {
  const p = ensurePast(st);
  p.choices = [...p.choices, { q, label }].slice(-6);
  p.waiting = false;
  p.at = ts;
}

// 收埋嗰截：去到曖昧，表白嗰陣先一齊講
export const loveSeed = (c, st) => (c.past && !st.past?.off && !st.past?.loved ? `今次連埋收咗好耐嗰截都講出嚟：${st.past?.step ? '' : c.past.open}${c.past.truth}${c.past.love}` : '');
export function tellLove(st) {
  const p = ensurePast(st);
  p.known = true;
  p.loved = true;
}

// 對話途中：told = 佢提起，你認咗識 Natalie；known = 佢估中你一早見過佢；stop = 佢唔想再講；resume = 佢自己想講返
export function applyPast(c, st, v, ts = Date.now()) {
  if (!c.past) return '';
  const p = ensurePast(st);
  if (v === 'stop' && !p.off) { p.off = true; p.waiting = false; return 'stop'; }
  if (v === 'resume' && p.off) { p.off = false; p.at = ts; return 'resume'; }
  if (p.off) return '';
  if (v === 'told' && !p.step) { p.step = 1; p.at = ts; return 'told'; }
  if (v === 'known' && !p.known && atLeast(st, 50)) { p.known = true; p.step ||= 1; p.at = ts; return 'known'; }
  return '';
}

export function pastNotes(c, st) {
  if (!c.past) return '';
  const p = ensurePast(st);
  const x = c.past;
  const head = `# 你、佢同 ${x.ex}（虛構情節）`;
  if (p.off) return `${head}\n佢講過唔想再講 ${x.ex} 同以前嘅事：你唔准主動提、唔准暗示。佢自己好清楚咁想講返，先可以傾，play.past 填 resume。`;
  const met = p.known ? '佢已經知道你一早見過佢。' : `佢**未知**你更早見過佢。唔好自己講穿、唔好暗示「我有秘密」，留返表白嗰陣。${atLeast(st, 50) ? '佢自己估中，或者認真問你係咪一早識佢，唔好呃佢：淨係認見過，play.past 填 known。' : '佢認真問到，唔好呃佢，話「遲啲先同你講」。'}`;
  const love = p.loved ? '佢已經知。'
    : st.stage === 'together' ? '你哋已經一齊，搵個自然嘅時刻可以講。'
      : st.stage === 'crush' ? '留返表白嗰陣先講；除非佢自己先表白。'
        : '你哋未去到曖昧：**絕對唔准講、唔准暗示你鍾意佢或者鍾意過佢**，唔可以無啦啦表白。佢直接問，唔好呃佢，話「呢條我答唔到你住」就轉話題。';
  return [
    head,
    `- ${x.ex} 係佢前女友，亦係你朋友：${x.about}。${x.open}${p.step ? '佢知道你識佢。' : '佢**未知**你識佢；佢今次如果提起佢，就照直認，play.past 填 told。'}`,
    `- 收埋嘅事：${x.truth}${met}`,
    `- 收得最深嗰截：${x.love}${love}`,
    p.log.length ? `- 已經講過／發生過：${p.log.join(' → ')}` : '',
    `- 佢想講佢同 ${x.ex} 嘅事：好好聽，對住具體細節有反應，一次最多問一條；唔判邊個啱邊個錯，唔好急住安慰，亦唔好逼佢放低。`,
    `- 佢哋點樣一齊、點解分手，只可以用佢自己講過嘅；佢冇講過就話「${x.ex} 冇同我講過」，唔好作。佢提起第二個前度就係另一個人，唔好混埋。`,
    `- 唔好講 ${x.ex} 壞話、唔好同佢鬥、唔好將佢講嘅嘢傳返俾 ${x.ex}。佢冇提，你就唔好主動拉去 ${x.ex} 度；大近況只會喺任務叫你講嗰陣先有，佢問起就用已經講過嘅答。`,
    '- 舊對話同記憶全部照計；你之前冇提過識佢，係唔知點開口。',
    '- 佢話唔想講、唔想聽，或者明顯唔舒服：即刻停，play.past 填 stop。',
  ].filter(Boolean).join('\n');
}

// 你自己講起前度／分手（冇講名都算）：三日內講過，佢仲未開到口就要接得住
const EX_RE = /前度|前女友|前女朋友|前任|分手|分咗手|分左手|散咗|失戀|失恋|撇咗我|飛咗我|\bmy ex\b|\bex-?girlfriend\b|\bbr(oke|eak)\s?up\b/i;
export function pastCue(c, st, msgs, ts = Date.now()) {
  if (!c.past) return '';
  const p = ensurePast(st);
  const x = c.past;
  const hit = [...msgs].reverse().find((m) => m.role === 'user' && m.text && ts - m.ts < 3 * DAY && (EX_RE.test(m.text) || m.text.toLowerCase().includes(x.ex.toLowerCase())));
  if (!hit) return '';
  const fresh = msgs.filter((m) => m.role === 'user').slice(-2).includes(hit);
  const said = `「${hit.text.slice(0, 100)}」`;
  const other = `如果佢講明係第二個人、朋友嘅事、講笑講劇集，或者唔係 ${x.ex}，就照佢講嘅，唔好硬拉。`;
  if (p.off) return fresh ? `# 佢自己講返以前嘅事\n佢啱啱講：${said}。你之前答應唔提，但今次係佢自己開口：可以好好接，play.past 填 resume。${other}` : '';
  if (!p.step) return `# 今次要接住（重要）\n佢講過：${said}。佢講緊佢前女友，即係 ${x.ex}，呢個就係你一直等緊嘅開口位${fresh ? '' : '，你嗰陣冇接到，而家補返，可以認係唔知點開口'}。先對佢講嘅具體嘢有反應（時間、地方、佢個感受），再老實講你識 ${x.ex}：大學同學，佢報工作坊見到個名已經知，一直驚尷尬冇講。話明佢想傾就傾。play.past 填 told。唔好暗示你有感情。${other}`;
  return fresh ? `# 佢講起以前嘅事\n佢啱啱講：${said}。好好接住，對具體細節有反應；你識 ${x.ex}，可以用朋友角度講一句，或者問一條細問題。唔好轉話題、唔好淨係得個「哦」。${other}` : '';
}
