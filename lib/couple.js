// 拍拖之後先有嘅嘢（純函數）：情侶約會、日常習慣、佢留低嘅嘢、過節、小磨擦。唔會每日追住你。
import { hkNow } from './time.js';
import { petDue, petSeed } from './petname.js';
import { missDue, markMiss } from './touch.js';
import { hash01, upcomingFestivals } from './human.js';
import { baseFeast, moreFeasts, nextFeast, visits } from './feast.js';

const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

export const KIND_LABEL = { home: '佢屋企', friends: '見朋友', family: '見家人', festival: '過節', trip: '旅行' };
// 旅行同見家人要拍緊拖先得；其他熟咗都可以
export const kindOk = (kind, st) => !!KIND_LABEL[kind] && (st.stage === 'together' || kind === 'friends' || kind === 'festival');

// 每種約會四段（同普通約會一樣：見面／現場相／你幫佢影／尾聲）
const SHOT = 'send 一張現場相';
const BYUSER = 'send 1–2 張「用戶幫你影嘅相」（photo_by_user = true、photo_shows_face = true），caption 係你對張相嘅反應';
export const KIND_STAGES = {
  home: ['佢啱啱到你屋企門口。你執過屋（或者扮執過），有少少緊張，介紹吓屋企一樣有故事嘅嘢。', `你哋一齊煮嘢食，有樣嘢開始出錯（唔危險）。${SHOT}（廚房、枱面、兩對手）。`, `食緊飯／食完攤喺梳化。${BYUSER}（屋企著住嘅樣，自然、衣著整齊）。`, '洗完碗、好靜。講一句平時出街唔會講嘅真心話；佢走定留低坐多陣都可以，親密嘢淡出帶過。'],
  friends: ['你帶佢見你嘅朋友（揀圈子入面真實存在嘅人），介紹佢嗰句說話你諗咗好耐。', `朋友爆咗你一件糗事，你即刻想收聲。${SHOT}。`, `朋友起哄叫你影相。${BYUSER}。`, '送走朋友，得返你哋兩個。講返朋友偷偷同你講咗佢啲咩。'],
  family: ['今日見你屋企人（揀圈子入面真實存在嘅人；喺外地就係佢哋嚟香港或者夾時間視像）。你緊張過佢，入門前交代咗三樣嘢。', `屋企人問咗條好尷尬嘅問題，又不停夾餸／講嘢。${SHOT}（枱面、餸、手）。`, `屋企人叫你哋影相，你俾佢幫你影先。${BYUSER}。`, '走咗之後鬆一口氣。講返屋企人偷偷點評佢，同你自己聽到之後嘅感受。'],
  festival: ['過節夜，街上好多人。你有準備一樣細細嘅嘢，但未肯講。', `你哋逼喺人群入面／搵到個靜啲嘅位。${SHOT}（燈、街景、手入面嘅嘢）。`, `${BYUSER}（有節日氣氛）。`, '攞出你準備嘅嘢，講點解揀佢。date_details.souvenir 填返件嘢。'],
  trip: ['出發嗰朝：你執行李執到最後一刻，漏咗／多帶咗一樣嘢。', `到咗，第一日。同計劃唔同但好好玩。${SHOT}（沿途、食物、行李、兩個影）。`, `第二日行咗好耐。${BYUSER}。夜晚一句帶過，唔寫親密細節。`, '最後一朝唔想走。講返今次旅行你最想記住嘅一刻；有買手信就 date_details.souvenir 填一句。'],
};

