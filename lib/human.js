// 「佢有自己嘅人生」：深夜、忙碌期、跟返國籍過節、教你語言、你嘅意見改變佢嘅人生、
// 每週回顧、時間膠囊、手寫卡、生日禮物、日記、換季同轉髮型。
// 純函數，冇 Node／瀏覽器 API。每日機會用 hash（同一日重複問都係同一個答案）。
import { hkNow } from './time.js';
import { atLeast } from './unlock.js';

const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const mdLabel = (day) => `${+day.slice(5, 7)}月${+day.slice(8)}日`;

// 0–1 之間、固定嘅「隨機」數
export function hash01(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}
const chance = (c, hk, kind, p) => hash01(`${c.id}|${hk.date}|${kind}`) < p;

// 外貌改過之後，之前換嘅髮型唔再計
export const hairOf = (c, st) => (st.hairNow && !((st.hairAt || 0) < (c.lookAt || 0)) ? st.hairNow : '');

export function ensureHuman(st) {
  st.occasions ||= {};
  st.lessons ||= [];
  st.lifeNews ||= [];
  st.gifts ||= {};
  return st;
}

// ── 2. 深夜同失眠 ─────────────────────────────────
export const insomniaNight = (c, hk) => hash01(`${c.id}|${hk.date}|insomnia`) < 0.1;

// ── 3. 忙碌期 ─────────────────────────────────────
export const BUSY = {
  yau: { title: '市集前趕貨', desc: '下個禮拜有大市集，晚晚喺工作室趕皮具，手指都起繭' },
  kaka: { title: '連續夜更', desc: '病房人手唔夠，一連幾晚夜更，日夜顛倒' },
  coco: { title: '酒吧周年派對', desc: '酒吧做周年派對，又要設計新 menu 又要訓練阿 Mi，日日早到夜走' },
  ning: { title: '季尾結數', desc: '公司季尾結數，日日 OT 對數' },
  hana: { title: '系統上線前 rehearsal', desc: '銀行系統就嚟上線，連續幾晚同東京開會、行 rehearsal，日日改文件' },
  dahye: { title: '比賽前集訓', desc: '游泳比賽前密集訓練，朝早晚黑都喺泳池' },
};

export function advanceBusy(c, st, hk = hkNow()) {
  const b = st.busy;
  if (b) {
    b.day = dayDiff(b.start, hk.date) + 1;
    if (b.day > b.days) {
      st.busy = null;
      st.lastBusyEnd = hk.date;
      st.busyDone = { title: b.title, date: hk.date };
      return { ended: b };
    }
    return { active: b };
  }
  const since = st.lastBusyEnd ? dayDiff(st.lastBusyEnd, hk.date) : dayDiff(hkNow(st.metAt || Date.now()).date, hk.date);
  if (since >= 25 && !st.lowPoint && BUSY[c.id] && chance(c, hk, 'busy', 1 / 14)) {
    const days = 4 + Math.floor(hash01(`${c.id}|${hk.date}|busydays`) * 4);
    st.busy = { ...BUSY[c.id], start: hk.date, days, day: 1 };
    return { started: st.busy };
  }
  return null;
}

// 佢嘅在線狀態：忙碌期夜晚都忙；失眠嗰晚凌晨仲醒
export function humanPresence(c, st, p, hk, ts = Date.now()) {
  const w = st.nightAwake;
  if (w && p.status === 'asleep' && ts >= w.from && ts < w.to) return { ...p, status: 'online', activity: w.why || '半夜醒咗' };
  if (st.busy && p.status === 'online' && hk.hour >= 18 && hk.hour < 23.5) return { ...p, status: 'busy', activity: st.busy.title };
  if (p.status === 'asleep' && hk.hour >= 1 && hk.hour < 3.5 && insomniaNight(c, hk)) return { ...p, status: 'online', activity: '瞓唔著碌手機' };
  return p;
}

