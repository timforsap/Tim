// 「似一個人」：約會、我哋嘅地方、佢擺住嘅嘢、舊相回憶、你對佢啲相嘅反應、記憶模糊。
// 純函數，冇 Node／瀏覽器 API；claude.ai 版（artifact/brain.js）用。
import { hkNow } from './time.js';
import { isCore, addMemory } from './memory.js';
import { KIND_STAGES, KIND_LABEL, kindOk, dateIdeas } from './couple.js';
import { ensureDateFun, funStage, funNotes, setTicket, ticketLines, TICKET_SEED } from './datefun.js';
import { feastAsk, feastFor, feastNote, feastStage, finishFeast, noteFeast } from './feast.js';
import { STEP_NAME, stepsOf, ensurePace, paceNote, stepText, openDebts, debtStep, debtNotes, payDebts, setWish, wishNote, planGlow, glowDue } from './datelink.js';

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const DOW_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const isTime = (s) => /^\d{1,2}:\d{2}$/.test(s);

// 'YYYY-MM-DD' + 'HH:MM'（香港時間）→ epoch ms
export function hkTs(day, time = '12:00') {
  const [h, m] = time.split(':').map(Number);
  return Date.parse(`${day}T00:00:00Z`) - 8 * HOUR + (h * 60 + m) * MIN;
}
export const mdLabel = (day) => {
  const d = new Date(`${day}T00:00:00Z`);
  return `${+day.slice(5, 7)}月${+day.slice(8)}日（${DOW_ZH[d.getUTCDay()]}）`;
};
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export function ensureTogether(st) {
  st.dates ||= [];
  st.places ||= [];
  st.objects ||= [];
  st.photoPrefs ||= [];
  st.occasions ||= {};
  // 舊版會喺最後一段傾偈途中靜靜收工，冇咗散場嗰幕：十二個鐘內嘅開返俾佢行完
  for (const d of st.dates) {
    if (d.status === 'done' && d.fast && !d.reopened && (d.stage || 0) >= 4 && !st.occasions[`date-after-${d.id}`] && Date.now() - d.fastAt < FAST_HOURS * HOUR) Object.assign(d, { status: 'planned', push: false, reopened: true });
  }
  return st;
}

// ── 約會 ─────────────────────────────────────────
export const DATE_HOURS = 4;
export const MISHAPS = [
  '佢遲到大約十分鐘（例如巴士塞車），到咗會道歉，可能買杯嘢補數',
  '想去嗰間要排好長龍，要即場決定排定轉地方',
  '臨時天氣唔好（例如落雨），要轉去室內嘅 plan B（唔好講實際溫度或者天氣數字）',
  '佢唔小心整污咗件衫少少，有啲尷尬但笑咗',
  '佢帶錯路，行咗段冤枉路',
];
const POSTPONE = '前一晚佢臨時有事（例如要頂更、屋企有事）要改期：佢會好唔好意思咁講，主動提議新日子同補償';

const activeDates = (st) => (st.dates || []).filter((d) => d.status === 'planned');
const FAST_HOURS = 12; // 「而家開始」：唔跟時鐘，最耐擺低 12 個鐘
export const CATCHUP_DAYS = 7; // 錯過咗：七日內返嚟佢都會講返
const isLive = (d, ts) => (d.fast ? ts >= d.fastAt - MIN && ts < d.fastAt + FAST_HOURS * HOUR : ts >= hkTs(d.day, d.time) - 20 * MIN && ts < hkTs(d.day, d.time) + DATE_HOURS * HOUR);
const endOf = (d) => (d.fast ? d.fastAt + FAST_HOURS * HOUR : hkTs(d.day, d.time) + DATE_HOURS * HOUR);
export const upcomingDate = (st, ts = Date.now()) => activeDates(st).filter((d) => endOf(d) > ts).sort((a, b) => hkTs(a.day, a.time) - hkTs(b.day, b.time))[0] || null;
export const liveDate = (st, ts = Date.now()) => activeDates(st).find((d) => isLive(d, ts)) || null;
// 相要著返嗰日件衫：進行中，或者啱啱完、仲未講返
export const outfitDate = (st, ts = Date.now()) => liveDate(st, ts) || activeDates(st).find((d) => endOf(d) <= ts) || null;

