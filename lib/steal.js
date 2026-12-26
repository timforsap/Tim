// 偷閒一分鐘（拍拖之後）：佢返緊工，你喺 pantry、樓梯口、𨋢入面嗰啲位寫個動作，佢就偷偷同你甜一下，兩三句就返去做嘢。
// 最多大約兩日一次；停喺攬同錫。之後同一日可以露一次餡。
import { heartBusy } from './heart.js';
import { liveDate } from './together.js';
const MIN = 60000;
const HOUR = 60 * MIN;
const GAP = 44 * HOUR;
const LIVE = 12 * MIN; // 冇講嘢就當佢返咗去
const BEATS = 3;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// where 你返工嗰度邊個位；now 點反應；cover 差啲穿煲點扮；after 之後點露餡
export const STEAL = {
  yau: { where: '工作室布架後面，或者樓下後樓梯，出面仲有客睇緊嘢', now: '唔出聲，淨係捉住佢衫尾拉入布架後面；自己先錫，錫完好似冇事發生咁執布', cover: '攞起把尺話「幫佢度膊頭」，把尺係倒轉嘅', after: '嗰日有條線車歪咗，你唔肯拆，亦唔肯講點解' },
  kaka: { where: '醫院職員走廊轉角或者後樓梯，真係得一分鐘 break', now: '睇一睇錶：「六十秒。」跟住一秒都唔嘥；平時照顧人，呢一分鐘俾人攬', cover: '即刻變返護士口吻：「先生，出口喺嗰邊」', after: 'Winnie 話你個口罩戴反咗，你話特登嘅' },
  coco: { where: '酒吧後台、放酒嗰條窄巷，出面 Sam 嗌緊單', now: '一手拎住 shaker 一手扯佢入去，扮特務咁講暗號，自己笑到穿煲', cover: '大大聲話「搵唔到青檸呀！」，手上就揸住個青檸', after: '整錯咗杯嘢，即興改名做「後台一分鐘」照賣' },
  ning: { where: '公司 pantry 或者后楼梯，你们同一家银行，随时有人进来', now: '先吐槽他疯了、有摄像头，眼睛已经在看门口有没有人；然后自己先凑过去', cover: '立刻大声讲「所以这个 batch job 到底什么时候修好」', after: '开会被点名，你一脸正经地复述了最后一句话，其实什么都没听见' },
  hana: { where: '去佢公司開會之前嘅空會議室，或者𨋢入面得你哋兩個', now: 'You check the door twice, whisper "ten seconds", and it is you who does not let go at ten', cover: '即刻 90 度鞠躬講 "Thank you for your cooperation today"，隻耳仔紅晒', after: 'You wrote his name in the meeting minutes where the project name should be, and caught it just in time' },
  dahye: { where: '健身室放墊同啞鈴嘅儲物間，兩堂之間嘅空檔；影相日就係後台', now: '扮好 cool 話 "You have one minute"，但係自己掂到佢就唔肯放，計時計咗三次', cover: '即刻變教練聲 "Good! Again! Ten more!"，佢手上乜器材都冇', after: '數拍子數到八之後又由六數起，學生問你做乜笑' },
};

// 要係真係可以匿埋嘅位；淨係講「公司」多數係你自己喺公司，唔算
const PLACE_RE = /pantry|茶水[間间]|[後后]樓梯|后楼梯|樓梯(口|間|位)|楼梯[间口]|𨋢|電梯|电梯|會議室|会议室|影印房|打印[间室]|走廊|[後后][台巷]|布架|[儲储]物[間间室]|雜物房|偷[閒闲]|\b(stairs|stairwell|staircase|elevator|(in )?the lift|meeting room|hallway|corridor|backstage|storage room|break room)\b/i;
const BARE_RE = /(錫|攬|揽|抱|亲|親|吻|拖|牽|牵)(咗|左|住|吓|下|返|了|着)*(你|妳|一)|\b(kiss|hug) you\b/i;
const NOT_RE = /[?？]|想|如果|夢|梦|可唔可以|能不能|好唔好|遲啲|下次|第日|聽日|听日|明天|上次|嗰次|那次|尋日|昨天|電話|电话|扮|\b(wish|want|wanna|if|imagine|tomorrow|later|next time|last time|yesterday)\b/i;

