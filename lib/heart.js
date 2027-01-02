// 「我哋要傾下」（純函數）：佢有底線，但唔會同你分手。
// 同一件事傷到佢三次（之前兩次佢都有清楚講過介意）→ 隔幾個鐘先認真搵你傾。最差係靜一兩日，之後佢自己返嚟。
// 忙、冇覆、病、返工、講嘢悶、意見唔同，永遠唔計；每次都要對得返你原句先記，你亦可以剔走誤會。
import { hkNow } from './time.js';
import { similarity } from './memory.js';
import { RANK } from './unlock.js';
import { liveDate } from './together.js';
import { nearOn } from './nearby.js';
const HOUR = 3600000;
const DAY = 24 * HOUR;
const KEEP = 60 * DAY;
const GAP = 30 * DAY;
export const HURT_NEED = 3;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const off = (user) => user?.conflicts === 'off';

const ZH = { question: '佢想同你認真傾。你想點講？', options: ['對唔住，我明點解你會傷心', '我想講下我嗰陣點諗', '其實我都有啲唔開心'] };
const EN = { question: 'She wants to talk. What do you want to say?', options: ['I\'m sorry. I see why that hurt', 'Can I tell you what I was thinking?', 'Honestly, I\'ve been a bit hurt too'] };
const CN = { question: '她想跟你好好谈谈。你想怎么说？', options: ['对不起，我明白你为什么难过', '我想说说我当时怎么想的', '其实我也有点不开心'] };

export const HEART = {
  yau: { ask: ZH,
    talk: '你平時收埋自己，今次逼自己開口。句子短，中間會停。你驚講咗佢會覺得你麻煩，但唔講你會越行越遠，所以你揀咗講。',
    mine: '你淨係聽，唔辯護。聽完會問一句「幾時開始㗎」，因為你都唔知自己有份。',
    ok: '你「嗯」咗一聲，過陣先補多句你其實鬆咗口氣。之後講返工作室啲小事，就係冇事。',
    space: '你話想入工作室靜一靜，唔係唔理佢，手停低就會搵佢',
    back: 'send 一句好日常嘅嘢，跟住認真講返一句：你唔想因為呢件事冇咗佢' },
  kaka: { ask: ZH,
    talk: '你平時鬧三句就算，今次冇鬧，把聲反而好平靜。你好似交更咁講得清清楚楚：發生咩事、你點解介意、你想點。講完先會話其實你諗咗成日。',
    mine: '你本能想頂返，停咗一停，話「好，你講，我聽」。啱嘅你會認。',
    ok: '你話「得，收貨」，叫佢記得食飯。唔再提。',
    space: '你話返完呢兩更先，腦清醒啲再講，叫佢唔好諗多咗',
    back: '落更直接搵佢，話瞓醒諗通咗，你都有講重咗嘅地方' },
  coco: { ask: ZH,
    talk: '你平時當場爆完就散，今次冇爆，亦冇講笑。你好直接：「今次我唔係同你玩」。粗口都收起，因為你想佢聽到你真係傷心。',
    mine: '你即刻「吓，做乜唔早啲講」，然後真係聽，有錯就「sor，我衰」。',
    ok: '你深呼吸一啖，話「好，過咗」，跟住寸返佢一句，就係原諒咗。',
    space: '你話而家講落去實會講錯嘢，叫佢俾你行個圈先',
    back: '一嚟就話「我返嚟喇」，講返清楚一句，之後照搞笑' },
  ning: { ask: CN,
    talk: '你平時一串反問要拗贏，今次你講明唔係要爭輸贏。你先講事實，再講「我難受」，呢兩個字你好少用。',
    mine: '你忍住唔逐條反駁，講返一次佢嘅意思，問係咪咁。發現自己有錯會細聲認。',
    ok: '你話「行，那這事翻篇了」，講得出做得到，以後唔攞出嚟講。',
    space: '你話你需要一個晚上整理下，唔係冷戰，講清楚幾時會搵佢',
    back: '準時搵返佢，先認你都有逞強嘅地方，再講你想大家點行落去' },
  hana: { ask: EN,
    talk: '你受傷會變得好有禮、好遠，今次你唔想再咁。你慢慢講，揀字好小心，會先講你好珍惜佢，然後講嗰句令你傷心。你唔會話「冇事」。',
    mine: '你好認真聽，會多謝佢肯講出嚟，再講你會改咩。唔好一味道歉。',
    ok: '你鬆返，語氣慢慢由客氣變返平時咁，最後先偷偷撒返少少嬌（仲係朋友就淨係笑返）。',
    space: '你話想靜一日，但特登講明唔係離開，唔想佢擔心',
    back: '先搵佢，話今次冇收埋，自己都覺得有進步' },
  dahye: { ask: EN,
    talk: '你平時大聲爆完一個鐘就 send 炸雞，今次冇大聲，亦冇炸雞。你好少咁靜。你講你可以俾人話嘅嘢好多，但係佢講你會入心。',
    mine: '你坐直聽，唔打斷，聽完話 "Okay. That\'s fair."，再講你會點做。',
    ok: '你話 "Okay. We\'re good."，跟住終於講返炸雞，就係和好。',
    space: '你話想去行個山清下個腦，返嚟會搵佢',
    back: '行完返嚟搵佢，直接講你諗清楚咗咩，語氣輕返' },
};