// 唔跟時鐘：由你撳「繼續」一段一段行
export function startDateNow(st, x = {}, ts = Date.now()) {
  ensureTogether(st);
  if (liveDate(st, ts)) return null;
  const hk = hkNow(ts);
  const mins = Math.floor(hk.hour * 60);
  const time = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  let d = x.id && activeDates(st).find((y) => y.id === x.id);
  if (d) {
    // 提早開始：原本嗰日唔使再跟進
    for (const m of st.memories || []) if (m.category === 'promise' && m.due === d.day && m.text.includes(d.place)) {
      m.followed = true;
      m.text = `${mdLabel(hk.date)} ${time} 已經提早同用戶去咗${d.place}（原本約 ${mdLabel(d.day)} ${d.time}，嗰個鐘數作廢）`;
      m.updated = ts;
    }
    if (hkTs(d.day, d.time) - ts > 30 * MIN) d.early = { day: d.day, time: d.time };
    if (d.mishap === 'postpone') d.mishap = '';
  } else {
    if (!str(x.place).trim()) return null;
    d = { id: 'd' + ts.toString(36), place: str(x.place).slice(0, 40), activity: str(x.activity).slice(0, 60), status: 'planned', createdAt: ts, outfit: { options: [], chosen: '' }, mishap: '', stage: 0, highlight: '', souvenir: '', kind: kindOk(x.kind, st) ? x.kind : '', ...(x.feast ? { feast: str(x.feast) } : {}) };
    st.dates.push(d);
  }
  if (x.met) Object.assign(d, { met: true, mishap: '' }); // 佢已經喺你面前：由見咗面接落去
  if (str(x.doing)) d.doing = str(x.doing).slice(0, 40); // 開始嗰刻佢本身做緊咩
  Object.assign(d, { day: hk.date, time, fast: true, fastAt: ts, push: true, stage: 0 });
  return d;
}
export function continueDate(st, ts = Date.now()) {
  const d = liveDate(st, ts);
  if (!d) return null;
  Object.assign(d, { fast: true, fastAt: ts, push: true });
  return d;
}
// 而家去到邊段；全部行完就輪到「返屋企」
export const dateStep = (d) => (d.stage ? STEP_NAME[stepsOf(d)[Math.min(d.stage, stepsOf(d).length) - 1]] : '就嚟見面');
export const dateOver = (d) => (d.stage || 0) >= stepsOf(d).length;

// 約會期間佢一定喺你身邊
export function datePresence(st, p, ts = Date.now()) {
  const d = liveDate(st, ts);
  return d ? { ...p, status: 'online', activity: `同你約會緊（${d.place}）` } : p;
}

function pickMishap(user, rnd) {
  if (user?.mishaps === false) return '';
  const r = rnd();
  if (r < 0.08) return 'postpone';
  if (r < 0.4) return MISHAPS[Math.floor(rnd() * MISHAPS.length)];
  return '';
}