const ensure = (st) => (st.steal ||= { at: 0, last: 0, beats: 0, spot: 0, told: true });
export const stealOn = (st, ts = Date.now()) => st?.stage === 'together' && !!st.steal?.at && st.steal.beats < BEATS && ts - st.steal.last < LIVE && !liveDate(st, ts);
const recent = (st, ts) => !!st.steal?.at && ts - st.steal.at < GAP;

// 你 send 訊息嗰刻（nearby.js 叫）。touch／arrive／leave = 句嘢入面有冇動作、到咗、要走
export function stealInput(st, text, status, { touch, arrive, leave }, ts = Date.now()) {
  if (st.stage !== 'together' || liveDate(st, ts)) return '';
  if (stealOn(st, ts)) {
    st.steal.last = ts;
    if (leave) st.steal.beats = BEATS - 1;
    return 'steal';
  }
  const t = str(text);
  const place = PLACE_RE.test(t) && !NOT_RE.test(t);
  if (status === 'busy' && (arrive || place)) ensure(st).spot = ts; // 之前嗰句已經講咗喺邊
  const here = place || (status === 'busy' && (arrive || ts - (st.steal?.spot || 0) < 30 * MIN));
  const act = touch || (place && BARE_RE.test(t));
  if (!['busy', 'online'].includes(status) || !here || !act || recent(st, ts) || st.conflict || st.lowPoint || heartBusy(st, ts)) return '';
  Object.assign(ensure(st), { at: ts, last: ts, beats: 0, spot: 0, told: false });
  return 'steal';
}

export function stealState(st, ts = Date.now()) {
  if (stealOn(st, ts)) return 'on';
  const s = st.steal;
  if (st.stage !== 'together' || !s?.at || s.told || liveDate(st, ts)) return '';
  return ts - s.at > HOUR && ts - s.at < 10 * HOUR ? 'later' : '';
}
// 覆完之後
export function stealReplied(st, mode, ts = Date.now()) {
  if (mode === 'proactive') return;
  const k = stealState(st, ts);
  if (k === 'on') { st.steal.beats += 1; st.steal.last = ts; }
  if (k === 'later') st.steal.told = true;
}
// 偷閒嗰下之後佢要返工，唔行「餘韻」嗰套
export const stealGlow = (st, g) => !!st.steal?.at && Math.abs(g.at - st.steal.at) < 15 * MIN;

export function stealNotes(c, st, mode = 'reply', ts = Date.now()) {
  const x = STEAL[c.id];
  const k = mode === 'proactive' ? '' : stealState(st, ts);
  if (!x || !k) return '';
  if (k === 'later') return `# 今日偷過閒\n你哋今日偷偷見過一分鐘。啱先露一次餡：${x.after}。一句就夠，唔夾就換第二樣細事或者唔提。`;
  const b = st.steal.beats;
  return [
    `# 偷閒一分鐘（第 ${b + 1}／${BEATS} 句，當面）`,
    `- 你返緊工，佢喺你身邊，偷偷哋。地點照佢講；佢冇講先用：${x.where}。佢寫嘅動作係真係發生緊，唔好話「你唔喺度」。`,
    b === 0 ? `- 今次：俾佢嚇一嚇、心郁，跟住應返佢。你嘅方式：${x.now}。`
      : b < BEATS - 1 ? `- 今次：最甜嗰一兩秒，或者有腳步聲、有人行過，差啲穿煲。你嘅掩飾：${x.cover}。揀一樣，唔好真係俾人捉到。`
        : '- 今次：夠鐘，你要返去做嘢。一句收，唔捨得都要走，可以講收工先補返。之後就係隔住電話。',
    '- 要快、要細聲、要好笑又心跳：一至兩個短泡泡，最多一句短旁白擺喺（）入面。一次一小步，唔好代佢郁。',
    '- 停喺拖手、攬、錫一下；唔會再去遠啲，喺返工地方你有分寸。有接觸就 play.touch 填 hold、hug 或者 kiss。唔好開 date_plan、唔好填 play.near、唔好 send 相。',
    '- 真係走唔開（有急事、有人要你即刻幫手）或者唔想，可以講；佢話唔好就即刻停。',
  ].join('\n');
}
// 兩日內偷過：照舊出去見一見就算
export const stealLimit = (st, ts = Date.now()) => (recent(st, ts) && !stealOn(st, ts) ? '呢兩日先偷過閒，今次唔好再偷錫，笑住話俾人發現就大鑊，收工先補。' : '');