// ── 4. 跟返國籍過節（日子已核對：2026–2028）────────────
const HK3 = ['yau', 'kaka', 'coco'];
const ALL = ['yau', 'kaka', 'coco', 'ning', 'hana', 'dahye'];
export const FESTIVALS = [
  { id: 'dongzhi', name: '冬至', days: ['2026-12-22', '2027-12-22', '2028-12-21'], who: [...HK3, 'ning'], desc: { ning: '四川人冬至要飲羊肉湯，佢喺香港搵唔到正宗嘅會好怨', default: '香港人「冬大過年」，屋企一齊食飯，可能要早收工' } },
  { id: 'xmaseve', name: '平安夜', md: '12-24', who: ALL, desc: { hana: '日本人平安夜食 KFC 同士多啤梨蛋糕，佢會講返小時候', dahye: '韓國人聖誕多數同朋友或者另一半過', default: '平安夜，街上好多人' } },
  { id: 'nye', name: '除夕（新曆）', md: '12-31', who: ALL, desc: { hana: '日本大晦日要食年越しそば、睇紅白歌合戰', dahye: '韓國除夕會睇普信閣敲鐘直播', default: '倒數夜' } },
  { id: 'shogatsu', name: 'お正月', md: '01-01', who: ['hana'], desc: { hana: 'お正月：佢會好掛住福岡屋企嘅おせち同初詣，可能 send 屋企人視像嘅相' } },
  { id: 'lny', name: '農曆新年', days: ['2027-02-06', '2028-01-26'], who: [...HK3, 'ning', 'dahye'], desc: { ning: '春節返咗成都屋企，send 年夜飯同屋企人嘅相，親戚問佢拍拖未', dahye: '설날：返咗釜山，同屋企人拜年食年糕湯，阿媽又逼佢相睇', default: '新年拜年、逗利是、開年飯' } },
  { id: 'valentine', name: '情人節', md: '02-14', who: ALL, desc: { hana: '日本情人節係女仔送朱古力，佢會好緊張咁講', default: '情人節' } },
  { id: 'qingming', name: '清明', days: ['2027-04-05', '2028-04-04'], who: [...HK3, 'ning'], desc: { default: '清明掃墓，心情會靜啲，可能講起屋企長輩' } },
  { id: 'duanwu', name: '端午節', days: ['2027-06-09', '2028-05-28'], who: [...HK3, 'ning'], desc: { ning: '四川端午食鹹肉粽同佢阿嫲包嘅粽', default: '端午食糉、睇龍舟' } },
  { id: 'tanabata', name: '七夕（日本）', md: '07-07', who: ['hana'], desc: { hana: '日本七夕會喺短冊寫願望掛喺竹上，佢會問你想寫咩' } },
  { id: 'obon', name: 'お盆', md: '08-13', who: ['hana'], desc: { hana: 'お盆：日本人返鄉拜祖先，佢今年返唔到福岡，有啲掛住屋企' } },
  { id: 'midautumn', name: '中秋節', days: ['2027-09-15', '2028-10-03'], who: [...HK3, 'ning', 'dahye'], desc: { dahye: '추석：返釜山同屋企人食松片，被親戚問結婚未，好想走', ning: '中秋食月餅，佢鍾意成都嘅鮮花餅多過月餅', default: '中秋賞月、玩燈籠、食月餅' } },
  { id: 'pepero', name: 'Pepero Day', md: '11-11', who: ['dahye'], desc: { dahye: '韓國 11 月 11 日 Pepero Day，會送 Pepero 俾鍾意嘅人，佢會扮唔經意咁提' } },
];
const festivalOn = (f, day) => (f.days ? f.days.includes(day) : day.slice(5) === f.md);
const festDesc = (f, c) => f.desc[c.id] || f.desc.default || '';

export function upcomingFestivals(c, hk, within = 3) {
  const out = [];
  for (let n = 0; n <= within; n++) {
    const day = addDays(hk.date, n);
    for (const f of FESTIVALS) if (f.who.includes(c.id) && festivalOn(f, day)) out.push({ f, day, n });
  }
  return out;
}