// 處理 Claude 回覆入面嘅 date_plan / date_details；返回要加嘅記憶
export function applyDateOutput(st, out, user, { ts = Date.now(), rnd = Math.random } = {}) {
  ensureTogether(st);
  const memories = [];
  const plan = out?.date_plan || {};
  const det = out?.date_details || {};
  payDebts(st, det.debt_paid, ts);
  const action = str(plan.action);
  const day = str(plan.day);
  const time = isTime(str(plan.time)) ? str(plan.time).padStart(5, '0') : '14:00';
  const today = hkNow(ts).date;
  if (action === 'plan' && isDay(day) && day >= today) {
    const kind = kindOk(str(plan.kind), st) ? str(plan.kind) : '';
    const dup = activeDates(st).find((d) => d.day === day && endOf(d) > ts);
    if (dup && isLive(dup, ts)) { /* 約會緊：唔好郁 */ }
    else if (dup) Object.assign(dup, { time, place: str(plan.place) || dup.place, activity: str(plan.activity) || dup.activity, kind: kind || dup.kind || '' });
    else {
      const d = { id: 'd' + ts.toString(36), day, time, place: str(plan.place) || '未定', activity: str(plan.activity), status: 'planned', createdAt: ts, outfit: { options: [], chosen: '' }, mishap: pickMishap(user, rnd), stage: 0, highlight: '', souvenir: '', kind };
      st.dates.push(d);
      memories.push({ text: `${mdLabel(day)} ${time} 同用戶約咗：${d.place}${d.activity ? ' ' + d.activity : ''}`, category: 'promise', importance: 5, follow_up_date: day });
    }
  } else if (action === 'reschedule') {
    const d = upcomingDate(st, ts);
    if (d && !isLive(d, ts) && isDay(day) && day >= today) {
      memories.push({ text: `約會由 ${mdLabel(d.day)} 改到 ${mdLabel(day)}${plan.reason ? '（' + str(plan.reason) + '）' : ''}`, category: 'promise', importance: 4, follow_up_date: day });
      Object.assign(d, { day, time, stage: 0, outfit: { options: [], chosen: '' }, mishap: d.mishap === 'postpone' ? '' : d.mishap, place: str(plan.place) || d.place });
    }
  } else if (action === 'cancel') {
    const d = upcomingDate(st, ts);
    if (d && !isLive(d, ts)) {
      d.status = 'cancelled';
      memories.push({ text: `${mdLabel(d.day)} 嘅約會取消咗${plan.reason ? '：' + str(plan.reason) : ''}`, category: 'event', importance: 3 });
    }
  }
  const d = liveDate(st, ts) || activeDates(st).find((x) => endOf(x) <= ts) || upcomingDate(st, ts) || [...st.dates].reverse().find((x) => x.status !== 'cancelled');
  if (d) {
    if (liveDate(st, ts) === d) noteFeast(d, det.table);
    const opts = Array.isArray(det.outfit_options) ? det.outfit_options.map(str).filter(Boolean).slice(0, 3) : [];
    if (opts.length >= 2) d.outfit.options = opts;
    if (str(det.outfit_chosen)) d.outfit.chosen = str(det.outfit_chosen);
    if (str(det.souvenir)) {
      d.souvenir = str(det.souvenir);
      if (!st.objects.some((o) => o.name === d.souvenir)) st.objects.push({ name: d.souvenir, at: ts, from: `${mdLabel(d.day)}約會` });
    }
    if (str(det.highlight) && d.status === 'planned' && ts >= hkTs(d.day, d.time) && (!isLive(d, ts) || dateOver(d))) { // 未完唔好當完
      d.highlight = str(det.highlight);
      setTicket(null, d, det);
      if (str(det.new_place)) d.newPlace = str(det.new_place);
      setWish(st, d, str(det.next_wish) || (d.fun?.skipped ? `行返上次冇揀嗰邊：${d.fun.skipped}` : ''), ts);
      noteFeast(d, det.table);
      if (isLive(d, ts)) return memories; // 散場嗰幕（撳「返屋企」）講完先算完，見 finishDate
      d.status = 'done';
      finishFeast(st, d, ts);
      addPlace(st, str(det.new_place) || d.place, d, ts);
      memories.push({ text: `${mdLabel(d.day)}同用戶去咗${d.place}${d.activity ? '（' + d.activity + '）' : ''}：${d.highlight}`, category: 'us', importance: 5 });
    }
  }
  return memories;
}

function addPlace(st, name, d, ts) {
  if (!name || name === '未定') return;
  const p = st.places.find((x) => x.name === name);
  if (p) {
    p.visits += 1;
    p.last = d.day;
    if (d.highlight) p.note = d.highlight;
  } else st.places.push({ name, first: d.day, last: d.day, visits: 1, note: d.highlight || d.activity || '', at: ts });
}

// 約會相關嘅主動訊息：前一晚揀衫、當日現場、完咗之後
const STAGES = [
  { at: -15 * MIN, text: (d) => (d.mishap && d.mishap !== 'postpone' && /遲到|排|天氣|帶錯路/.test(d.mishap) ? `你哋啱啱見面／就到。有個小意外：${d.mishap}。` : '你哋啱啱見面／就到，用你性格講兩句（例如話佢靚仔／遲咗、或者寸佢）。') + '1–2 個泡泡。' },
  { at: 60 * MIN, text: (d) => `你哋喺度${d.activity || '玩緊／食緊嘢'}。send 一張現場相（多數唔出樣：食物、景、你手拎住嘅嘢），講你嘅感受。${d.mishap && /整污/.test(d.mishap) ? `小意外：${d.mishap}。` : ''}` },
  { at: 2 * HOUR, text: () => 'send 1–2 張「用戶幫你影嘅相」：kind photo、photo_by_user = true、photo_shows_face = true；相係用戶角度影你（你笑、望鏡頭、或者被偷拍），caption 係你對張相嘅反應（嫌自己樣叫佢刪、鍾意、或者叫佢再影）。' },
  { at: 3.3 * HOUR, text: () => '約會就嚟完。如果今日有買／收到小紀念品（例如佢夾俾你嘅公仔、一齊買嘅匙扣），date_details.souvenir 填一句；冇就唔好作。1–2 個泡泡，講返今日。' },
];

