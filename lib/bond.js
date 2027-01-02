// 關係深化（純函數，claude.ai 版用）：
// 1. 四條線＋階段：信任、親密（= affinity）、了解、默契（欄位名仍然叫 rely）；階段 啱識 → 熟 → 好朋友 → 知己／曖昧 → 拍拖，每階段解鎖唔同行為
// 2. 「我哋嘅第一次」里程碑；紀念日會翻返出嚟講
// 3. 嗌交同和好（開關：off / mild 小拗撬即日和好 / real 真係嬲一兩日）
// 4. 佢對你嘅「理論」：佢慢慢形成對你嘅睇法，搵機會求證，你可以話啱唔啱
// 5. 你應承佢嘅嘢都會記住
// 6. 一齊做嘅長期計劃（追劇、讀書、挑戰、計劃旅行…）
// 7. 佢因為你慢慢改變
import { hkNow } from './time.js';
import { hash01 } from './human.js';
import { similarity } from './memory.js';
import { atLeast } from './unlock.js';
import { heartBusy } from './heart.js';

const DAY = 86400000;
const HOUR = 3600000;
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(+n) ? +n : 0));
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const sid = () => Math.random().toString(36).slice(2, 7);
const cleanId = (s) => str(s).replace(/^#/, '');
const mdLabel = (day) => `${+day.slice(5, 7)}月${+day.slice(8)}日`;

// ── 0. 初始化（舊數據按而家嘅親密度、記憶估返個起點） ──
export function ensureBond(st) {
  if (!st.bond) {
    const aff = st.affinity ?? 25;
    const mems = (st.memories || []).filter((m) => !m.outdated).length;
    st.bond = { trust: Math.round(clamp(20 + aff * 0.5, 0, 80)), know: Math.round(clamp(5 + mems * 0.4, 0, 70)), rely: Math.round(clamp(aff * 0.4, 0, 60)) };
  }
  st.milestones ||= [];
  st.theories ||= [];
  st.userPromises ||= [];
  st.projects ||= [];
  st.growth ||= [];
  st.conflictLog ||= [];
  st.conflict ??= null;
  st.nickname ??= '';
  st.stage ||= stageFor(st, false, 'new');
  st.stageAt ??= Date.now();
  st.unlockFloor ??= st.affinity ?? 25; // 轉用階段解鎖之前已經開咗嘅嘢，照保留
  return st;
}

// 每日上限：普通傾偈一日最多令每條線淨升 4 分（跌唔限；同日跌咗可以補返）。
// 和好、守承諾呢類大事另計。
export const DAILY_GAIN = 4;
export function capGain(st, key, delta, ts = Date.now()) {
  const date = hkNow(ts).date;
  if (st.gains?.date !== date) st.gains = { date };
  const net = st.gains[key] || 0;
  const d = delta > 0 ? Math.min(delta, Math.max(0, DAILY_GAIN - net)) : delta;
  st.gains[key] = net + d;
  return d;
}

// ── 1. 階段 ──
export const STAGES = {
  new: { rank: 0, label: '啱識', need: { aff: 0, trust: 0, know: 0 }, act: '仲係啱識：有禮、有好奇心、慢慢了解佢；唔會叫花名、唔講深入心事、唔會太黏。' },
  friend: { rank: 1, label: '熟', need: { aff: 35, trust: 35, know: 15 }, act: '已經熟：可以寸佢、講日常廢話、開始有你哋嘅笑話；心底嘢未會講好深。' },
  close: { rank: 2, label: '好朋友', need: { aff: 55, trust: 50, know: 35 }, act: '好朋友：會主動分享心事、會擔心佢、會要求佢都同你講心事；可以開始叫佢一個你改嘅花名（自然時先改，bond.nickname 填）。' },
  confidant: { rank: 3, label: '知己', need: { aff: 75, trust: 70, know: 55 }, act: '知己：講真心話、會直接批評佢（因為在乎）、佢 OT／on-call／維護夜你會等佢收工、會講「有你真好」呢類說話（用你性格講，唔好肉麻罐頭）。' },
  crush: { rank: 3, label: '曖昧', need: { aff: 70, trust: 60, know: 45 }, act: '曖昧：知己嗰啲之外，你對佢有心郁：會呷醋、會講有弦外之音嘅說話（唔露骨）、會假裝唔在乎但其實好在乎。' },
  // 唔會自動升到：一定要表白、用戶自己揀（lib/play.js）
  together: { rank: 4, label: '拍拖', need: { aff: 101, trust: 101, know: 101 }, act: '你同佢正式拍緊拖。自然啲、親密啲：會講掛住、講將來、講「我哋」；一樣有自己生活同脾氣，唔會變晒做情話機。會呷醋但唔控制、唔查佢行蹤。親密止於牽手、攬、錫呢類溫柔嘅描述，永不露骨。' },
};

function stageFor(st, spicy, current) {
  const b = st.bond;
  const v = { aff: st.affinity ?? 25, trust: b.trust, know: b.know };
  const meets = (k, slack = 0) => Object.entries(STAGES[k].need).every(([x, n]) => v[x] >= n - slack);
  const top = spicy ? 'crush' : 'confidant';
  const order = ['new', 'friend', 'close', top];
  let target = 'new';
  for (const k of order) if (meets(k)) target = k;
  const cur = STAGES[current] ? current : 'new';
  // 跌階段要明顯低過門檻（避免上上落落）；曖昧↔知己隨開關轉
  if (STAGES[target].rank < STAGES[cur].rank) {
    const curK = STAGES[cur].rank === 3 ? top : cur;
    if (meets(curK, 15)) return curK;
  }
  return target;
}

export function updateStage(st, user, settings, ts = Date.now()) {
  ensureBond(st);
  if (st.stage === 'together') return null; // 拍拖：唔會因為分數郁，淨係講清楚先會改
  const next = stageFor(st, !!settings?.spicy && !st.friendOnly, st.stage);
  if (next === st.stage) return null;
  const up = STAGES[next].rank > STAGES[st.stage].rank;
  if (heartBusy(st, ts)) return null; // 認真傾緊：唔升亦唔跌
  const prev = st.stage;
  st.stage = next;
  st.stageAt = ts;
  if (up) {
    addMilestone(st, `stage-${next}`, `我哋由「${STAGES[prev].label}」變咗「${STAGES[next].label}」`, ts);
    st.stagePending = next; // 等一個自然時刻講出嚟
  }
  return { from: prev, to: next, up };
}

// ── 2. 第一次 ──
export const FIRST_KEYS = {
  first_cry: '佢第一次喺我面前喊／講到好唔開心',
  first_miss_you: '第一次講掛住對方',
  first_nickname: '我第一次叫佢花名',
  first_heart_to_heart: '第一次傾到好深入嘅心事',
  first_confession: '第一次講出心底對佢嘅感覺',
};

export function addMilestone(st, key, text, ts = Date.now()) {
  ensureBond(st);
  text = str(text).slice(0, 120);
  if (!key || !text) return null;
  if (key !== 'other' && st.milestones.some((m) => m.key === key)) return null;
  if (key === 'other' && st.milestones.some((m) => m.key === 'other' && similarity(m.text, text) > 0.6)) return null;
  const m = { key, text, date: hkNow(ts).date, at: ts };
  st.milestones.push(m);
  st.milestones = st.milestones.slice(-60);
  return m;
}

// 自動偵測嘅第一次（每次回覆之後行）
export function autoMilestones(st, { msgs = [], ts = Date.now() } = {}) {
  ensureBond(st);
  const added = [];
  const add = (k, t, at = ts) => { if (st.milestones.some((m) => m.key === k)) return; const m = addMilestone(st, k, t, Math.min(at || ts, ts)); if (m) added.push(m); };
  const fp = msgs.find((m) => m.role === 'char' && m.type === 'photo');
  if (fp) add('first_photo', '我第一次 send 相俾佢', fp.ts);
  const up = msgs.find((m) => m.role === 'user' && m.type === 'photo');
  if (up) add('first_user_photo', '佢第一次 send 相俾我', up.ts);
  const late = msgs.find((m) => m.role === 'user' && (() => { const h = hkNow(m.ts).hour; return h >= 1 && h < 4.5; })());
  if (late && msgs.some((m) => m.role === 'char' && m.ts > late.ts)) add('first_late_night', '我哋第一次傾到凌晨', late.ts);
  const d = (st.dates || []).find((x) => x.status === 'done');
  if (d) add('first_date', `我哋第一次約會（${d.place || ''}）`, d.day ? Date.parse(d.day + 'T12:00:00+08:00') : ts);
  if ((st.revealedSecrets || []).length) add('first_secret', '我第一次同佢講我嘅秘密');
  if (st.capsule) add('first_capsule', '我寫咗封時間膠囊信俾佢', st.capsule.writtenAt);
  if (Object.keys(st.gifts || {}).length) add('first_gift', '我第一次幫佢準備禮物');
  if ((st.lessons || []).length) add('first_lesson', `我第一次教佢講我嘅語言（「${st.lessons[0].word}」）`, st.lessons[0].at);
  st.milestones.sort((a, b) => a.at - b.at);
  return added;
}

// 紀念日訊息：加埋「你記得嘅第一次」
export function bondExtra(st, sp) {
  if (!sp || !/^anni-/.test(sp.key || '')) return '';
  ensureBond(st);
  const ms = st.milestones.filter((m) => !m.key.startsWith('stage-')).slice(0, 8);
  if (!ms.length) return '';
  return `\n你記得你哋嘅第一次（揀一兩樣具體講返，例如「你記唔記得第一次……」）：\n${ms.map((m) => `- ${mdLabel(m.date)}：${m.text}`).join('\n')}`;
}

// ── 3. 嗌交同和好 ──
export const CONFLICT_MODES = { off: '唔會', mild: '小拗撬（即日和好）', real: '真係會嬲（最多一兩日）' };
const conflictMode = (user) => (CONFLICT_MODES[user?.conflicts] ? user.conflicts : 'mild');
const FADE = { mild: 8 * HOUR, real: 48 * HOUR };

// 今次回覆可唔可以由你開始一場拗撬（用戶真係講咗傷人嘢就唔使呢個 gate）
export function conflictAllowed(c, st, user, mode, ts = Date.now()) {
  ensureBond(st);
  const cm = conflictMode(user);
  if (cm === 'off' || st.conflict || heartBusy(st, ts) || mode !== 'reply') return false;
  if ((st.affinity ?? 0) < 35 || st.lowPoint) return false;
  const last = st.conflictLog.length ? st.conflictLog[st.conflictLog.length - 1].end || 0 : 0;
  if (ts - last < (cm === 'real' ? 10 : 7) * DAY) return false;
  const hk = hkNow(ts);
  return hash01(`${c.id}|${hk.date}|conflict`) < 0.12; // 大約十日有一日有機會
}

// 冇講清楚就淡咗
export function fadeConflict(st, user, ts = Date.now()) {
  ensureBond(st);
  const k = st.conflict;
  if (!k) return null;
  if (ts - k.since < FADE[conflictMode(user)] && conflictMode(user) !== 'off') return null;
  st.conflictLog.push({ ...k, end: ts, how: 'faded' });
  st.conflictLog = st.conflictLog.slice(-12);
  st.conflict = null;
  return k;
}

function applyConflict(c, st, x, user, ts, mem) {
  const cm = conflictMode(user);
  const action = str(x?.action);
  if (cm === 'off' || !action || action === 'none') return;
  const k = st.conflict;
  if (action === 'start' && !k) {
    if (heartBusy(st, ts)) return;
    const topic = str(x.topic).slice(0, 80);
    if (!topic) return;
    const severity = cm === 'mild' ? 1 : clamp(Math.round(+x.severity || 1), 1, 3);
    st.conflict = { topic, severity, since: ts, cool: ts + (cm === 'mild' ? 0.5 : severity * 3) * HOUR, eased: 0, reached: 0 };
    if (addMilestone(st, 'first_fight', `我哋第一次拗交：${topic}`, ts)) mem.push({ text: `我哋 ${mdLabel(hkNow(ts).date)} 第一次拗交：${topic}`, category: 'us', importance: 4 });
    return;
  }
  if (!k) return;
  if (action === 'ease') { k.eased += 1; return; }
  if (action === 'resolve') {
    // 真係嬲：冷靜期未過、又未軟化過，就只係軟化咗少少
    if (k.severity >= 2 && ts < k.cool && k.eased < 1) { k.eased += 1; return; }
    st.conflictLog.push({ ...k, end: ts, how: 'resolved' });
    st.conflictLog = st.conflictLog.slice(-12);
    st.conflict = null;
    st.bond.trust = clamp(st.bond.trust + (k.severity >= 2 ? 4 : 2), 0, 100);
    st.bond.know = clamp(st.bond.know + 1, 0, 100);
    addMilestone(st, 'first_makeup', `我哋第一次嗌完交和好（${k.topic}）`, ts);
    mem.push({ text: `我哋為「${k.topic}」拗過，之後講返掂`, category: 'us', importance: 3 });
  }
}

// 冷靜期過咗，佢會唔會主動行第一步（睇性格）
export function conflictReachDue(c, st, user, lastMsgTs, ts = Date.now()) {
  const k = st.conflict;
  if (!k || k.reached || conflictMode(user) !== 'real' || k.severity < 2) return null;
  if (ts < k.cool || ts - lastMsgTs < 3 * HOUR) return null;
  return { key: `conflict-reach-${k.since}`, kind: 'bond', bsub: 'conflict-reach', seed: `你哋早前為「${k.topic}」拗咗交，冷靜咗幾個鐘。用你嘅性格決定點做（${c.personality?.temper || ''}）：可以行第一步、可以扮冇事 send 啲嘢試探、可以講清楚你點解唔開心；唔好即刻當冇事發生，亦唔好再加劇。` };
}

// ── 4. 佢對你嘅理論 ──
export function addTheory(st, text, ts = Date.now()) {
  text = str(text).slice(0, 120);
  if (!text) return null;
  const last = st.theories[st.theories.length - 1];
  if (last && ts - last.at < 3 * DAY) return null; // 唔好成日加
  if (st.theories.some((t) => similarity(t.text, text) > 0.6)) return null;
  const t = { id: sid(), text, status: 'guess', at: ts };
  st.theories.push(t);
  st.theories = st.theories.filter((x) => x.status !== 'wrong').slice(-20).concat(st.theories.filter((x) => x.status === 'wrong').slice(-5));
  return t;
}

export function checkTheory(st, id, result, { byUser = false, ts = Date.now() } = {}) {
  const t = st.theories.find((x) => x.id === cleanId(id));
  if (!t || !['confirmed', 'wrong'].includes(result) || t.status === result) return null;
  const was = t.status;
  t.status = result;
  t.checkedAt = ts;
  if (byUser) t.byUser = true;
  if (result === 'confirmed' && was === 'guess') st.bond.know = clamp(st.bond.know + 2, 0, 100);
  if (result === 'wrong') st.bond.know = clamp(st.bond.know + 1, 0, 100); // 知道自己估錯都係了解多咗
  return t;
}

// ── 5. 你應承佢嘅嘢 ──
export function addUserPromise(st, p, ts = Date.now()) {
  const text = str(p?.text).slice(0, 120);
  if (!text || st.userPromises.some((x) => x.status === 'open' && similarity(x.text, text) > 0.6)) return null;
  const due = DATE_RE.test(str(p.due)) ? str(p.due) : '';
  const x = { id: sid(), text, due, status: 'open', at: ts };
  st.userPromises.push(x);
  st.userPromises = st.userPromises.filter((y) => y.status === 'open').concat(st.userPromises.filter((y) => y.status !== 'open').slice(-15)).slice(-30);
  return x;
}

export function settleUserPromise(st, id, status, { byUser = false, ts = Date.now() } = {}) {
  const p = st.userPromises.find((x) => x.id === cleanId(id));
  if (!p || p.status !== 'open' || !['kept', 'broken', 'dropped'].includes(status)) return null;
  p.status = status;
  p.settledAt = ts;
  if (byUser) p.byUser = true;
  if (status === 'kept') st.bond.trust = clamp(st.bond.trust + (byUser ? 1 : 3), 0, 100);
  if (status === 'broken') st.bond.trust = clamp(st.bond.trust - 3, 0, 100);
  return p;
}

const promiseOverdue = (p, today) => !!p.due && p.due < today;

// 冇講日子、過咗七日，或者過咗期三日都冇再提：當淡咗，唔扣分，佢唔會再追
export function tidyPromises(st, ts = Date.now()) {
  const cut = hkNow(ts - 3 * DAY).date;
  const old = (st.userPromises || []).filter((p) => p.status === 'open' && (p.due ? p.due < cut : ts - p.at > 7 * DAY));
  for (const p of old) Object.assign(p, { status: 'dropped', settledAt: ts, faded: true });
  return old.length;
}

// ── 6. 一齊做嘅計劃 ──
export const PROJECT_KINDS = { drama: { label: '一齊追劇', unit: '集' }, book: { label: '一齊讀書', unit: '章' }, challenge: { label: '挑戰', unit: '日' }, trip: { label: '計劃旅行', unit: '步' }, custom: { label: '一齊做', unit: '次' } };
export const PROJECT_IDEAS = {
  yau: [{ kind: 'custom', title: '一齊搵齊 10 樣深水埗怪嘢', total: 10 }, { kind: 'book', title: '一齊讀一本書，每晚一章', total: 12 }, { kind: 'custom', title: '一齊學煮一味屋企菜', total: 5 }],
  kaka: [{ kind: 'custom', title: '一齊行 5 條易行嘅山徑', total: 5 }, { kind: 'trip', title: '計劃一個週末去台灣', total: 6 }, { kind: 'drama', title: '一齊追一套劇（你揀）', total: 16 }],
  coco: [{ kind: 'custom', title: '一齊試 10 款冇酒精特調', total: 10 }, { kind: 'trip', title: '計劃去台北試酒吧', total: 6 }, { kind: 'custom', title: '一齊搵 8 間最正嘅宵夜', total: 8 }],
  ning: [{ kind: 'custom', title: '一齊試 8 間川菜，逐間評分', total: 8 }, { kind: 'book', title: '一齊讀一本書（你揀）', total: 12 }, { kind: 'trip', title: '計劃去成都食嘢', total: 6 }],
  hana: [{ kind: 'book', title: '一齊讀一本書，每晚一章', total: 12 }, { kind: 'custom', title: '一齊學 10 句書上冇教嘅日文', total: 10 }, { kind: 'trip', title: '計劃一次去日本嘅旅行', total: 6 }],
  dahye: [{ kind: 'drama', title: '一齊追一套韓劇（你揀）', total: 16 }, { kind: 'custom', title: '一齊搵全港最好食嘅辣炒年糕', total: 5 }, { kind: 'trip', title: '計劃去首爾玩', total: 6 }],
};

export function startProject(st, p, ts = Date.now()) {
  const title = str(p?.title).slice(0, 60);
  if (!title) return null;
  const active = st.projects.filter((x) => x.status === 'active');
  const same = active.find((x) => similarity(x.title, title) > 0.6);
  if (same) return same;
  if (active.length >= 3) return null;
  const kind = PROJECT_KINDS[p.kind] ? p.kind : 'custom';
  const x = { id: sid(), kind, title, total: clamp(Math.round(+p.total || 0), 0, 365), unit: str(p.unit).slice(0, 4) || PROJECT_KINDS[kind].unit, progress: 0, status: 'active', start: ts, lastAt: ts, log: [], by: p.by || 'char' };
  st.projects.push(x);
  st.projects = st.projects.filter((y) => y.status === 'active').concat(st.projects.filter((y) => y.status !== 'active').slice(-10));
  return x;
}

function applyProject(st, x, ts, mem) {
  const action = str(x?.action);
  if (!action || action === 'none') return;
  const title = str(x.title);
  if (action === 'start') {
    const p = startProject(st, { ...x, by: 'char' }, ts);
    if (p && p.start === ts) mem.push({ text: `我哋開始一齊「${p.title}」`, category: 'us', importance: 3 });
    if (p) addMilestone(st, 'first_project', `我哋第一次一齊做一樣嘢：${p.title}`, ts);
    return;
  }
  const active = st.projects.filter((p) => p.status === 'active');
  const p = (title && active.find((q) => similarity(q.title, title) > 0.45)) || (active.length === 1 ? active[0] : null);
  if (!p) return;
  const note = str(x.note).slice(0, 120);
  if (action === 'progress') {
    if (hkNow(p.lastAt).date !== hkNow(ts).date || p.progress === 0) p.progress += 1;
    if (p.total) p.progress = Math.min(p.progress, p.total);
    p.lastAt = ts;
    if (note) p.log.push({ date: hkNow(ts).date, text: note });
    p.log = p.log.slice(-20);
    if (p.total && p.progress >= p.total) action === 'progress' && finish(p);
  } else if (action === 'finish') finish(p);
  else if (action === 'drop') { p.status = 'dropped'; p.endAt = ts; }
  function finish(q) {
    q.status = 'done';
    q.endAt = ts;
    mem.push({ text: `我哋一齊完成咗「${q.title}」${note ? `：${note}` : ''}`, category: 'us', importance: 4 });
    addMilestone(st, 'first_project_done', `我哋第一次一齊完成一樣嘢：${q.title}`, ts);
  }
}

export function projectNudgeDue(c, st, ts = Date.now()) {
  const hk = hkNow(ts);
  if (hk.hour < 20 || hk.hour >= 23.5) return null;
  const active = st.projects.filter((x) => x.status === 'active');
  // 唔追人：所有計劃加埋一個星期最多提一次，啱啱做過都唔提
  if (!active.length || ts - Math.max(...st.projects.map((x) => x.nudgedAt || 0)) < 7 * DAY) return null;
  const p = active.filter((x) => ts - Math.max(x.lastAt || 0, x.start) >= 6 * DAY).sort((x, y) => x.lastAt - y.lastAt)[0];
  if (!p) return null;
  return { key: `proj-${p.id}-${hk.date}`, kind: 'bond', bsub: 'project', seed: `你突然諗起你哋一齊「${p.title}」（而家 ${p.progress}${p.total ? `/${p.total}` : ''} ${p.unit}）。輕鬆講一句同佢有關、你自己做咗／見到嘅嘢，等佢有興趣先接。唔好追進度、唔好問做咗未、唔好叫佢交證據；佢話唔想做就 bond.project.action = "drop"，冇所謂。1–2 個泡泡。` };
}

// ── 7. 佢因為你而改變（每週整理時考慮，最少 30 日一次） ──
export function growthInstruction(c, st, ts = Date.now()) {
  ensureBond(st);
  const met = (ts - (st.metAt || ts)) / DAY;
  const last = st.growth.length ? st.growth[st.growth.length - 1].at : st.metAt || ts;
  if (met < 30 || ts - last < 30 * DAY) return '';
  return `\n另外：諗吓識咗佢呢段時間，你有冇因為佢而有少少改變（例如本來唔講心事而家會講、本來硬頸而家學識讓步、多咗一個習慣）。要真係有根據（睇記憶同日誌），細細個就得，唔好戲劇化；冇就留空。填 "growth": "第一身一句：我…（因為佢…）"。你嘅原本性格：${c.personality?.core || c.tagline || ''}`;
}

export function applyGrowth(st, text, ts = Date.now()) {
  text = str(text).slice(0, 160);
  if (!text || st.growth.some((g) => similarity(g.text, text) > 0.6)) return null;
  const g = { text, date: hkNow(ts).date, at: ts };
  st.growth.push(g);
  st.growth = st.growth.slice(-12);
  return g;
}

// ── 每次回覆：套用 bond 欄位 ──
export function applyBondOutput(c, st, out, user, { ts = Date.now(), msgs = [] } = {}) {
  ensureBond(st);
  const x = out?.bond || {};
  const mem = [];
  st.bond.trust = clamp(st.bond.trust + capGain(st, 'trust', clamp(Math.round(+x.trust || 0), -2, 2), ts), 0, 100);
  st.bond.know = clamp(st.bond.know + capGain(st, 'know', clamp(Math.round(+x.know || 0), -2, 2), ts), 0, 100);
  st.bond.rely = clamp(st.bond.rely + capGain(st, 'rely', clamp(Math.round(+x.rely || 0), -2, 2), ts), 0, 100);
  const ms = x.milestone;
  if (ms && str(ms.text)) {
    const key = FIRST_KEYS[str(ms.key)] ? str(ms.key) : 'other';
    const m = addMilestone(st, key, ms.text, ts);
    if (m) mem.push({ text: m.text, category: 'us', importance: 4 });
  }
  const nick = str(x.nickname).slice(0, 12);
  if (nick && !st.nickname && STAGES[st.stage].rank >= 2) {
    st.nickname = nick;
    addMilestone(st, 'first_nickname', `我第一次叫佢「${nick}」`, ts);
  }
  if (str(x.theory_new)) addTheory(st, x.theory_new, ts);
  for (const t of Array.isArray(x.theory_checked) ? x.theory_checked : []) checkTheory(st, t?.id, str(t?.result), { ts });
  if (str(x.user_promise?.text)) {
    const p = addUserPromise(st, x.user_promise, ts);
    if (p) mem.push({ text: `佢應承咗我：${p.text}${p.due ? `（${p.due}）` : ''}`, category: 'promise', importance: 4 });
  }
  for (const id of Array.isArray(x.user_promise_kept) ? x.user_promise_kept : []) {
    const p = settleUserPromise(st, id, 'kept', { ts });
    if (p) mem.push({ text: `佢做到咗應承我嘅事：${p.text}`, category: 'us', importance: 3 });
  }
  for (const id of Array.isArray(x.user_promise_broken) ? x.user_promise_broken : []) settleUserPromise(st, id, 'broken', { ts });
  applyConflict(c, st, x.conflict, user, ts, mem);
  applyProject(st, x.project, ts, mem);
  autoMilestones(st, { msgs, ts });
  updateStage(st, user, st.settings, ts);
  return mem;
}

// ── 主動訊息：升階段、冷靜後行第一步、計劃提醒 ──
export function dueBondSpecial(c, st, user, lastMsgTs, ts = Date.now()) {
  ensureBond(st);
  const hk = hkNow(ts);
  const daytime = hk.hour >= 10 && hk.hour < 23;
  const reach = conflictReachDue(c, st, user, lastMsgTs, ts);
  if (reach) return reach;
  if (st.conflict) return null; // 拗緊交：唔好扮冇事咁 send 其他嘢
  if (st.stagePending && daytime) {
    const s = STAGES[st.stagePending];
    if (s) return { key: `stage-${st.stagePending}`, kind: 'bond', bsub: 'stage', seed: `你同佢嘅關係最近深咗（而家係「${s.label}」）。唔好講出呢個字眼；用一個細節自然咁表現出嚟，例如第一次主動講一樣你平時唔講嘅嘢、第一次講「同你傾偈好舒服」、或者（好朋友以上）第一次叫佢一個你改嘅花名。1–3 個泡泡。` };
  }
  return projectNudgeDue(c, st, ts);
}

export function markBondDone(st, sp, ts = Date.now()) {
  st.occasions ||= {};
  st.occasions[sp.key] = ts;
  if (sp.bsub === 'stage') st.stagePending = null;
  if (sp.bsub === 'conflict-reach' && st.conflict) st.conflict.reached = ts;
  if (sp.bsub === 'project') {
    const p = st.projects.find((x) => sp.key.startsWith(`proj-${x.id}-`));
    if (p) p.nudgedAt = ts;
  }
}

// ── 俾 prompt 嘅段落 ──
export function bondNotes(c, st, user, mode, ts = Date.now()) {
  ensureBond(st);
  const hk = hkNow(ts);
  const today = hk.date;
  const b = st.bond;
  const s = STAGES[st.stage] || STAGES.new;
  const days = Math.max(0, Math.floor((ts - (st.metAt || ts)) / DAY));
  const out = [`# 你哋嘅關係（用戶睇唔到呢啲數字，唔好講出嚟）
階段：${s.label}（識咗 ${days} 日）。信任 ${b.trust}｜親密 ${st.affinity}｜了解 ${b.know}｜默契 ${b.rely}（0–100）
${s.act}`];
  if (b.rely >= 60) out.push('你哋好有默契：佢講一半你就明，間中幫佢講完句嘢；用得返你哋先明嘅暗號同舊笑話，唔使解釋。估錯咗就笑住認。');
  else if (b.rely >= 30) out.push('你哋開始有默契：間中（唔好次次）接到佢未講完嘅嘢，或者一句帶返起舊笑話。');
  if (b.trust < 25) out.push('你對佢仲有保留：講自己嘅嘢會小心，佢講嘅嘢你未必全信。');
  if (st.nickname && !st.settings?.callUser && !(st.stage === 'together' && st.pet?.at && !st.pet.off)) out.push(`你叫佢「${st.nickname}」（你自己改嘅花名）。`);
  const k = st.conflict;
  if (k) {
    const cooling = ts < k.cool;
    out.push(`# 你哋拗緊交
為咗「${k.topic}」，嚴重程度 ${k.severity}/3，${Math.round((ts - k.since) / HOUR)} 個鐘前開始${k.eased ? `，你已經軟化咗 ${k.eased} 次` : ''}。
你嬲嘅方式：${c.personality?.temper || ''}。
${cooling && k.severity >= 2 ? '你仲未冷靜：佢道歉你會軟化少少（bond.conflict.action = "ease"），但唔會即刻當冇事。' : '佢真心道歉或者講清楚，你可以和好（bond.conflict.action = "resolve"），用你性格嘅方式收科；和好之後唔好再翻舊賬。'}
唔好冷暴力到傷害佢；佢講緊辛苦嘢（例如 on-call 出事）就先放低拗撬關心佢。`);
  } else if (conflictAllowed(c, st, user, mode, ts)) {
    out.push(`# 意見唔合（今次可選）
你有自己嘅價值觀。如果佢今次講嘅嘢真係同你諗法唔同、或者令你唔舒服（唔係為拗而拗），你可以唔順住佢、講出你嘅睇法，甚至有啲唔開心：bond.conflict = {"action": "start", "topic": "拗咩", "severity": 1–${user?.conflicts === 'real' ? 3 : 1}}。大部分時候都唔使。`);
  } else if (conflictMode(user) !== 'off') {
    out.push('如果佢講咗真係傷人嘅說話，你可以唔開心（bond.conflict.action = "start"）；否則唔好主動搞拗撬。');
  }
  const guesses = st.theories.filter((t) => t.status === 'guess').slice(-5);
  const sure = st.theories.filter((t) => t.status === 'confirmed').slice(-6);
  const wrong = st.theories.filter((t) => t.status === 'wrong').slice(-3);
  if (guesses.length || sure.length || wrong.length) {
    out.push(`# 你對佢嘅睇法
${sure.map((t) => `- ✓ ${t.text}`).join('\n')}${sure.length ? '\n' : ''}${guesses.map((t) => `- ？#${t.id} ${t.text}（未證實：搵自然時機求證，一次最多一個，唔好審問；佢答咗就填 theory_checked）`).join('\n')}${guesses.length ? '\n' : ''}${wrong.map((t) => `- ✗ 你以為「${t.text}」，但${t.byUser ? '佢話' : ''}唔係`).join('\n')}
證實咗嘅可以用嚟關心佢（例如佢講「都OK」你知其實唔OK）。`);
  } else if (atLeast(st, 35)) {
    out.push('# 你對佢嘅睇法\n你開始留意到佢嘅一啲習慣同性格（例如佢點樣掩飾攰）。有把握先喺 bond.theory_new 寫低一句觀察。');
  }
  const open = st.userPromises.filter((p) => p.status === 'open');
  if (open.length) {
    out.push(`# 佢應承過你嘅嘢
${open.map((p) => `- #${p.id} ${p.text}${p.due ? `（${p.due}）` : ''}${promiseOverdue(p, today) ? '｜過咗期未做：之前未提過先用你性格提佢一次（可以寸、可以失望、可以扮唔在乎），提過就唔好再提，唔好討債；佢有合理原因就體諒' : ''}`).join('\n')}
佢做到、或者睇對話明顯已經做咗，就填 user_promise_kept（唔使佢特登報告，亦唔好再問）；佢明確話唔做／完全冇咗件事先 user_promise_broken。`);
  }
  const projs = st.projects.filter((p) => p.status === 'active');
  if (projs.length) out.push(`# 你哋一齊做緊
${projs.map((p) => `- ${p.title}：${p.progress}${p.total ? `/${p.total}` : ''} ${p.unit}${p.log.length ? `｜上次：${p.log[p.log.length - 1].text}` : ''}${hkNow(p.lastAt).date === today ? '（今日做咗）' : ''}`).join('\n')}
${projs.some((p) => p.kind === 'drama' || p.kind === 'book') ? '劇／書嘅內容你唔知道真實細節：唔好作情節，以佢講為準。' : ''}`);
  if (st.growth.length) out.push(`# 你因為佢而有嘅改變\n${st.growth.slice(-4).map((g) => `- ${g.text}`).join('\n')}\n間中自己察覺到（例如「以前我唔會同人講呢啲」），唔好成日講。`);
  const firsts = st.milestones.filter((m) => !m.key.startsWith('stage-')).slice(-5);
  if (firsts.length) out.push(`# 你記得嘅第一次\n${firsts.map((m) => `- ${mdLabel(m.date)}：${m.text}`).join('\n')}`);
  return out.join('\n\n');
}

export const BOND_FORMAT = `"bond": {"trust": -2 至 2, "know": -2 至 2, "rely": -2 至 2（大部分時候 0；佢講心事／守信 → trust 升，佢敷衍／失約 → 跌；了解多咗佢 → know 升；rely = 默契：大家估中對方諗咩、接到個位、玩返舊笑話 → 升）,
    "milestone": {"key": "first_cry|first_miss_you|first_heart_to_heart|first_confession|other，冇就空", "text": "第一身：我哋第一次…"},
    "nickname": "",
    "theory_new": "",
    "theory_checked": [{"id": "#編號", "result": "confirmed|wrong"}],
    "user_promise": {"text": "用戶今次應承你之後會做嘅具體嘢；講笑、客氣、早啲瞓、陣間覆呢類唔算，冇就空", "due": "YYYY-MM-DD 或空"},
    "user_promise_kept": [], "user_promise_broken": [],
    "conflict": {"action": "none|start|ease|resolve", "topic": "", "severity": 1},
    "project": {"action": "none|start|progress|finish|drop", "title": "", "kind": "drama|book|challenge|trip|custom", "total": 0, "unit": "", "note": ""}},`;