// ── 5. 教你語言 ──────────────────────────────────
export const TEACH = { hana: '日文', dahye: '韓文（包括潮語）', ning: '四川話' };

// ── 7. 每週回顧用嘅資料 ─────────────────────────────
function weekUserLines(all, hk, ts) {
  const from = ts - ((hk.dow + 6) % 7) * DAY - hk.hour * 3600000; // 呢個禮拜一 00:00
  const lines = all.filter((m) => m.role === 'user' && m.ts >= from && m.text);
  const days = new Set(lines.map((m) => hkNow(m.ts).date));
  return { days: days.size, lines: lines.slice(-25).map((m) => `[${'日一二三四五六'[hkNow(m.ts).dow]}] ${m.text.slice(0, 60)}`) };
}

// ── 12. 季節 ──────────────────────────────────────
export function seasonOf(day) {
  const m = +day.slice(5, 7);
  if (m === 12 || m <= 2) return 'winter in Hong Kong (cool: light jacket, knitwear, scarf at night)';
  if (m <= 5) return 'spring in Hong Kong (mild and humid: light layers)';
  if (m <= 9) return 'summer in Hong Kong (hot and humid: light summer clothes)';
  return 'autumn in Hong Kong (pleasant: light long sleeves)';
}

// ── 主動訊息（按優先次序）──────────────────────────
const CARD = '可以 send 一張手寫卡嘅相（kind photo、唔出樣；photo_scene 用英文寫：a handwritten card on her desk, the handwriting in her own language reads "…（短句）"），卡上面寫嘅字要短、似你親手寫。';