// 突然出嚟：講得通點解行得開；提早咗就唔再講原本個鐘
const MET = '佢啱啱突然嚟到搵你，你哋**已經見咗面、傾緊偈**：由對話紀錄最後嗰刻直接接落去，做下一個細動作（例如斟杯嘢俾佢、拉佢坐低），唔准再寫佢入門口、唔好再打一次招呼、唔好重複頭先講過嘅反應。你原本做緊嘢（例如返工）就照住個場合陪佢，唔使特登走人。1–2 個泡泡。';
const startNote = (d) => d.met ? '' : `${d.early ? `原本約 ${mdLabel(d.early.day)} ${d.early.time}，你哋臨時提早到而家，可以順口講半句點解等唔切。` : ''}${d.doing ? `你啱啱本來「${d.doing}」：用半句講你點行得開，要合理（食晏時間、早走、同人調咗、啱啱收工），唔好講到好嚴重、唔好令佢內疚。` : ''}`;
const EARLY_KEEP = 2 * DAY;
const earlyNotes = (st, ts) => (st.dates || []).filter((d) => d.early && d.status !== 'cancelled' && ts < hkTs(d.early.day, d.early.time) + EARLY_KEEP)
  .map((d) => `- ⚠ ${d.place}嗰次本來約 ${mdLabel(d.early.day)} ${d.early.time}，但已經提早喺 ${mdLabel(d.day)} ${d.time} ${d.status === 'done' ? '去咗' : '開始咗'}。舊訊息講嘅鐘數作廢：唔准再講「${d.early.time} 見」、唔准再提醒或者再約多次同一餐。`).join('\n');

const stageText = (d, i, c, st) => feastStage(c, st, d, i) || (KIND_STAGES[d.kind] ? KIND_STAGES[d.kind][i] + ([0, 3].includes(i) ? '1–2 個泡泡。' : '') : STAGES[i].text(d));