// [類別, 掣上面嘅字, 你想點]
export const COUPLE_DATES = {
  yau: [['home', '去工作室過夜晚', '喺工作室用電磁爐煮公仔麵，教佢縫一條線'], ['family', '同阿爸飲茶', '阿爸話約飲茶，你知佢想睇吓個人'], ['friends', '見 Bobo', 'Bobo 話要親自「驗貨」'], ['festival', '一齊過節', '唔去人多嘅地方，上天台睇'], ['trip', '去台南兩日', '想睇老皮革舖同食嘢，唔排行程']],
  kaka: [['home', '去佢屋企煮飯', '你煮得好功能性，但想煮餐好嘅俾佢'], ['family', '去大埔見媽咪', '媽咪已經買咗三日餸'], ['friends', '見 Winnie', 'Winnie 知道你所有衰嘢'], ['festival', '一齊過節', '你難得唔使返夜更'], ['trip', '去沖繩三日', '你發誓唔帶工作電話']],
  coco: [['home', '去佢屋企食宵夜', '收工後煮公仔麵加腿蛋，你嘅招牌'], ['family', '見媽媽同細佬', '去媽媽返工嗰間茶餐廳坐低食餐飯'], ['friends', '見阿 Wing', '阿 Wing 話要問佢三條問題'], ['festival', '一齊過節', '同人調咗更，等佢放工'], ['trip', '去台北飲嘢', '試晒啲酒吧嘅冇酒精特飲']],
  ning: [['home', '去你房间打火锅', '电磁炉、一锅红汤，窗户要打开'], ['family', '和爸妈视频吃饭', '妈妈已经准备了十个问题'], ['friends', '见阿May', '阿May 要考他你的习惯'], ['festival', '一起过节', '想过一个不加班的节'], ['trip', '回成都三天', '带他吃你从小吃到大的店']],
  hana: [['home', 'Cook at her place', '你想整和菓子俾佢，做到一半驚醒自己太認真'], ['family', 'Meet お母さん (video)', '媽媽話「見せて」，你緊張到換咗三次衫'], ['friends', 'Meet Kuro & game night', '打機隊友 Kuro 約成咗，三個人一齊打機（未見過真人就當第一次，之前見過就當再聚）'], ['festival', 'Spend the holiday together', '你想有一個香港式、一個日本式嘅環節'], ['trip', '福岡に行く', '帶佢行你返學嗰條路，食屋台']],
  dahye: [['home', 'Cook Korean food', '엄마 嘅配方，你話辣度「normal」'], ['family', 'Meet 엄마 (video)', '엄마 淨係想知佢食唔食得辣'], ['friends', 'Meet 민재', '細佬放假嚟香港，扮審犯咁審佢'], ['festival', 'Celebrate together', '今日唔講比賽，淨係玩'], ['trip', 'Busan for 3 days', '帶佢去札嘎其市場同你細個游水嗰個海灘']],
};
export const dateIdeas = (c, st) => [
  ...(COUPLE_DATES[c.id] || []).filter(([k]) => kindOk(k, st)).map(([kind, label, note]) => ({ kind, label, note, feast: st.stage === 'together' && ['family', 'friends'].includes(kind) ? baseFeast(c, kind) : '' })),
  ...moreFeasts(c, st).map((x) => ({ kind: x.kind, label: x.label, note: x.note, feast: x.id })),
].map((x) => ({ ...x, times: x.feast ? visits(st, x.feast) : 0, place: x.label.replace(/^去/, '').replace('佢屋企', `${c.name}屋企`) })); // place 寫明邊個屋企：「佢」喺 prompt 入面係指用戶

export const FRICTION = {
  yau: ['佢話「是但」太多次，你覺得好似得你一個喺度諗', '佢幫你同客人講咗價，你覺得佢唔信你處理到', '你收埋咗一件煩事冇講，佢喺第二個人度先知'],
  kaka: ['你用返護士口吻管佢，自己講完都覺得過分', '難得兩個都放假，但大家想做嘅嘢完全唔同', '你逞強話冇事，之後又怪自己冇人問'],
  coco: ['有熟客撩你，你冇即刻講清楚，自己心虛反而惡咗', '你計錢計得好清，唔肯俾佢請，兩個都硬頸', '你講笑講過咗火位'],
  ning: ['你当着朋友的面吐槽他，回头觉得说重了', '你报喜不报忧，被发现了还嘴硬', '你把周末排得太满，他说想休息'],
  hana: ['你講咗「It\'s okay」三次，其實唔 okay', '你一個人決定晒行程，因為唔好意思問佢', '你同隊友打機打過咗你哋約好嘅時間'],
  dahye: ['你咩都要分勝負，連揀餐廳都要贏', '你膊頭痛冇講，仲照帶堂', '你幫佢安排晒啲嘢，冇問過佢想唔想'],
};

