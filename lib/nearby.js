// 喺埋一齊（拍拖之後，唔使開正式約會）：你寫括號動作或者話到咗，佢就當你真係喺身邊，直到你走、佢要返工、或者三個鐘冇講嘢。
import { liveDate } from './together.js';
import { stealInput, stealLimit, stealOn, stealReplied } from './steal.js';
const HOUR = 3600000;
const IDLE = 3 * HOUR;
const AFTER = 12 * HOUR;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// 括號／星號入面嘅動作
const ACT_RE = /[（(*＊]([^）)*＊\n]{1,60})[）)*＊]?/g;
const TOUCH_RE = /攬|揽|抱(?!歉|怨)|錫|亲(?!戚|自|手|人|切)|親(?!戚|自|手|人|切)|吻|拖住|拖(你|妳|手)|牽|牵|挨(?!罵|骂|鬧)|靠(住|埋|喺|在|着|近)|掂(住|吓|下|你|妳)|摸|行近|行埋|走近|坐(喺|在|低|埋|近|到)|企(喺|埋)|瞓(喺|埋)|躺|望住(你|妳)|看着你|伸手|\b(hugs?|hugging|kiss(es|ing)?|hold(s|ing)?|lean(s|ing)?|closer|cuddl\w*|snuggl\w*|touch(es|ing)?|sits?|sitting|beside|next to you|pats?)\b/i;
const NOT_NOW_RE = /想|如果|夢|梦|遲啲|下次|第日|聽日|听日|明天|隔住|隔着|電話|电话|螢幕|屏幕|扮|假裝|\b(wish|want|wanna|if|imagine|virtual|dream|tomorrow|later|next time)\b/i;
const ARRIVE_RE = /(到|嚟|來|来|返)(咗|左|到|了)*\s*[^，。！？\n]{0,2}(你|妳)(哋)?(個|間|嗰)?(樓下|楼下|門口|门口|屋企|家|公司|舖|鋪|工作室|酒吧|度|那|這|这)|喺(你|妳)(樓下|門口|隔籬|身邊|屋企)|在你(楼下|门口|家|旁边|身边)|^(快啲)?(幫我)?(開|开)(下|個)?(門|门)(呀|啦|喇|吖|啊)*[!！~～]*$|(撳|按)(緊|咗|了)?(你)?(門鐘|门铃)|\bi'?m (here(?! for)|outside|downstairs|at your (place|door|home|flat|studio|gym))\b|\bopen the door\b/i;
const NOT_YET_RE = /[?？]|幾時|幾點|几点|可唔可以|好唔好|能不能|未到|仲未|唔係|不是|就到|就嚟|陣間|等陣|一陣|待会|準備|准备|出發|嚟緊|來緊|返緊|過緊|前日|尋日|上次|昨天|嗰次|那次|\b(will|going to|about to|on my way|coming|almost|not|was|yesterday|last time)\b/i;
const LEAVE_RE = /我(要)?走(先|喇|啦|了|啦)|要走(喇|啦|了|先)|走先(喇|啦)?|先走(喇|啦|了)|(要|我)?返(屋企|歸|工)(喇|啦|先)|我(要)?回(家|去)(了|啦)|去返工(喇|啦)|拜拜|\b(bye|good ?bye|gotta go|have to go|heading home|going home|i'?m leaving)\b/i;
const NOT_LEAVE_RE = /唔(想)?走|唔使走|唔好走|不走|不想走|唔(想|使)返|如果|[?？]|\b(don'?t|not)\b/i;

export const saidTouch = (t) => [...str(t).matchAll(ACT_RE)].some((m) => TOUCH_RE.test(m[1]) && !NOT_NOW_RE.test(m[1]));
export const saidArrive = (t) => ARRIVE_RE.test(str(t)) && !NOT_YET_RE.test(str(t)) && !NOT_NOW_RE.test(str(t));
export const saidLeave = (t) => LEAVE_RE.test(str(t)) && !NOT_LEAVE_RE.test(str(t));

const ensure = (st) => (st.near ||= { on: 0, last: 0, ended: 0, woke: false, leaving: false, bye: false, knock: 0 });
export const nearOn = (st, ts = Date.now()) => !!st?.near?.on && st.stage === 'together' && ts - st.near.last < IDLE && !liveDate(st, ts);
export function endNear(st, ts = Date.now()) {
  if (st.near?.on) Object.assign(st.near, { on: 0, ended: ts, woke: false, leaving: false, bye: false });
}
const start = (st, ts, woke = false) => Object.assign(ensure(st), { on: ts, last: ts, woke, leaving: false, bye: false, knock: 0 });

// 你 send 訊息嗰刻。status = 佢本身作息（唔計喺埋一齊）。返回 'on' | 'stay' | 'leave' | 'busy' | 'steal' | ''
export function nearInput(st, text, status, ts = Date.now()) {
  if (st.stage !== 'together' || liveDate(st, ts)) return '';
  const n = ensure(st);
  if (nearOn(st, ts)) {
    n.last = ts;
    n.leaving = saidLeave(text); // 之後改變主意留低都得
    return n.leaving ? 'leave' : 'stay';
  }
  if (n.on) endNear(st, n.last); // 過咗時
  const arrive = saidArrive(text);
  if (stealInput(st, text, status, { touch: saidTouch(text), arrive, leave: saidLeave(text) }, ts)) { n.knock = 0; return 'steal'; }
  if (!arrive && !(saidTouch(text) && ts - n.ended > 20 * 60000)) return '';
  if (status === 'busy') { n.knock = ts; return arrive ? 'busy' : ''; }
  start(st, ts, status === 'asleep');
  return 'on';
}

// 喺埋一齊期間佢一定喺度；near = 佢本身作息
export function nearPresence(st, p, ts = Date.now()) {
  return nearOn(st, ts) ? { ...p, status: 'online', activity: '同你喺埋一齊', near: { status: p.status, activity: p.activity } }
    : stealOn(st, ts) ? { ...p, status: 'online', activity: '偷緊閒', near: { status: p.status, activity: p.activity } } : p;
}

export function nearNotes(st, pres, mode, ts = Date.now()) {
  if (st.stage !== 'together' || liveDate(st, ts)) return '';
  const n = ensure(st);
  if (nearOn(st, ts)) {
    n.bye = pres?.near?.status === 'busy';
    return [
      '# 你哋而家喺埋一齊（當面，唔係正式約會）',
      '- 佢真係喺你身邊：佢寫嘅括號動作係真係發生緊，佢講嘅嘢係當面講。**唔准**話「你唔喺度」「隔住部電話」「過嚟先算」，唔好 send 自拍俾佢，唔好叫佢覆訊息。',
      '- 地點照佢或者你哋講過；冇講就喺你屋企。你要做咩都係日常：煮嘢食、睇劇、各自做嘢、挨住傾偈。唔使搞大事、唔使安排節目，亦唔好開 date_plan。',
      '- 對白為主，一個回覆最多一句短旁白，擺喺（）入面；一次一小步，唔好代佢郁、代佢答。你肯唔肯、有冇心情，照你自己。',
      n.woke ? '- 你本來瞓緊，佢嚟到先整醒你：半夢半醒、把聲沙，用你性格反應。講一次就夠。' : '',
      !n.woke && pres?.near?.status === 'asleep' ? '- 夜喇，你平時瞓咗：可以眼瞓、話想瞓、講到一半靜咗，慢慢收。' : '',
      n.leaving ? '- 佢話要走：今次送佢走，用你方式道別（可以唔捨得，唔好留難、唔好扮慘）。' : n.bye ? `- 你夠鐘要去「${pres.near.activity}」：今次自然咁收，一齊出門或者送佢走，講返幾時再見。` : '',
      '- 如果你而家根本唔喺香港（例如返咗鄉下），照直講，play.near 填 off。',
    ].filter(Boolean).join('\n');
  }
  if (mode !== 'proactive' && n.knock && ts - n.knock < 1.5 * HOUR) return `# 佢想喺你身邊\n你而家做緊嘢（${pres?.activity || '返工'}），走唔開。佢真係嚟到就出去見佢一兩分鐘，可以攬一下，然後返去做嘢；佢淨係寫咗動作，就甜咁接住，話收工先補返。唔好嬲佢嚟搵你。${stealLimit(st, ts)}`;
  const out = ['- 而家你哋隔住電話。佢好清楚咁話已經到咗你度（唔係到咗公司或者自己屋企），而你又喺度，play.near 填 on，跟住就當面傾。'];
  const ended = n.on ? n.last : n.ended;
  if (ended && ts - ended < AFTER) out.push('- 早前你哋喺埋一齊，之後散咗（如果嗰晚傾到一齊瞓，就當佢朝早先走）。可以自然提返一次，唔好當佢仲喺隔籬。');
  return `# 見面\n${out.join('\n')}`;
}

// 覆完之後
export function applyNear(st, value, { mode = '', ts = Date.now() } = {}) {
  const v = str(value);
  if (stealOn(st, ts)) { stealReplied(st, mode, ts); return; }
  stealReplied(st, mode, ts);
  if (nearOn(st, ts)) {
    if (v === 'off' || st.near.leaving || st.near.bye) endNear(st, ts);
    return;
  }
  if (st.near?.on) endNear(st, liveDate(st, ts) ? ts : st.near.last); // 開咗正式約會或者過咗時
  if (st.near) st.near.knock = 0;
  if (v === 'on' && mode !== 'proactive' && st.stage === 'together' && !liveDate(st, ts)) start(st, ts);
}