export function dueDateSpecial(c, st, user, ts = Date.now()) {
  ensureTogether(st);
  const hk = hkNow(ts);
  const glow = glowDue(st, ts);
  if (glow) return glow;
  // 完咗但未講返嘅行先
  for (const d of activeDates(st).sort((a, b) => hkTs(a.day, a.time) - hkTs(b.day, b.time))) {
    const picked = d.choices?.length ? `今日佢揀過：${d.choices.join('、')}（記住，唔好自相矛盾）。` : '';
    const start = hkTs(d.day, d.time);
    const end = endOf(d);
    const live = isLive(d, ts);
    const done = d.stage || 0;
    const steps = live ? ensurePace(st, d, ts) : stepsOf(d);
    const after = steps.map((i) => STEP_NAME[i]);
    const wear = d.outfit.chosen ? `你著緊用戶揀嗰套：${d.outfit.chosen}` : d.outfit.options.length ? `你著緊：${d.outfit.options[0]}` : '你自己揀套衫（photo_scene 寫清楚）';
    const where = `${d.place}${d.activity ? '（' + d.activity + '）' : ''}`;
    // 前一晚：揀衫（或者臨時改期）
    if (!d.fast && hk.date === addDays(d.day, -1) && hk.hour >= 19 && hk.hour < 23.5 && d.createdAt < ts - HOUR) {
      const key = `date-eve-${d.id}-${d.day}`;
      if (!st.occasions[key]) {
        if (d.mishap === 'postpone') return { key, kind: 'date', date: d, seed: `聽日 ${mdLabel(d.day)} ${d.time} 你同用戶約咗去${where}。但係${POSTPONE}。用 date_plan.action = "reschedule" 填新日子（YYYY-MM-DD）同 reason。1–3 個泡泡。` };
        return { key, kind: 'date', date: d, seed: `聽日 ${mdLabel(d.day)} ${d.time} 你同用戶約咗去${where}。你而家 send 兩套衫俾佢揀：兩個 photo bubble（鏡 selfie 或者衫擺喺床上；photo_scene 寫清楚套衫），然後問佢邊套好。date_details.outfit_options 用英文簡短描述兩套衫（例如 "cream knit cardigan, pleated midi skirt, white sneakers"）。` };
      }
    }
    // 當日現場：只做最新到期嘅一段
    if (live && !(d.fast && done >= steps.length)) {
      if (d.fast && !d.push) continue; // 等你撳「繼續」
      let due = -1;
      if (d.fast) due = done;
      else STAGES.forEach((s, i) => { if (ts >= start + s.at) due = i; });
      if (due >= 0 && due >= (d.stage || 0)) {
        const missed = due > done ? `之前一段佢未見到（${after.slice(done, due).join('、')}），用半句帶過就得${due === 3 && done <= 2 ? '，再補 send 一張今日最靚嘅相' : ''}。` : '';
        const step = steps[due];
        const table = st.stage === 'together' && !!feastFor(c, d);
        const n = step === 1 ? 0 : step === 3 && !table ? 1 : -1; // 途中兩個選擇；飯局得席上嗰條問題
        if (table) d.fun ||= { mid: '', end: '' }; // 飯局本身已經夠熱鬧
        ensureDateFun(c, st, d, user);
        const fun = funStage(c, st, d, step);
        return { key: `date-live-${d.id}-${due}`, kind: 'date', date: d, stage: due, seed: `你而家同用戶喺${where}約會緊（當面一齊）。呢啲係你喺現場 send 俾佢嘅訊息同相（好似一齊出街時喺 chat 互 send 相、講悄悄話），唔好當佢唔喺度。${wear}。${picked}${missed}今次：${d.met && due === 0 ? MET : step > 3 ? stepText(step, st) : stageText(d, step, c, st)}${due === 0 ? startNote(d) + paceNote(d) + (debtStep(st, d) || wishNote(st)) : ''}${step === 3 && steps[due + 1] === 5 ? '未真係散，唔好講再見。' : ''}${funNotes(c, d)}${fun ? fun.seed : table && n >= 0 ? '最後：play.ask 填席上嗰個人問佢嗰條問題（連名，例如「阿爸：『……？』」）同 2–3 個短選項，冇標準答案，各人會有唔同反應；app 會顯示選擇卡，泡泡唔使列出選項。' : n >= 0 ? `最後等佢揀：play.ask 填一條同現場情況有關、有趣嘅問題同 2–3 個短選項（${n ? '臨走之前做啲咩' : '例如突然落雨避去邊、兩間舖揀邊間、排唔排隊'}），各有唔同後果；app 會顯示選擇卡，泡泡唔使列出選項。` : ''}`, ...(fun ? { ask: fun.ask } : n >= 0 ? { ask: { kind: 'date', ref: d.id, n, ...(table ? { fallback: feastAsk(c, d) } : {}) } } : {}) };
      }
    }
    // 完咗之後：講返。錯過咗過程（冇開 app）就連過程一齊補返，再補一張相
    const wrap = live ? d.fast && d.push && done >= steps.length : ts >= end + (d.fast ? 0 : 30 * MIN) && hk.hour >= 9;
    if (wrap && ts < end + CATCHUP_DAYS * DAY) {
      const key = `date-after-${d.id}`;
      if (!st.occasions[key]) {
        const n = Math.round((Date.parse(hk.date) - Date.parse(d.day)) / DAY);
        const when = n <= 0 ? '今日' : n === 1 ? '琴日' : `${mdLabel(d.day)}`;
        const gap = done < 3 ? `佢未見到你哋約會嘅${done === 0 ? '過程' : `後半（${after.slice(done).join('、')}）`}，今次補返：用 2–5 個泡泡講返去到之後點、中間最好笑或者最特別嗰下、點收尾，再 send 一張最重要嘅相（佢幫你影嗰張：photo_by_user = true、photo_shows_face = true；${wear}）。唔好代佢作佢講過嘅說話，**唔好怪佢冇出現或者冇覆**。${d.kind ? `呢次係「${KIND_LABEL[d.kind]}」：${feastStage(c, st, d, 0) ? [0, 1, 2, 3].map((i) => feastStage(c, st, d, i)).join(' ') : KIND_STAGES[d.kind].join(' ')}` : ''}` : '1–3 個泡泡。';
        return { key, kind: 'date', date: d, after: true, seed: `${when}你同用戶去咗${where}約會${live ? '，啱啱散' : ''}。${live ? '你哋仲喺門口／車站，呢度係當面講再見嗰一刻，唔好講到已經返到屋企：用你性格講返今日（可以扮唔在乎但其實好開心）' : '用你性格講返（例如返到屋企話好開心、或者扮唔在乎但其實好開心）'}，一定要講一個好具體嘅細節或者瞬間。${picked}${gap}${funNotes(c, d).replace('唔好自己講穿，但可以真係試做、露少少馬腳；佢直接估中就認。佢唔舒服或者唔想就算。', '佢未估過，而家可以自己爆出嚟，照實講成唔成功。')}${carryNote(d)}${debtNotes(st).replace(/^- /, '')}${TICKET_SEED}date_details.next_wish 用一句寫低你下次想同佢做嘅一樣嘢（由今日真係發生過嘅事而嚟，冇就空）。date_details.highlight 用一句寫低嗰個瞬間；date_details.new_place 填「${d.place}」。` };
      }
    }
    // 過咗七日都冇返嚟：靜靜當完成，但一樣記住
    if (!live && ts >= end + CATCHUP_DAYS * DAY) finishDate(st, d, ts);
  }
  return null;
}