export function dueHumanSpecial(c, st, user, all, ts = Date.now()) {
  ensureHuman(st);
  const hk = hkNow(ts);
  const done = (key) => !!st.occasions[key];
  const day = hk.date;
  const daytime = hk.hour >= 10 && hk.hour < 22.5;

  // 4. 節日當日
  if (daytime) {
    for (const f of FESTIVALS) {
      if (!f.who.includes(c.id) || !festivalOn(f, day)) continue;
      const key = `fest-${f.id}-${day}`;
      if (!done(key)) return { key, sub: 'festival', seed: `今日係${f.name}。你嘅過法：${festDesc(f, c)}。用你性格同用戶分享（可以 send 一張應節嘅相），再問佢香港點過／佢今日點過。` };
    }
  }
  // 6. 佢嘅人生有結果（用戶之前俾過意見）
  const news = st.lifeNews.find((n) => !n.told);
  if (news && daytime) return { key: `news-${news.title}`, sub: 'news', news, seed: `你嘅「${news.title}」有結果：${news.outcome}。用戶之前俾過你意見：「${news.advice}」。即刻話返佢知（如果你有跟佢意見，講明係因為佢；冇跟都講返點解），可以興奮、感激或者寸佢「你估中咗」。` };
  // 3. 忙完
  if (st.busyDone && !st.busy && daytime) {
    const key = `busydone-${st.busyDone.date}`;
    if (!done(key)) return { key, sub: 'busydone', seed: `你終於忙完「${st.busyDone.title}」。返嚟補返同用戶講：講吓忙完嘅感覺，問返佢呢幾日點（要記得佢之前講過嘅嘢）。` };
  }
  const met = st.metAt || ts;
  const metDays = Math.floor((ts - met) / DAY);
  // 8. 時間膠囊：一週年打開
  if (st.capsule && !st.capsule.opened && ts >= st.capsule.openAt && daytime) return { key: `capsule-open-${st.capsule.writtenAt}`, sub: 'capsule-open', seed: `今日係你哋識咗一週年。一年前你寫咗封時間膠囊信俾佢，而家打開（系統會將封信原文 send 出去）。之後用你性格講兩句：講返寫嗰陣嘅心情同而家嘅分別。1–2 個 text 泡泡，唔好重複封信內容。` };
  // 8. 時間膠囊：識咗一個月寫
  if (!st.capsule && !done('capsule-write') && metDays >= 30 && atLeast(st, 45) && hk.hour >= 20 && hk.hour < 23.5) return { key: 'capsule-write', sub: 'capsule-write', seed: `你哋識咗一個月。你決定寫一封「時間膠囊信」俾一年後嘅佢，封好，一週年先俾佢開。life_extras.capsule_letter 寫封信全文（你嘅語言同語氣，150–300 字，具體提到你哋呢個月嘅事同你對一年後嘅想像）。訊息入面只講你寫咗封信、幾時先俾佢睇，唔好劇透內容。` };
  // 10. 生日禮物準備（生日前 2–5 日）
  const bd = parseMD(user?.birthday);
  if (bd && atLeast(st, 45) && daytime) {
    const year = birthdayYear(bd, hk);
    const until = dayDiff(day, `${year}-${bd}`);
    if (until >= 2 && until <= 5 && !st.gifts[year] && !done(`gift-${year}`)) return { key: `gift-${year}`, sub: 'gift', year, seed: `${until} 日後係用戶生日。你準備咗份禮物：根據你記得佢鍾意嘅嘢揀（睇記憶），要似你會揀嘅。send 一張包好禮物嘅相（kind photo、唔出樣、睇唔到係咩），叫佢唔准估。life_extras.gift 寫低禮物係咩（佢睇唔到，生日先講）。` };
  }
  // 7. 每週回顧（星期日夜晚）
  if (hk.dow === 0 && hk.hour >= 20 && hk.hour < 23.5 && atLeast(st, 40)) {
    const key = `recap-${day}`;
    const w = weekUserLines(all, hk, ts);
    if (!done(key) && w.days >= 3) return { key, sub: 'recap', seed: `今晚係星期日。用你性格同角度講返用戶呢個禮拜（下面係佢呢個禮拜同你講過嘅嘢）：揀兩三樣具體嘅事講（例如佢 OT、on-call、做咗咩），關心但唔好流水帳、唔好似報告。\n用戶呢個禮拜講過：\n${w.lines.join('\n')}` };
  }
  // 12. 轉髮型（大約兩三個月一次）
  if (metDays >= 60 && hk.hour >= 12 && hk.hour < 21) {
    const since = st.hairAt ? (ts - st.hairAt) / DAY : metDays;
    if (since >= 70 && chance(c, hk, 'hair', 1 / 20)) return { key: `hair-${day}`, sub: 'hair', seed: `你今日剪咗／改咗髮型（要啱你性格同國籍嘅 style，唔好太誇張）。send 一張新髮型 selfie（kind photo、photo_shows_face = true），問佢覺得點。life_extras.new_hairstyle 用英文寫清楚新髮型（例如 "shoulder-length layered cut with soft curtain bangs"）。` };
  }
  // 11. 日記（好熟之後，大約兩三個禮拜一次）
  if (atLeast(st, 75) && hk.hour >= 21 && hk.hour < 23.9) {
    const since = st.lastDiaryShareAt ? (ts - st.lastDiaryShareAt) / DAY : 99;
    const diary = (st.life?.diary || []).slice(-10).filter((d) => /用戶|佢|你|他/.test(d.text)).slice(-3);
    if (since >= 18 && diary.length && chance(c, hk, 'diary', 1 / 5)) return { key: `diary-${day}`, sub: 'diary', seed: `你決定俾佢睇一頁你寫佢嘅日記（有啲怕醜／扮唔在乎都得）。send 一張日記簿嘅相（kind photo、唔出樣；photo_scene 用英文寫：a page of her handwritten diary in her own language, partly covered by her hand），再用 text 抄一兩句出嚟。你最近嘅日記：\n${diary.map((d) => `- ${d.date}：${d.text}`).join('\n')}` };
  }
  // 5. 語言：考你
  if (TEACH[c.id] && daytime && hk.hour >= 12) {
    const q = st.lessons.find((l) => !l.quizzed && ts - l.at >= 3 * DAY);
    if (q && chance(c, hk, 'quiz', 0.5)) return { key: `quiz-${q.at}`, sub: 'quiz', lesson: q, seed: `突然考佢：你之前教過佢${TEACH[c.id]}「${q.word}」（${q.meaning}），問佢記唔記得點解。佢答錯可以笑佢，可以變成 inside_joke。` };
    // 5. 語言：教新嘢
    const lastL = st.lessons.length ? st.lessons[st.lessons.length - 1].at : 0;
    if (atLeast(st, 35) && ts - lastL >= 6 * DAY && chance(c, hk, 'lesson', 1 / 3)) return { key: `lesson-${day}`, sub: 'lesson', seed: `教佢一句${TEACH[c.id]}：揀一句同你哋最近傾開嘅嘢或者今日有關、實用或者好玩嘅（唔好太深），解釋意思同點讀（用香港人睇得明嘅方法），叫佢跟住講。life_extras.lesson_word 寫嗰句（原文），lesson_meaning 寫中文意思。` };
  }
  return null;
}