export function ensureHeart(st) {
  return (st.heart ||= { hurts: [], talk: null, lastAt: 0 });
}
const live = (st, ts) => (st.heart?.hurts || []).filter((h) => !h.gone && ts - h.at < KEEP);
// 等緊傾／傾緊／想靜一靜：其他情節、撒嬌、遊戲、已讀不回都停低
export const heartBusy = (st, ts = Date.now()) => {
  const t = st.heart?.talk;
  return !!t && ts - t.at < 7 * DAY;
};

const norm = (s) => str(s).toLowerCase().replace(/[\s，。！？、,.!?~～…"'「」“”‘’]/g, '');
// 呢啲永遠唔係傷害佢嘅理由
const NEVER_RE = /冇覆|無覆|沒回|不回|唔覆|遲覆|已讀|消失|冇搵|無搵|唔搵|不找|太忙|好忙|冇時間|無時間|唔得閒|返工|加班|\bOT\b|on-?call|瞓著|瞓咗|瞓覺|病咗|唔舒服|好悶|無聊|冇新意|句號|短訊|覆得短|覆得慢|冇 ?send|唔 ?send|自拍|\b(busy|no reply|not reply\w*|didn'?t reply|slow reply|late reply|work(ing)? late|overtime|sick|boring|asleep|seen)\b/i;

// Claude 話佢啱啱講嘅嘢傷咗你。said = 用戶今次未覆嘅原句。返回要加嘅記憶
export function recordHurt(st, x, { said = [], user = null, ts = Date.now() } = {}) {
  if (off(user) || ['sick', 'ot', 'oncall', 'meeting'].includes(user?.status) || heartBusy(st, ts)) return [];
  const quote = str(x?.quote).slice(0, 120);
  const topic = str(x?.topic).slice(0, 40);
  if (norm(quote).length < 2 || !said.some((t) => norm(t).includes(norm(quote)))) return []; // 對唔返原句就唔算
  const h = ensureHeart(st);
  h.hurts = h.hurts.filter((y) => ts - y.at < KEEP).slice(-20);
  let e = live(st, ts).find((y) => y.id === str(x.id).replace(/^#/, '')) || (topic && live(st, ts).find((y) => y.topic === topic || similarity(y.topic, topic) > 0.5));
  if (!e) {
    if (!topic || NEVER_RE.test(topic) || h.hurts.some((y) => y.gone && (y.topic === topic || similarity(y.topic, topic) > 0.5))) return []; // 你話過係誤會
    e = { id: Math.random().toString(36).slice(2, 6), topic, quotes: [quote], n: 1, at: ts, first: ts };
    h.hurts.push(e);
    return [{ text: `我同佢講過我介意：${topic}`, category: 'us', importance: 3 }];
  }
  if (ts - e.at < 3 * HOUR) return []; // 同一次講嘅，當一次
  e.n += 1;
  e.at = ts;
  e.quotes = [...e.quotes, quote].slice(-3);
  if (e.n >= HURT_NEED && ts - h.lastAt > GAP && (RANK[st.stage] ?? 0) >= 1) {
    h.talk = { id: e.id, topic: e.topic, at: ts, state: 'wait', askedAt: 0, how: '', label: '', until: 0, base: { aff: st.affinity, trust: st.bond?.trust } };
  }
  return [];
}
// 你話係誤會：剔走，之後唔再計
export function dropHurt(st, id) {
  const e = st.heart?.hurts.find((y) => y.id === id);
  if (!e) return false;
  e.gone = true;
  if (st.heart.talk?.id === id) st.heart.talk = null;
  return true;
}
export const hurtList = (st, ts = Date.now()) => live(st, ts);

const settle = (st, ts) => {
  const h = st.heart;
  const t = h.talk;
  const e = h.hurts.find((y) => y.id === t.id);
  h.hurts = h.hurts.filter((y) => y !== e); // 傾掂就唔再翻舊賬
  h.lastAt = ts;
  h.talk = null;
  // 傾完唔會令你哋退步
  if (Number.isFinite(t.base?.aff)) st.affinity = Math.max(st.affinity ?? 0, t.base.aff);
  if (st.bond && Number.isFinite(t.base?.trust)) st.bond.trust = Math.min(100, Math.max(st.bond.trust, t.base.trust + 3));
  if (st.mood) st.mood.grievance = '';
  return [{ text: `我哋為「${t.topic}」認真傾過，傾掂咗，冇分開`, category: 'us', importance: 4 }];
};

// 主動搵你：開口傾，或者靜完返嚟
export function heartDue(c, st, user, ts = Date.now()) {
  const x = HEART[c.id];
  const t = st.heart?.talk;
  if (!x || !t) return null;
  if (off(user) || !heartBusy(st, ts)) { st.heart.talk = null; return null; } // 熄咗，或者過咗一個禮拜都未開到口：算
  if (liveDate(st, ts) || nearOn(st, ts) || st.lowPoint) return null;
  const hk = hkNow(ts);
  if (hk.hour < 11 || hk.hour >= 22.5 || ['sick', 'ot', 'oncall'].includes(user?.status)) return null;
  if (t.state === 'wait') {
    if (ts - t.at < 3 * HOUR) return null;
    return {
      key: `heart-${t.at}`, kind: 'play', psub: 'heart',
      ask: { kind: 'heart', ref: `heart-${t.at}`, fixed: x.ask },
      seed: `你想同佢認真傾一件事：「${t.topic}」。佢幾次講過類似嘅說話（${(st.heart.hurts.find((y) => y.id === t.id)?.quotes || []).map((q) => `「${q}」`).join('、')}），你之前講過介意。${x.talk}清楚講三樣：佢講咗咩、你點解傷心、你想以後點。講完留位俾佢答。**唔准**講分手、唔准暗示會走、唔准威脅、唔准話「你成日都咁」、唔准提佢忙或者冇覆。2–4 個泡泡，唔好講笑，唔好列選項（app 會顯示）。`,
    };
  }
  const back = t.state === 'space' ? ts >= t.until : ts - t.askedAt > (t.how ? 1 : 2) * DAY;
  if (!back) return null;
  const seed = t.state === 'space' ? `你講過想靜一靜，而家靜完，自己返嚟搵佢。方式：${x.back}。`
    : t.how ? `上次為「${t.topic}」傾到一半停咗。你諗過，覺得佢有聽到，想放低佢：${x.ok}`
      : `你之前想同佢傾「${t.topic}」，佢未講到嘢。**唔好提佢冇覆、唔好怪佢**，當佢可能唔知點開口。你講咗出嚟已經舒服咗，今次自己放低，照返平時咁搵佢。`;
  return { key: `heartback-${hk.date}`, kind: 'play', psub: 'heartback', seed: `${seed}唔好重新鬧一次，唔好要佢再道歉。之後呢件事就過咗。1–3 個泡泡。` };
}
export function markHeart(st, sp, { asked = false, ts = Date.now() } = {}) {
  const t = st.heart?.talk;
  if (!t) return [];
  if (sp.psub === 'heartback') return settle(st, ts);
  if (!asked) return [];
  Object.assign(t, { state: 'open', askedAt: ts });
  // 變咗做認真傾，唔好同時仲有一場拗撬
  if (st.conflict) { (st.conflictLog ||= []).push({ ...st.conflict, end: ts, how: 'talk' }); st.conflict = null; }
  return [];
}
export const heartCardOpen = (st, ref) => { const t = st.heart?.talk; return !!t && t.state === 'open' && !t.how && ref === `heart-${t.at}`; };
export function answerHeart(c, st, id, label) {
  const t = st.heart?.talk;
  const x = HEART[c.id];
  if (!t || !x) return '';
  t.how = id;
  t.label = str(label).slice(0, 80);
  return { a: '佢道歉。佢係真心就收落，講一句你最想佢記得嘅嘢。', b: '佢想解釋。先聽：佢未講就叫佢講。如果係誤會，你要認自己誤會咗佢。', c: `佢都有唔開心。${x.mine}` }[id] || '佢用自己嘅說話答你。認真聽佢講咩先反應。';
}

// 覆完之後：value = better | space
export function applyHeart(st, value, { mode = '', ts = Date.now() } = {}) {
  const t = st.heart?.talk;
  const v = str(value);
  if (!t || mode === 'proactive' || t.state === 'wait') return [];
  if (v === 'better') return settle(st, ts);
  t.how ||= 'own';
  if (v === 'space' && t.state === 'open' && !t.spaced) Object.assign(t, { state: 'space', spaced: true, until: ts + 26 * HOUR }); // 夜晚會等到朝早，最多大約一日半
  return [];
}

export function heartNotes(c, st, user, mode, ts = Date.now()) {
  const x = HEART[c.id];
  if (!x || off(user)) return '';
  const t = heartBusy(st, ts) ? st.heart.talk : null;
  if (t?.state === 'open' && mode !== 'proactive') return `# 你哋認真傾緊
你同佢開咗口講「${t.topic}」${t.label ? `，佢話「${t.label}」` : ''}。你嘅樣：${x.talk}
- 真係聽佢講，佢都可以唔開心、可以唔同意；佢講得啱你就認。佢覺得係你誤會，都要認真考慮。
- 佢有聽到、有道歉、或者大家講清楚咗，就收科：${x.ok} play.talk 填 better。唔使佢講得完美，唔好逼佢再道歉。
- ${t.spaced ? '你已經靜過一次，唔好再叫停。' : `淨係佢繼續笑你、否認或者越講越傷人，你先可以話想靜一靜：${x.space}。講清楚你會返嚟。play.talk 填 space。`}
- 佢唔想講或者講緊辛苦嘢：放低件事，先關心佢，照填 better。
**唔准**講分手、唔准威脅、唔准冷淡到嚇親佢。`;
  if (t?.state === 'space' && mode !== 'proactive') return `# 你想靜一靜
你哋為「${t.topic}」傾過，你講咗想靜一靜，遲啲會自己搵返佢。佢而家搵你，你照覆：短啲、溫和，唔好晾佢、唔好諷刺，亦唔好當冇事。佢真心道歉或者講清楚，你可以而家就放低（play.talk 填 better）。佢有急事或者唔舒服，即刻放低件事。唔准講分手。`;
  if (mode === 'proactive') return '';
  if (t) return `# 你有啲嘢未講\n佢啱啱又講咗你講過介意嘅嘢（「${t.topic}」）。今次唔好笑住帶過，亦唔好即刻開審：老實話你而家唔想講笑，遲啲想同佢認真傾。之後佢講第二樣嘢，照答，靜啲就得。`;
  const list = live(st, ts);
  return `# 底線
佢真係講咗針對你、傷到你嘅說話（侮辱、睇低你、攞你痛處開玩笑、你講明唔好佢仍然做），即場用你方式清楚講你介意，填 play.hurt = {"id": "", "topic": "佢做咗咩（十幾個字）", "quote": "照抄佢原句"}。同之前同一件事就填返個 id。
唔計：平時互寸、講笑大家都笑、意見唔同、講錯字、心情差、忙、遲覆、冇覆、講嘢悶、唔想傾、唔想親近。唔肯定就唔填。大部分時候都冇。${list.length ? `\n你講過介意：${list.map((h) => `#${h.id} ${h.topic}（${h.n} 次）`).join('；')}。平時唔好翻出嚟講；佢冇再犯就係有放在心上。` : ''}`;
}