// 今日嘅選擇有回響，但冇「揀錯」
function carryNote(d) {
  const x = [...(d.choices || []), d.fun?.turn && `轉咗去「${d.fun.turn}」`, d.fun?.fixed].filter(Boolean);
  return x.length ? `佢今日揀過：${x.join('；')}。揀其中一樣，令散場呢刻真係因為佢咁揀先會咁（一個動作、一樣帶走咗嘅嘢，或者票尾分數嘅原因）。冇揀錯呢回事，唔好因此扣好感或者怪佢。` : '';
}

function finishDate(st, d, ts) {
  if (d.status !== 'planned') return;
  d.status = 'done';
  finishFeast(st, d, ts);
  if (d.reopened) return; // 之前已經記低咗
  addPlace(st, d.newPlace || d.place, d, ts);
  st.memories ||= [];
  addMemory(st, { text: `${mdLabel(d.day)}同用戶去咗${d.place}${d.activity ? `（${d.activity}）` : ''}${d.highlight ? `：${d.highlight}` : '約會'}`, category: 'us', importance: d.highlight ? 5 : 4 }, () => Math.random().toString(36).slice(2, 10) + ts.toString(36).slice(-4));
}

export function markDateSpecialDone(st, sp, ts = Date.now()) {
  const d = sp.date;
  if (sp.glow) { d.glowAt = 0; d.glowed = ts; if (st.couple?.last) st.couple.last.night = ts; return; }
  if (d) d.push = false;
  if (sp.stage === 0) { const x = openDebts(st).find((y) => y.date !== d.id && y.raised < 2); if (x) x.raised += 1; }
  if (sp.stage != null) {
    d.stage = sp.stage + 1;
    if (d.fast) d.fastAt = ts;
  } else {
    st.occasions[sp.key] = ts;
    if (sp.after) { if (isLive(d, ts)) planGlow(d, ts); finishDate(st, d, ts); }
  }
}

// ── 舊相回憶（一個月／三個月／半年／一年前今日；否則偶然揀一張舊相）──
export function dueThrowback(c, st, all, ts = Date.now(), rnd = Math.random) {
  ensureTogether(st);
  const hk = hkNow(ts);
  if (hk.hour < 11 || hk.hour >= 22) return null;
  if (st.lastThrowbackAt && ts - st.lastThrowbackAt < 10 * DAY) return null;
  // 每日只揀一次（結果記低，等 app 真係 send 嗰陣攞返同一張）
  const tc = st.throwbackChecked;
  if (tc?.date === hk.date) {
    const m = tc.id && all.find((x) => x.id === tc.id);
    return m && !st.occasions[`throwback-${m.id}`] ? throwbackOf(m, hk, ts) : null;
  }
  const photos = all.filter((m) => m.role === 'char' && m.type === 'photo' && m.photo?.url && !m.photo.throwback && ts - m.ts >= 28 * DAY);
  if (!photos.length) return null;
  const monthsAgo = (m) => {
    const a = hkNow(m.ts).date;
    if (a.slice(8) !== hk.date.slice(8)) return 0;
    return (+hk.date.slice(0, 4) - +a.slice(0, 4)) * 12 + (+hk.date.slice(5, 7) - +a.slice(5, 7));
  };
  let pick = photos.find((m) => [12, 6, 3, 1].includes(monthsAgo(m)));
  if (!pick && rnd() < 0.15) pick = photos[Math.floor(rnd() * photos.length)];
  st.throwbackChecked = { date: hk.date, id: pick?.id || null };
  return pick ? throwbackOf(pick, hk, ts) : null;
}