export function markHumanDone(st, sp, ts = Date.now()) {
  ensureHuman(st);
  st.occasions[sp.key] = ts;
  if (sp.sub === 'news') sp.news.told = ts;
  if (sp.sub === 'quiz') sp.lesson.quizzed = ts;
  if (sp.sub === 'capsule-open') st.capsule.opened = ts;
  if (sp.sub === 'diary') st.lastDiaryShareAt = ts;
  if (sp.sub === 'busydone') st.busyDone = null;
}

// 生日：'3月14日' / '03-14' / '3/14' → 'MM-DD'
function parseMD(s) {
  const m = str(s).match(/(\d{1,2})\s*[月\/\-.]\s*(\d{1,2})/);
  if (!m) return null;
  const mm = +m[1], dd = +m[2];
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  return `${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}
const birthdayYear = (md, hk) => (`${hk.date.slice(0, 4)}-${md}` >= hk.date ? +hk.date.slice(0, 4) : +hk.date.slice(0, 4) + 1);

// 手寫卡：生日同紀念日嘅主動訊息加呢句；生日當日有準備禮物就講埋
export function occasionExtra(st, sp, hk = hkNow()) {
  if (!sp || sp.kind !== 'occasion') return '';
  if (/^ubday-/.test(sp.key)) {
    const g = st.gifts?.[+hk.date.slice(0, 4)];
    return `\n${CARD}${g ? `\n你準備咗嘅禮物係：${g}。今日送俾佢／講係咩，可以 send 張禮物嘅相。` : ''}`;
  }
  if (/^anni-/.test(sp.key)) return `\n${CARD}`;
  return '';
}

// 處理 Claude 回覆入面嘅 life_extras
export function applyHumanOutput(st, out, user, ts = Date.now()) {
  ensureHuman(st);
  const x = out?.life_extras || {};
  const mem = [];
  const hk = hkNow(ts);
  if (str(x.lesson_word) && !st.lessons.some((l) => l.word === str(x.lesson_word))) {
    st.lessons.push({ word: str(x.lesson_word).slice(0, 60), meaning: str(x.lesson_meaning).slice(0, 80), at: ts, quizzed: 0 });
    st.lessons = st.lessons.slice(-30);
  }
  if (str(x.capsule_letter) && !st.capsule) {
    st.capsule = { text: str(x.capsule_letter).slice(0, 2000), writtenAt: ts, openAt: (st.metAt || ts) + 365 * DAY, opened: 0 };
    mem.push({ text: `我寫咗封時間膠囊信俾用戶，${mdLabel(hkNow(st.capsule.openAt).date)}（一週年）先俾佢開`, category: 'promise', importance: 4 });
  }
  if (str(x.gift)) {
    const bd = parseMD(user?.birthday);
    const yr = bd ? birthdayYear(bd, hk) : +hk.date.slice(0, 4);
    st.gifts[yr] = str(x.gift).slice(0, 120);
    mem.push({ text: `我幫用戶準備咗生日禮物：${st.gifts[yr]}（秘密，生日先講）`, category: 'promise', importance: 4 });
  }
  if (str(x.new_hairstyle)) {
    st.hairNow = str(x.new_hairstyle).slice(0, 160);
    st.hairAt = ts;
    mem.push({ text: `我 ${mdLabel(hk.date)} 換咗新髮型`, category: 'my_life', importance: 3 });
  }
  return mem;
}

// lifeTick 完結故事線時：有用戶意見就記低，等佢主動話返你知
export function noteResolvedThread(st, th, date) {
  ensureHuman(st);
  if (th.userAdvice?.length) st.lifeNews.push({ title: th.title, outcome: th.outcome, advice: th.userAdvice.slice(-1)[0], date, told: 0 });
  st.lifeNews = st.lifeNews.slice(-10);
}

// ── 俾 prompt 嘅段落 ─────────────────────────────
export function humanNotes(c, st, mode, ts = Date.now()) {
  ensureHuman(st);
  const hk = hkNow(ts);
  const out = [];
  if (hk.hour >= 0.5 && hk.hour < 4.5 && mode !== 'proactive') {
    out.push(`# 深夜\n而家係凌晨，你哋兩個都未瞓。語氣放軟、慢啲、少啲寸；可以講平時唔會講嘅心事或者感受（一次講少少，唔好一次過講晒）。深夜講嘅重要嘢，new_memories 嘅 importance 至少 4。${insomniaNight(c, hk) ? '你今晚瞓唔著。' : ''}`);
  }
  if (st.busy) out.push(`# 你呢排好忙\n「${st.busy.title}」：${st.busy.desc}（第 ${st.busy.day}/${st.busy.days} 日）。覆得短啲、慢啲（read_delay_seconds 長啲），可以講「忙完再同你講」，但唔好冷淡到似唔理佢。`);
  const fest = upcomingFestivals(c, hk, 3).filter((x) => x.n > 0);
  if (fest.length) out.push(`# 就嚟嘅節日\n${fest.map((x) => `- ${x.n === 1 ? '聽日' : x.n === 2 ? '後日' : `${x.n} 日後`}（${mdLabel(x.day)}）係${x.f.name}：${festDesc(x.f, c)}`).join('\n')}\n可以自然咁提，問佢有咩計劃。`);
  if (TEACH[c.id] && st.lessons.length) out.push(`# 你教過佢嘅${TEACH[c.id]}\n${st.lessons.slice(-6).map((l) => `- ${l.word}（${l.meaning}）${l.quizzed ? '｜考過' : ''}`).join('\n')}\n佢用返你教嘅嘢，你會好開心；佢講錯可以糾正佢。`);
  if (st.capsule && !st.capsule.opened) out.push(`# 時間膠囊\n你寫咗封信俾佢，${mdLabel(hkNow(st.capsule.openAt).date)}（一週年）先俾佢開。佢問就扮神秘，唔好劇透。`);
  const gy = Object.keys(st.gifts).map(Number).filter((y) => y >= +hk.date.slice(0, 4)).sort()[0];
  if (gy) out.push(`# 秘密\n你幫佢準備咗生日禮物：${st.gifts[gy]}。生日之前唔好講係咩。`);
  if (hairOf(c, st)) out.push(`# 你而家嘅髮型\n${st.hairNow}（${mdLabel(hkNow(st.hairAt).date)}換嘅）。`);
  return out.join('\n\n');
}

export const HUMAN_FORMAT = `"life_extras": {"lesson_word": "", "lesson_meaning": "", "capsule_letter": "", "gift": "", "new_hairstyle": ""},`;