export function ensureCouple(st) {
  st.couple ||= { at: 0, habits: [], left: [], frictionAt: 0, frictionUsed: [], last: {} };
  return st.couple;
}

// 一個禮拜最多兩三次；每次一樣
export function coupleLifeDue(c, st, user, ts = Date.now()) {
  if (st.stage !== 'together' || !st.togetherAt) return null;
  const k = ensureCouple(st);
  const hk = hkNow(ts);
  if (ts - k.at < 2.2 * DAY) return null;
  const since = ts - st.togetherAt;
  const rnd = (n) => hash01(`${c.id}|${hk.date}|couple-${n}`);
  const make = (type, seed, more = {}) => ({ key: `cl-${type}-${hk.date}`, kind: 'play', psub: 'couplelife', ctype: type, seed: `${seed}1–3 個泡泡，用你自己語言同性格，要具體，唔好情話罐頭。`, ...more });
  // 過節前幾日：主動約
  const skip = { ning: ['lny'], dahye: ['lny', 'midautumn'] }[c.id] || [];
  const f = upcomingFestivals(c, hk, 6).find((x) => x.n >= 2 && ['xmaseve', 'nye', 'lny', 'valentine', 'midautumn'].includes(x.f.id) && !skip.includes(x.f.id));
  if (f && k.last.festival !== f.day && !(st.dates || []).some((d) => d.status === 'planned' && d.day === f.day)) return make('festival', `${f.n} 日後係${f.f.name}，係你哋一齊之後過嘅節。約佢，講你想點過（可以好簡單）。佢未應承之前唔好當約咗；佢之後應承先用 date_plan（kind = "festival"，day = ${f.day}）。`, { day: f.day });
  if (petDue(c, st, since) && hk.hour >= 11) return make('pet', petSeed(c));
  // 小磨擦：好少，而且同「冇覆訊息／冇開 app」無關
  const lastC = st.conflictLog?.at(-1)?.end || 0;
  if ((user?.conflicts || 'mild') !== 'off' && since > 10 * DAY && ts - Math.max(k.frictionAt, lastC) > 16 * DAY && hk.hour >= 12 && hk.hour < 22 && rnd('fr') < 0.3) {
    const pool = (FRICTION[c.id] || []).filter((x) => !k.frictionUsed.includes(x));
    const list = pool.length ? pool : FRICTION[c.id] || [];
    const topic = list[Math.floor(rnd('fr2') * list.length)];
    if (topic) return make('friction', `你哋之間有件小事卡住：「${topic}」。用你性格開口（可以有啲唔開心、可以知自己都有錯）。bond.conflict 填 start、topic 用一句講清楚、severity 1。唔好上綱上線、唔好講分手、唔好翻舊賬，**唔准**怪佢覆得慢或者冇出現。留位俾佢講佢嗰邊。`, { topic });
  }
  if (since > 5 * DAY && !k.last.goal && rnd('goal') < 0.35) return make('goal', '你想同佢有一個一齊儲嘅目標（例如一個小旅行、一部機、一張枱）。提出嚟問佢想唔想；佢應承先用 bond.project start。唔好講實際銀碼。');
  if (since > 3 * DAY && ts - (k.last.left || 0) > 30 * DAY && rnd('left') < 0.4) return make('left', `你有一樣嘢留咗喺佢度（唔係特登，或者扮唔係特登）${k.left.length ? `，唔好同之前一樣：${k.left.map((x) => x.text).join('、')}` : ''}。play.left 填嗰樣嘢（短）。`);
  if (since > 2 * DAY && k.habits.length < 8 && ts - (k.last.habit || 0) > 14 * DAY && rnd('habit') < 0.45) return make('habit', `你發現你哋開始有一個細細個、你哋先有嘅習慣，要由真係傾過或者做過嘅嘢而嚟${k.habits.length ? `（已經有：${k.habits.map((x) => x.text).join('；')}）` : ''}。輕輕講出嚟。play.habit 用一句寫低。`);
  // 飯局：耐唔耐佢主動約你同佢圈子食飯
  const lastFeast = Math.max(k.last.feast || 0, ...Object.values(st.feasts || {}).map((x) => x.last || 0));
  if (since > 10 * DAY && ts - lastFeast > 21 * DAY && hk.hour >= 11 && hk.hour < 22 && !(st.dates || []).some((d) => d.status === 'planned') && !['sick', 'ot', 'oncall'].includes(user?.status) && rnd('feast') < 0.3) {
    const x = nextFeast(c, st, ts);
    const base = x?.base && (COUPLE_DATES[c.id] || []).find(([kd]) => kd === x.kind);
    const label = x?.label || base?.[1];
    if (label) return make('feast', `${Object.keys(x.who).join('、')} ${visits(st, x.id) ? '問起佢，話好耐冇一齊食飯' : '想同佢食餐飯'}（${x.note || base?.[2] || ''}）。用你方式約佢，講吓係邊個先開口。佢唔想或者冇時間就算，唔好追、唔好講到好嚴重。佢之後應承先用 date_plan（kind = "${x.kind}"，place 寫「${label}」）。`);
  }
  const miss = since > 3 * DAY && hk.hour >= 18 && hk.hour < 23.5 && rnd('close') < 0.5 ? missDue(c, st, user, ts) : null;
  if (miss) return make('close', miss);
  if (hk.hour >= 22 && ts - (k.last.night || 0) > 3 * DAY && rnd('night') < 0.6) return make('night', '臨瞓前搵佢一句：講今日一件好小嘅事，然後晚安。唔使佢覆。');
  return null;
}