function throwbackOf(pick, hk, ts) {
  const a = hkNow(pick.ts).date;
  const n = a.slice(8) === hk.date.slice(8) ? (+hk.date.slice(0, 4) - +a.slice(0, 4)) * 12 + (+hk.date.slice(5, 7) - +a.slice(5, 7)) : 0;
  const ago = n === 12 ? '一年前今日' : n ? `${n} 個月前今日` : `${Math.round((ts - pick.ts) / DAY)} 日前`;
  return {
    key: `throwback-${pick.id}`,
    kind: 'throwback',
    photo: pick,
    seed: `你啱啱 send 返一張舊相俾用戶（${ago}，${mdLabel(hkNow(pick.ts).date)}）：「${pick.photo.scene}」，當時你講：「${str(pick.text).slice(0, 60)}」。跟住用你性格講返嗰日嘅事（例如「記唔記得呢日？」、嗰日發生咩），1–2 個 text 泡泡；唔好再 send 新相。`,
  };
}

// ── 你對佢啲相嘅反應 ─────────────────────────────
export const PHOTO_REACTIONS = {
  love: { label: '😍 好靚', text: '好靚呀 😍' },
  more: { label: '📸 再影一張', text: '再影多張嚟睇吓 📸' },
  outfit: { label: '👗 呢件衫正', text: '呢件衫好襯你 👗' },
};
export function addPhotoPref(st, m, kind, ts = Date.now()) {
  ensureTogether(st);
  st.photoPrefs.push({ scene: str(m.photo?.scene).slice(0, 80), kind, face: !!m.photo?.showsFace, at: ts });
  st.photoPrefs = st.photoPrefs.slice(-15);
}

