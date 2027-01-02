// 佢想知你多啲（純函數）：隔一兩日問一條真係關於你嘅問題，由佢自己諗。
// 唔係題庫、唔追問、唔扣分；「了解」照舊由你答得幾真決定，呢度唔加分。
import { heartBusy } from './heart.js';
import { similarity } from './memory.js';
import { hash01 } from './human.js';
import { effectiveStatus, freshHint } from './extras.js';
import { stealOn } from './steal.js';
import { openDue } from './open.js';

const DAY = 86400000;
export const GAP = 1.5; // 日
const SHY = 3; // 上條佢避開咗：隔耐啲先再問
const WAIT = 1.5; // 問咗幾耐冇答就當算數（日）
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// how：點樣問；eye：佢天生會留意你邊啲位
export const WAY = {
  yau: { how: '好似順口噏咁問，問完扮做嘢，唔望佢。', eye: '佢留住唔捨得掉嘅嘢、細個嘅樣、點解會鍾意一樣嘢' },
  kaka: { how: '先寸一句，再用把平淡嘅聲問一條好準嘅。', eye: '佢攰嗰陣點頂、有事會搵邊個、平時點照顧自己' },
  coco: { how: '突然爆一條出嚟，可以癲少少，但你真係想知。', eye: '佢做過最癲嘅事、後悔冇做嘅事、唔使做乖仔會點' },
  ning: { how: '用審犯咁嘅語氣吐槽住問，其實好想知。', eye: '佢講笑帶過嘅位、細個嘅糗事、佢屋企同佢點樣大' },
  hana: { how: 'Ask softly, and say once that it\'s okay to skip it. Small and specific, never a survey.', eye: 'small things that comfort him, food from childhood, what he was like at school' },
  dahye: { how: 'One direct question, no warm-up, then act like it was nothing.', eye: 'what he was like when younger, what he quit, what he is secretly proud of' },
};
// 淨係範圍，問題要自己諗；每次畀三個，輪住嚟
const AREAS = ['細個係點嘅人', '屋企人同佢點相處', '點解會行呢一行', '佢驚啲咩', '佢最自豪但冇同人講過嘅事', '一個影響過佢嘅人', '佢放工之後真正嘅樣', '佢改唔到嘅習慣', '一件佢仲記得嘅小事', '佢想幾年後點過', '佢點樣先會安心', '佢鍾意一樣嘢嘅由來'];
const DEPTH = { new: '輕啲：喜好、習慣、細個趣事，唔好一嚟就問心底嘢。', friend: '可以問佢嘅過去、點解、點諗，唔使太重。', close: '可以問真啲：佢驚咩、撐唔住嗰陣點、有咩未同人講過。' };

export function ensureCurious(c, st, ts = Date.now()) {
  st.curious ||= { at: ts - hash01(`${c.id}|curious`) * GAP * DAY, log: [] }; // 起點錯開
  return st.curious;
}
// 問咗、佢未答嗰條
export const openAsk = (st, ts = Date.now()) => {
  const x = st.curious?.log.at(-1);
  return x && !x.a && !x.pass && ts - x.at < WAIT * DAY ? x : null;
};

export function curiousDue(c, st, user, { mode = 'reply', busy = false, ts = Date.now() } = {}) {
  if (mode !== 'reply' || busy || openAsk(st, ts)) return false;
  if (st.conflict || heartBusy(st, ts) || st.vent?.open || st.lowPoint || st.mood?.grievance || stealOn(st, ts)) return false;
  const s = effectiveStatus(user || {}, ts);
  const free = s === 'normal' ? freshHint(st, ts)?.status || 'off' : s;
  if (free !== 'off') return false; // 開會、on-call、OT、病咗：唔問
  const q = ensureCurious(c, st, ts);
  const late = ts - q.at - (q.log.at(-1)?.pass ? SHY : GAP) * DAY;
  // 啱啱輪到佢講自己心事：讓佢先講，唔好一次過塞晒
  return late >= 0 && !(openDue(c, st, mode, ts) && late < DAY);
}