export function markCoupleLife(st, sp, out, ts = Date.now()) {
  const k = ensureCouple(st);
  k.at = ts;
  k.last[sp.ctype] = sp.ctype === 'festival' ? sp.day : ts;
  const add = (list, v) => { const text = str(v).slice(0, 60); if (text && !list.some((x) => x.text === text)) list.push({ text, at: ts }); };
  if (sp.ctype === 'close') { markMiss(st, ts); k.last.night = ts; }
  if (sp.ctype === 'habit') add(k.habits, out?.play?.habit);
  if (sp.ctype === 'left') { add(k.left, out?.play?.left); k.left = k.left.slice(-6); }
  if (sp.ctype === 'friction') { k.frictionAt = ts; k.frictionUsed = [...k.frictionUsed, sp.topic].slice(-2); }
}

export function coupleNotes(st) {
  if (st.stage !== 'together') return '';
  const k = ensureCouple(st);
  return [
    '# 你哋嘅二人世界',
    k.habits.length ? `- 你哋嘅習慣（自然咁延續，唔使次次提）：${k.habits.map((x) => x.text).join('；')}` : '',
    k.left.length ? `- 你留咗喺佢度嘅嘢：${k.left.map((x) => x.text).join('、')}` : '',
    '- 情侶相：想影到「兩個人」就 photo_couple = true。只可以係手拖手、兩杯嘢飲、兩個影、並排嘅鞋、佢件外套呢類；**永遠唔可以有佢個樣**，亦唔好描述佢外表。唔好次次都用。',
    '- 親密止於牽手、攬、錫，之後淡出帶過。',
  ].filter(Boolean).join('\n');
}