// ── 俾 prompt 嘅段落 ─────────────────────────────
export function togetherNotes(c, st, user, ts = Date.now()) {
  ensureTogether(st);
  const out = [];
  const live = liveDate(st, ts);
  const up = activeDates(st).filter((d) => endOf(d) > ts && d !== live).sort((a, b) => hkTs(a.day, a.time) - hkTs(b.day, b.time));
  out.push(`# 約會
- 用戶約你出街：按你性格同作息回應：可以即刻答應、提議你自己想去嘅地方或者活動、或者因為撞咗（返工、有約、病）提議第二日。真係傾掂日子同時間先用 date_plan.action = "plan"（day 用 YYYY-MM-DD 實際日期，time 用 HH:MM）；未定實就繼續傾，action 用 "none"。
- 地點唔使準確：佢講「KFC」「麥記」「附近食嘢」「你屋企樓下」已經係答案，place 就填佢講嗰個。**唔准問鋪名、店名、邊間分店、地址**；真係要揀分店，你自己講一間大家方便嘅區就得（講街名、港鐵站或者地標，即刻講，唔好話等陣俾；唔好作門牌或者營業時間）。
- 約嘢最多問一條，而且淨係問日子或者時間；佢冇講就你直接提議一個（「七點？」），佢冇反對就當傾掂。佢想而家去，就當即日。傾掂就講期待、寸佢揀嘅嘢，唔好再核對。
- 改期／取消只係真係有事先做，好少有；改咗要自己補返。
- 用戶揀咗衫（之前你 send 咗兩套），就用 date_details.outfit_chosen 用英文寫低佢揀嗰套。
${up.length ? up.map((d) => `- 已約：${mdLabel(d.day)} ${d.time} ${d.place}${d.activity ? ' ' + d.activity : ''}${d.outfit.chosen ? `｜用戶揀咗你著：${d.outfit.chosen}` : d.outfit.options.length ? '｜你 send 咗兩套衫，等緊佢揀' : ''}`).join('\n') : '- 暫時冇約'}`);
  if (live) out.push(`# 你哋而家約會緊（當面）
喺${live.place}${live.activity ? `（${live.activity}）` : ''}${live.kind ? `｜${KIND_LABEL[live.kind]}` : ''}，去到「${dateStep(live)}」。佢講嘅嘢就係當面講或者即場做，照咁反應；佢提議轉地方、做第二樣、講咗心事，都會真係改變今晚點行。唔好自己跳到散場。${funNotes(c, live)}${live.choices?.length ? `今日揀過：${live.choices.join('、')}。` : ''}${feastNote(c, st, live)}`);
  const early = earlyNotes(st, ts);
  if (early) out.push(early);
  if (st.stage === 'together') out.push(`- 一齊之後先有嘅約會，你可以主動提（date_plan.kind 要填）：${dateIdeas(c, st).map((x) => `${x.kind} = ${x.place}（${x.note}）`).join('；')}`);
  const done = st.dates.filter((d) => d.status === 'done').slice(-4);
  if (done.length) out.push(`- 之前約會：${done.map((d) => `${mdLabel(d.day)} ${d.place}${d.highlight ? `（你記得：${d.highlight}）` : ''}${ticketLines(c, d).length ? `［票尾：${ticketLines(c, d).map((x) => x[1]).join('｜')}］` : ''}`).join('；')}${done.some((d) => d.ticket) ? '\n  票尾入面嘅「你」= 用戶、「佢」= 你自己。間中可以攞返出嚟笑佢，唔好次次提。' : ''}`);
  const debts = debtNotes(st);
  if (debts) out.push(debts);
  if (st.places.length) out.push(`# 我哋嘅地方\n${st.places.slice(-8).map((p) => `- ${p.name}（${p.visits} 次，第一次 ${mdLabel(p.first)}${p.note ? `；${p.note}` : ''}）`).join('\n')}\n可以自然咁提返，例如「下次再去嗰間」。`);
  // 佢擺住嘅嘢：見 box.js
  const prefs = st.photoPrefs.slice(-8);
  if (prefs.length) {
    const by = (k) => prefs.filter((p) => p.kind === k).map((p) => `「${p.scene}」`).slice(-3).join('、');
    out.push(`# 用戶對你啲相嘅反應\n${[by('love') && `- 佢話好靚：${by('love')}`, by('more') && `- 佢叫你再影：${by('more')}`, by('outfit') && `- 佢讚你件衫：${by('outfit')}`].filter(Boolean).join('\n')}\n之後 send 相可以多啲佢鍾意嗰類，但唔好次次一樣。`);
  }
  if (user?.fuzzyMemory !== false) out.push('# 記憶模糊\n標咗「（模糊）」嘅記憶你唔太肯定：要提就用問嘅語氣確認（例如「係咪你話過…？」），唔好講到好肯定；用戶更正你就接受。重要嘅事、📌 嘅事一定記得清楚。');
  return out.join('\n\n');
}

// 記憶模糊：好耐冇提、唔重要嘅小事會慢慢淡；重要嘅、提過多次嘅、📌 同「一定記得」永遠唔會
export const isFuzzy = (m, user, ts = Date.now()) => user?.fuzzyMemory !== false && !m.pinned && !isCore(m) && (m.uses || 0) < 2
  && ((m.importance || 3) <= 2 ? ts - (m.updated || m.ts || ts) > 45 * DAY : (m.importance || 3) === 3 && m.category === 'event' && ts - (m.updated || m.ts || ts) > 150 * DAY);

export const TOGETHER_FORMAT = `"date_plan": {"action": "none|plan|reschedule|cancel", "day": "YYYY-MM-DD", "time": "HH:MM", "place": "", "activity": "", "kind": "home|friends|family|festival|trip，普通約會留空", "reason": ""},
  "date_details": {"outfit_options": [], "outfit_chosen": "", "souvenir": "", "highlight": "", "new_place": "", "ticket_quote": "", "ticket_score": 0, "ticket_why": "", "next_wish": "", "debt_paid": [], "table": ""（飯局叫你填先填）},`;