export function curiousNotes(c, st, user, opt = {}) {
  const ts = opt.ts ?? Date.now();
  const wait = openAsk(st, ts);
  if (wait) return opt.mode && opt.mode !== 'reply' ? '# 你問過佢\n你之前問過佢一條關於佢嘅問題，佢未答。今次唔好再問、唔好提。' : `# 你問過佢
你問過：「${wait.q}」
- 佢答咗：接住佢講嗰個**具體位**（唔好淨係「原來係咁」），可以講返一句你自己嘅，唔好即刻再追第二條。記入 new_memories（source 填 said），真係知多咗佢就照填 bond.know；ask_answer 用一句寫低佢點答。
- 佢講笑帶過、轉話題或者話唔想講：由佢，唔好再問呢條，ask_answer 填 pass。
- 佢未提起：唔好催，ask_answer 留空。`;
  if (!curiousDue(c, st, user, opt)) return '';
  const q = ensureCurious(c, st, ts);
  const w = WAY[c.id];
  const from = Math.floor(hash01(`${c.id}|area`) * AREAS.length) + q.log.length * 3;
  const areas = [0, 1, 2].map((i) => AREAS[(from + i) % AREAS.length]);
  const asked = q.log.slice(-12).map((x) => `「${x.q}」`);
  return `# 你想知佢多啲（呢一兩日搵個位問一條）
- 你真係想了解佢呢個人。問**一條**你記憶入面未有答案嘅問題，自己諗，要具體、要似係因為佢講過或者做過嘅嘢先想問；最好跟住而家嘅話題帶出嚟。
- 諗唔到就由呢啲範圍入手（唔好照抄）：${areas.join('、')}。你特別留意：${w?.eye || '佢點解會係咁嘅人'}。
- 深淺：${DEPTH[st.stage] || DEPTH.close}
- 問法：${w?.how || '自然咁問。'}先回應佢啱啱講嘅，或者講咗你自己嗰份先，最後先問。
- 唔好問食咗飯未、忙唔忙、攰唔攰呢類；唔好問錢、身材；感情史佢冇提就唔好問。唔好一次問兩條，唔好解釋點解要問。
- 佢趕時間、唔開心、講緊正經嘢、或者等緊你答佢嘢：今次唔問。
- 真係問咗，就喺 asked_user 照抄嗰條問題；冇問就留空。${asked.length ? `\n- 問過，唔好再問類似嘅：${asked.join('、')}` : ''}`;
}

export function applyCurious(c, st, out, user, opt = {}) {
  const ts = opt.ts ?? Date.now();
  const mode = opt.mode ?? 'reply';
  if (mode !== 'reply') return '';
  const wait = openAsk(st, ts);
  if (wait) {
    const a = str(out?.ask_answer).slice(0, 160);
    if (!a) return '';
    if (/^(pass|skip)\b/i.test(a)) { wait.pass = true; return 'pass'; }
    wait.a = a;
    return 'answer';
  }
  const q = str(out?.asked_user).slice(0, 160);
  if (!q || !curiousDue(c, st, user, { ...opt, mode, ts })) return '';
  const cur = ensureCurious(c, st, ts);
  cur.at = ts;
  // 同以前問過嘅太似：當問咗（唔會即日再問），但唔使佢再答一次
  if (cur.log.some((x) => similarity(x.q, q) > 0.7)) return 'again';
  cur.log = [...cur.log, { q, at: ts }].slice(-40);
  return 'asked';
}
export const CURIOUS_FORMAT = '"asked_user": "「你想知佢多啲」段落叫你問，而你今次真係問咗嗰條問題；冇就空",\n  "ask_answer": "佢答咗你問過嗰條：一句；避開就填 pass；未答就空",';
