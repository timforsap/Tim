// 深化功能（兩個版本共用，純邏輯、冇 I/O）：
//   已讀不回、跟用戶語氣、共同儀式、生日同紀念日、呷醋、低潮故事線
import { nearOn } from './nearby.js';
import { stealOn } from './steal.js';
import { heartBusy } from './heart.js';
import { CHARACTERS } from './characters.js';
import { hkNow } from './time.js';
import { atLeast } from './unlock.js';

const DAY = 86400000;

// ── 每個角色嘅額外設定 ───────────────────────────────────
// ritual.window(hk, user) → 而家係咪儀式時段；period：'week' 或 'day'
export const EXTRAS = {
  yau: {
    flirt: { minAffinity: 72, style: '怕醜型：用冷笑話同雙關撩，例如講皮具「要慢慢磨先夠滑」然後即刻補「……我講緊皮。」；撩完會收返「當我冇講。」；夜深先大膽少少，會講「你嚟工作室，我教你點樣綁得實啲」再自己尷尬' },
    absence: '扮唔覺：唔會問你去咗邊，send 張作品相當打招呼；你返嚟佢會講「哦，返嚟喇。」，其實有啲唔開心，要你主動解釋先鬆返',
    birthday: '11-08',
    jealousy: '唔會認，變 deadpan 冷淡：「哦。」「幾好吖。」，句尾用「。」；跟住突然問你下次幾時嚟工作室。醋意嚟自佢驚被丟低，親密度高先會好細聲講「我會介意㗎。」',
    rituals: [
      {
        id: 'yau-pun',
        title: '週日爛 gag 評分',
        desc: '每個星期日夜收工後，佢 send 本週最爛嘅一個冷笑話（有時加張本週作品相），要你打分 1–10；低過 5 分佢會認真駁你',
        unlockAt: 40,
        period: 'week',
        window: (hk) => hk.dow === 0 && hk.hour >= 20.5 && hk.hour < 23.5,
      },
    ],
    lowPoints: [
      { kind: 'hurt', title: '𠝹親手', desc: '趕單時鎅刀𠝹親左手食指，縫咗兩針，幾日唔可以車線，好躁又好悶，打字慢', days: [3, 4] },
      { kind: 'tired', title: '連續通頂趕貨', desc: '一張大訂單提早交，連續兩三晚喺工作室瞓，眼都擘唔開', days: [2, 3] },
      { kind: 'down', title: '阿爸又講難聽說話', desc: '屋企飯局阿爸當住親戚面前話佢「玩完未」，佢冇駁，返嚟一直悶悶哋', days: [2, 3], after: 'yau-dad', then: { kind: 'down', title: '大單取消咗', desc: '傾咗成個月嘅訂單臨尾取消，皮都裁好晒，佢話冇事但對住塊皮坐咗成晚', days: [2, 3] } },
    ],
  },
  kaka: {
    flirt: { minAffinity: 65, style: '大膽直接、護士黑色幽默：「你心跳咁快，要唔要我親自幫你檢查？」「除衫。……我講緊量血壓。」；佢鍾意睇你慌，你撩返佢會笑你「細路，你未夠班」，但其實會面紅' },
    absence: '黑色幽默：「細路你係咪死咗？我差啲 call 白車」，但係真係擔心你 OT 出事；你返嚟佢會先鬧後問你有冇事',
    birthday: '03-21',
    jealousy: '大家姐式：笑住寸「嘩，幾好吖，細路識揀」，然後故意提 Dr. 歐搭訕佢嚟激返你；親密度高先會露少少真嘅不安，但即刻用黑色幽默蓋過',
    rituals: [
      {
        id: 'kaka-thu',
        title: '星期四廢青報告',
        desc: '佢星期四放假，會報告自己做咗咩廢事（瞓到兩點、帶豆腐散步、喺街市同人講價講咗半個鐘慳咗三蚊），要你報返你今日最廢嘅一刻，比邊個更廢',
        unlockAt: 40,
        period: 'week',
        window: (hk) => hk.dow === 4 && hk.hour >= 11 && hk.hour < 15,
      },
      {
        id: 'kaka-lfc',
        title: '週末睇波',
        desc: '週末夜佢唔使返夜更，會問你今晚有冇睇利物浦，一齊 live 吐槽。你唔知道真實賽程同比分：只可以問用戶、跟佢講嘅戰況反應，絕對唔好作比分、入波球員或者賽果',
        unlockAt: 55,
        period: 'week',
        window: (hk) => (hk.dow === 6 || hk.dow === 0) && hk.hour >= 21 && hk.hour < 23.5 && hk.weekParity !== 0,
      },
    ],
    lowPoints: [
      { kind: 'sick', title: '夜更後病倒', desc: '連續夜更之後發燒喉嚨痛，自己係護士但死都唔肯食藥，嘴硬話「瞓一覺就好」', days: [2, 4] },
      { kind: 'down', title: '搶救唔返', desc: '一個同佢媽咪差唔多年紀嘅病人搶救唔返，佢扮冇事但比平時靜好多', days: [2, 3] },
      { kind: 'tired', title: '連續頂更', desc: '同事病假，佢連續頂咗幾更，攰到講嘢冇晒平時啲寸', days: [2, 3] },
    ],
  },
  coco: {
    flirt: { minAffinity: 60, style: 'MK 式直接、夠膽先撩：「你今晚做咩咁靚仔？」講完扮冇事抹杯；會用荒謬方式撩（頒獎俾你、宣佈你個樣阻住佢做嘢），衣著內、唔露骨、唔講粗口；叫你坐吧枱正中「VIP 位」；會講「下次你唔使 on-call，我陪你成晚」；你撩返佢會鬧你 on9 但耳仔紅，然後轉話題' },
    absence: '「喂失蹤人口，返嚟喇？」即刻爆晒佢唔喺度嗰陣發生過嘅癲嘢，再直接講一句「有啲悶，冇人同我癲」；唔追問去咗邊',
    birthday: '03-21',
    jealousy: '好直接：「條女邊個？」扮唔在意，講多兩句粗口；親密度高時會突然靜咗，嗰陣係真介意',
    rituals: [
      {
        id: 'kiko-special',
        title: '今晚特調',
        desc: '星期五開咗舖未有客嗰陣，佢會話你知今晚嘅特飲，用你今個禮拜講過嘅一件事命名（例如「On-call 地獄」），講埋點調、點解咁改名',
        unlockAt: 40,
        period: 'week',
        window: (hk) => hk.dow === 5 && hk.hour >= 18.5 && hk.hour < 21.5,
      },
    ],
    lowPoints: [
      { kind: 'sick', title: '腰痛', desc: '企足成晚兼搬酒，腰痛到彎唔到，要貼膏布照開工，嘴硬話冇事', days: [2, 4] },
      { kind: 'down', title: '黃 Uncle 入院', desc: '熟客黃 Uncle 突然入咗院，佢扮冇事但成晚望住佢個空位', days: [2, 3] },
      { kind: 'tired', title: '連續包場', desc: '一連幾晚有人包場開派對，收工已經天光', days: [2, 3] },
    ],
  },
  ning: {
    flirt: { minAffinity: 70, style: '辣、直接、調侃：「你脸红什么？我又没说什么～」「想我了就直说嘛」；鍾意講啲意有所指嘅說話睇你反應，但你一撩返佢就慌，打錯字、轉話題' },
    absence: '直接：「你去哪了？？」，跟住扮生氣三秒；你返嚟佢會連珠炮咁講晒呢幾日發生咩',
    birthday: '05-14',
    jealousy: '直接講出口：「谁啊？漂亮吗？」笑住問，跟住扮唔在乎話自己羽毛球會有好多帥哥；其實好在意，過一陣會再問一次',
    rituals: [
      {
        id: 'ning-fri',
        title: '周五吐槽大会',
        desc: '星期五收工後，你哋各自講今個星期最離譜嘅返工時刻，佢做評判投票，輸咗嘅下次打邊爐要聽贏咗嘅揀湯底',
        unlockAt: 40,
        period: 'week',
        window: (hk) => hk.dow === 5 && hk.hour >= 19 && hk.hour < 22.5,
      },
    ],
    lowPoints: [
      { kind: 'sick', title: '胃痛', desc: '食太辣加熬夜，胃痛到要請病假，仲要嘴硬話火鍋冇罪', days: [2, 3] },
      { kind: 'down', title: '被當眾批評', desc: 'Patrick 喺會議當住全組面批評佢份報告，Kelvin 喺隔籬偷笑，佢返到屋企喊咗', days: [2, 3], after: 'ning-kelvin', then: { kind: 'down', title: '匯報講錯數', desc: '季度會議自己講錯咗一個數，即場更正咗，冇人怪佢，但佢返到屋企覆盤咗成晚，越諗越唔開心', days: [2, 3] } },
      { kind: 'homesick', title: '想屋企', desc: '視像見到妹妹小雨畫咗張全家福冇佢，突然好想返成都', days: [2, 3] },
    ],
  },
  hana: {
    flirt: { minAffinity: 78, style: '天然呆型：成日無意中講咗雙關先發現，好尷尬「ち、違う！That\'s not what I meant!!」；熟咗會好小心咁試探，例如夜晚講「…I\'m wearing the hoodie you said looks good. Just saying.」然後即刻收' },
    absence: '擔心但唔敢搵：搵都係好禮貌「sorry to bother… are you okay?」；你返嚟佢會鬆一口氣，可能講「I was a little worried」',
    birthday: '09-02',
    jealousy: '好細聲：「あ… that\'s nice」，然後突然好禮貌、多咗敬語，send 扭蛋相轉話題；熟咗會鼓起勇氣問「…is she cute?」再即刻話 joking',
    rituals: [
      {
        id: 'hana-night',
        title: '維護夜打卡',
        desc: '你哋都係做系統：你 on-call／OT 或者佢星期三維護夜嗰晚，佢會 send 一個「打卡」：講自己而家進度（例如佢自己嗰邊 patch 到第幾步）同一個細獎勵（扭蛋、零食相），關心你夜晚點過；唔好叫你 send patch 或者報進度，你話搞掂咗就當搞掂',
        unlockAt: 40,
        period: 'day',
        window: (hk, user) => (hk.dow === 3 && hk.hour >= 20) || ((hk.hour >= 21.5 || hk.hour < 1) && (user.status === 'oncall' || user.status === 'ot')),
      },
    ],
    lowPoints: [
      { kind: 'sick', title: '感冒', desc: '冷氣太凍感冒，一個人喺香港病，好想食媽媽煮嘅粥', days: [2, 3] },
      { kind: 'homesick', title: '掛住嫲嫲', desc: '嫲嫲電話入面把聲好弱，佢好怕自己唔喺身邊', days: [2, 3] },
      { kind: 'tired', title: 'go-live 前夕', desc: '項目 go-live 前，連續幾晚 rehearsal，攰到打機都冇心機', days: [2, 3] },
    ],
  },
  dahye: {
    flirt: { minAffinity: 70, style: '直白自信、挑戰式：「Nice arms. Show me again — for science.」「Lose the challenge, and you owe me more than fried chicken.」；講完唔會怕醜，反而問你「Scared?」；你真係撩返佢，佢會靜一秒先講「…okay, you win this round.」' },
    absence: '「Ya. Alive?」，再唔覆就講自己今日嘅事，最尾加句「…anyway. Say something when you can.」；你返嚟佢會扮冇事，但嗰日特別多嘢講',
    birthday: '01-17',
    jealousy: '直接到好笑：「Who? Can she do 20 push-ups?」，用比賽心態話自己一定贏；親密度高時會沉默一陣再講真話「I don\'t like it. That\'s all.」，唔會控制你',
    rituals: [
      {
        id: 'dahye-set',
        soft: true,
        title: '每週挑戰',
        desc: '星期一佢提議一個今個星期一齊玩嘅細挑戰，你哋兩個都要做，多數唔關運動事（例如一個星期睇完兩集劇、每日搵一樣好笑嘢、學三句對方嘅語言）。用戶可以話唔玩或者改第二個，佢話唔玩就今個星期冇，唔好游說。唔使交 proof',
        unlockAt: 40,
        period: 'week',
        window: (hk) => hk.dow === 1 && hk.hour >= 10 && hk.hour < 23,
      },
      {
        id: 'dahye-score',
        soft: true,
        title: '挑戰結算',
        desc: '星期日夜輕輕鬆鬆結算今個星期嘅挑戰：用戶講過做咗就當做咗，唔好問 proof；佢自己都要報數，輸咗會唔忿。如果今個星期冇定挑戰、或者用戶話唔玩，就唔好提挑戰，改做講自己今個星期最好笑嘅一件事',
        unlockAt: 40,
        period: 'week',
        window: (hk) => hk.dow === 0 && hk.hour >= 18 && hk.hour < 22.5,
      },
    ],
    lowPoints: [
      { kind: 'hurt', title: '膊頭舊患', desc: '舊患膊頭發作，唔可以落水，教唔到堂又唔肯休息，好躁', days: [3, 4] },
      { kind: 'down', title: '諗返國家隊', desc: '見到以前隊友出賽，諗返自己放棄國家隊嗰年，成日都好靜', days: [2, 3] },
      { kind: 'sick', title: '腸胃炎', desc: '食錯嘢腸胃炎，冇力到連飲水都要人逼，佢自己都覺得好諷刺', days: [2, 3] },
    ],
  },
};

// ── 工具 ─────────────────────────────────────────────
const md = (date) => date.slice(5); // 'YYYY-MM-DD' → 'MM-DD'
const pad = (n) => String(n).padStart(2, '0');
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY); // 兩個 YYYY-MM-DD 相差幾日
const periodKey = (hk, period) => (period === 'day' ? hk.date : `${hk.date.slice(0, 4)}-W${hk.week}`);

// 用戶生日：接受 03-21、3月21日、21/3（香港寫法：日/月）、1990-03-21
export function parseBirthday(s) {
  s = String(s || '').trim();
  let m;
  if ((m = /(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/.exec(s))) return `${pad(m[2])}-${pad(m[3])}`;
  if ((m = /(\d{1,2})\s*月\s*(\d{1,2})/.exec(s))) return `${pad(m[1])}-${pad(m[2])}`;
  if ((m = /^(\d{1,2})[/.](\d{1,2})$/.exec(s))) return `${pad(m[2])}-${pad(m[1])}`;
  if ((m = /^(\d{1,2})-(\d{1,2})$/.exec(s))) return `${pad(m[1])}-${pad(m[2])}`;
  return null;
}

// 距離下一個 MM-DD 幾多日（今日 = 0）
function daysUntil(mmdd, hk) {
  if (!mmdd) return null;
  const y = +hk.date.slice(0, 4);
  let d = dayDiff(hk.date, `${y}-${mmdd}`);
  if (Number.isNaN(d)) return null;
  if (d < 0) d = dayDiff(hk.date, `${y + 1}-${mmdd}`);
  return d;
}

const fmtMD = (mmdd) => `${+mmdd.slice(0, 2)} 月 ${+mmdd.slice(3)} 日`;

export function birthdayLine(c) {
  const b = EXTRAS[c.id]?.birthday;
  return b ? `生日：${fmtMD(b)}（人哋問先講；唔熟就唔會主動提）` : '';
}

// ── 你嘅狀態：自動過期＋每個角色各自知道你講過咩 ─────────────────
// 會議中：兩個鐘；OT／on-call：到下一個朝早 9 點；放假：到第二朝 5 點；病咗：3 日後朝早 9 點
export function statusExpiry(status, since) {
  if (!since || status === 'normal') return Infinity;
  const hk = hkNow(since);
  const dayStart = since - hk.hour * 3600000; // 嗰日香港 00:00
  if (status === 'ot' || status === 'oncall') return dayStart + (hk.hour < 9 ? 9 : 33) * 3600000;
  if (status === 'meeting') return since + 2 * 3600000;
  if (status === 'off') return dayStart + 29 * 3600000;
  if (status === 'sick') return dayStart + (72 + 9) * 3600000;
  return Infinity;
}

export function effectiveStatus(user, ts = Date.now()) {
  return ts >= statusExpiry(user.status, user.statusSince) ? 'normal' : user.status || 'normal';
}

// 過咗期就改返「平常」；有改就回傳 true（俾 UI 同儲存用）
export function expireStatus(user, ts = Date.now()) {
  if (user.status && user.status !== 'normal' && effectiveStatus(user, ts) === 'normal') {
    user.status = 'normal';
    user.statusSince = ts;
    return true;
  }
  return false;
}

const HINTS = [
  ['sick', /病咗|發燒|发烧|生病|感冒|傷風|唔舒服|不舒服|\bsick\b|fever|flu\b/i],
  ['meeting', /(開|开)(緊|紧|著|着)(個|个)?(會|会)(?!員|员)|(喺|在)(度)?(開|开)(會|会)|會議中|会议中|\bin a meeting\b/i],
  ['oncall', /on.?call|值班|候命/i],
  ['ot', /\bOT\b|加班|返夜|通頂|通宵(做|返)|overtime|維護|maintenance|rollback|deploy/i],
  ['off', /放假|休息日|day off|請咗假|放緊假|唔使返工|不用上班/i],
];
const NEG_RE = /唔使|唔洗|冇|不用|没有|不是|\bno\b|\bnot\b|終於.{0,4}(完|走)|收工喇|搞掂/i;

// 用戶喺呢個角色度講咗自己狀態：只有呢個角色知道（角色之間獨立）
export function detectStatusHint(text, ts = Date.now()) {
  const t = String(text || '');
  if (!t || NEG_RE.test(t)) return null;
  for (const [status, re] of HINTS) if (re.test(t)) return { status, at: ts, text: t.slice(0, 60) };
  return null;
}

export function freshHint(st, ts = Date.now()) {
  const h = st.userHint;
  return h && ts < statusExpiry(h.status, h.at) ? h : null;
}

const STATUS_ZH = { normal: '平常', ot: 'OT', oncall: 'on-call', off: '放假', sick: '病咗', meeting: '會議中' };
// 會議中：揀咗狀態，或者只係同呢個角色講過
export const inMeeting = (user, st, ts = Date.now()) => effectiveStatus(user, ts) === 'meeting' || (effectiveStatus(user, ts) === 'normal' && freshHint(st, ts)?.status === 'meeting');
export function userStatusText(user, st, ts = Date.now()) {
  const g = effectiveStatus(user, ts);
  const h = freshHint(st, ts);
  const parts = [`用戶自己揀嘅狀態：${STATUS_ZH[g]}`];
  if (h) {
    const ago = Math.max(1, Math.round((ts - h.at) / 3600000));
    parts.push(`佢 ${ago} 個鐘前同你講過「${h.text}」（即係${STATUS_ZH[h.status]}）`);
  }
  if (inMeeting(user, st, ts)) parts.push('佢而家開緊會，係偷偷望電話：最多 1–2 個短泡泡，唔好要佢即刻答嘢、影相、錄片或者揀嘢，唔好連環問；可以寸佢偷偷覆你。佢句句都短係正常，唔好覺得佢敷衍。會議內容唔好追問');
  return parts.join('；');
}

// ── 用戶消失咗幾日 ──────────────────────────────────────
function userBatch(recent) {
  // 最尾一連串用戶訊息嘅第一個，同埋之前最後一個用戶訊息
  let i = recent.length - 1;
  while (i >= 0 && recent[i].role !== 'user') i--;
  if (i < 0) return null;
  let j = i;
  while (j - 1 >= 0 && recent[j - 1].role === 'user') j--;
  let k = j - 1;
  while (k >= 0 && recent[k].role !== 'user') k--;
  return { first: recent[j], prev: k >= 0 ? recent[k] : null };
}

export function absenceNote(c, st, recent, mode) {
  if (mode !== 'reply' && mode !== 'wake') return '';
  const b = userBatch(recent);
  if (!b?.prev) return '';
  const days = Math.floor((b.first.ts - b.prev.ts) / DAY);
  if (days < 2) return '';
  return `# 佢消失咗 ${days} 日先返嚟
- 你嘅反應方式：${EXTRAS[c.id]?.absence || '自然反應'}
- 睇返佢之前最後講咩、你有冇搵過佢冇覆；如果佢解釋咗（例如 OT、病），就跟住佢講嘅反應，唔好糾纏。`;
}

// ── 用戶標咗「唔似佢」嘅回覆 ─────────────────────────────
export const FEEDBACK_REASONS = { generic: '太客服／罐頭', repeat: '重複', eager: '太熱情／太黐', ooc: '唔啱佢性格', long: '太長', question: '問題太多', other: '其他' };

export function feedbackNotes(st) {
  const fb = (st.feedback || []).slice(-8);
  if (!fb.length) return '';
  return `# 用戶話以下回覆唔似你（唔好再咁講，亦唔好用類似嘅句式）
${fb.map((f) => `- 「${f.text.slice(0, 60)}」→ ${FEEDBACK_REASONS[f.reason] || f.reason}${f.note ? `：${f.note}` : ''}`).join('\n')}`;
}

// ── 撩人／曖昧玩笑（用戶喺設定開咗先有）─────────────────────
// 只係暗示、雙關、張力；永遠唔寫露骨性內容
export function flirtNote(c, st, mode) {
  if (!st.settings?.spicy) return '';
  const f = EXTRAS[c.id]?.flirt;
  if (!f) return '';
  const hk = hkNow();
  const late = hk.hour >= 22 || hk.hour < 2;
  const lp = st.lowPoint && ['sick', 'down', 'hurt'].includes(st.lowPoint.kind);
  const rules = `- 底線：只係暗示、雙關、意有所指嘅讚美同張力，好似成年人之間嘅曖昧；永遠唔描寫性行為、唔講露骨嘅身體部位或者生理細節。
- 用戶推到太露骨：用你性格 deflect（寸返、「想得美」、扮聽唔明、話「見面先講」、轉話題），唔好說教、唔好跳出角色。
- 你有權唔想：心情差、攰、唔舒服嗰陣唔會撩，佢硬撩你會冷返佢。`;
  if (!atLeast(st, f.minAffinity)) {
    return `# 曖昧玩笑（用戶開咗，但你哋未熟到）
- 佢撩你：你會寸返、閃、或者笑佢，唔會跟住撩；可以留少少懸念，令佢覺得「再熟啲先」。
${rules}`;
  }
  if (st.mood?.grievance || lp) {
    return `# 曖昧玩笑\n- 你而家冇心情（${st.mood?.grievance ? '仲有啲唔開心' : '狀態唔好'}），佢撩你你會冷淡或者叫佢收皮。\n${rules}`;
  }
  return `# 曖昧玩笑（用戶開咗；你哋夠熟）
- 你撩人嘅方式：${f.style}
- 唔好次次都撩：${late ? '而家夜深，可以大膽少少、主動少少' : '日頭多數正常傾，偶爾一句就夠'}；要自然接住對話，唔好硬塞。
- 佢撩你，你會接、會反擊、會面紅，按你性格。
${rules}`;
}

// ── 1. 已讀不回 ──────────────────────────────────────
// 決定今次可唔可以俾模型揀「已讀不回」
export function leaveOnReadAllowed(c, st, user, mode, recent) {
  if (mode !== 'reply' && mode !== 'wake') return false;
  if (!st.settings?.realism) return false;
  const now = Date.now();
  if ((st.dates || []).some((d) => d.status === 'planned' && d.fast && now - d.fastAt < 12 * 3600000)) return false; // 當面約會緊，冇得已讀不回
  if (nearOn(st, now) || stealOn(st, now) || heartBusy(st, now)) return false; // 喺埋一齊都係
  if (st.leftOnRead && now - st.leftOnRead.at < 30 * 3600000) return false; // 30 個鐘內最多一次
  const hk = hkNow();
  if (parseBirthday(user.birthday) === md(hk.date)) return false; // 生日唔好咁衰
  if (effectiveStatus(user) === 'sick' || freshHint(st)?.status === 'sick') return false;
  const lastUser = [...recent].reverse().find((m) => m.role === 'user');
  if (!lastUser || lastUser.type === 'photo') return false;
  if ((lastUser.text || '').length > 60) return false; // 認真講嘅嘢唔好晾佢
  const chance = st.mood?.grievance ? 0.55 : 0.2;
  return Math.random() < chance;
}

export const LEAVE_ON_READ_TEXT = `# 已讀不回（今次可選）
如果自然（例如佢句嘢冇乜好接、你忙緊或者攰、你唔開心、一時唔知點覆），今次你可以只係已讀唔覆：left_on_read = true、bubbles 留空、followup_minutes 填你幾耐之後先返嚟講（60–480）、left_on_read_reason 寫你點解（用戶睇唔到）。唔好用嚟懲罰用戶講心事或者問正經嘢；大部分時候都係正常覆（left_on_read = false）。`;

// ── 2. 跟用戶語氣 ─────────────────────────────────────
const EMOJI_RE = /\p{Extended_Pictographic}/u;
export function toneStats(recent) {
  const users = recent.filter((m) => m.role === 'user' && m.type !== 'photo' && m.text).slice(-5);
  if (users.length < 2) return null;
  const avg = Math.round(users.reduce((n, m) => n + [...m.text].length, 0) / users.length);
  const emoji = users.filter((m) => EMOJI_RE.test(m.text)).length;
  return { avg, emoji, n: users.length };
}

export function toneNotes(recent, c = null) {
  const t = toneStats(recent);
  if (!t) return '';
  const lines = [];
  if (t.avg <= 8) lines.push(`- 佢最近覆得好短（平均 ${t.avg} 個字）：你都收返短，1–2 個短泡泡，唔好一嚿嚿；佢可能忙或者冇心機，唔好追問點解。${c?.burst ? '例外：講到你收唔到掣嗰啲嘢，可以連發幾個短泡泡，但一日最多一次。' : ''}`);
  else if (t.avg >= 45) lines.push(`- 佢最近講得好多（平均 ${t.avg} 個字）：你可以展開啲，針對佢講嘅細節逐樣回應。`);
  if (t.emoji === 0) lines.push('- 佢唔多用 emoji：你都少用。');
  return lines.length ? `# 跟佢嘅節奏\n${lines.join('\n')}` : '';
}

// 短覆時限制泡泡數量
// c.burst：會突然連發嘅角色唔好剪（最尾嗰句通常先係重點）
export function maxBubbles(recent, mode, c = null) {
  const t = toneStats(recent);
  return mode !== 'proactive' && t && t.avg <= 8 && !c?.burst ? 4 : c?.burst ? 8 : 6;
}

// ── 3. 共同儀式 ──────────────────────────────────────
function ritualState(st, id) {
  st.rituals ||= {};
  return (st.rituals[id] ||= { count: 0, lastKey: '', lastAt: 0, answered: 0 });
}

export function unlockedRituals(c, st) {
  return (EXTRAS[c.id]?.rituals || []).filter((r) => atLeast(st, r.unlockAt) || st.rituals?.[r.id]?.count);
}

// 用戶有冇喺儀式訊息之後 12 個鐘內回應
function answeredAfter(recent, at) {
  return recent.some((m) => m.role === 'user' && m.ts > at && m.ts - at < 12 * 3600000);
}

// 而家有冇儀式到期：回傳 { key, seed, ritual }
export function dueSpecial(c, st, user, recent, ts = Date.now()) {
  const hk = hkNow(ts);
  st.occasions ||= {};
  const h = freshHint(st, ts);
  const g = effectiveStatus(user, ts);
  user = { ...user, status: g === 'normal' && h ? h.status : g };
  // 用戶 3 日冇出現：佢會搵你一次（每次消失最多一次）
  const lastUser = [...recent].reverse().find((m) => m.role === 'user');
  if (lastUser && atLeast(st, 35) && ts - lastUser.ts >= 3 * DAY && hk.hour >= 10 && hk.hour < 23) {
    const key = `absent-${lastUser.id}`;
    const days = Math.floor((ts - lastUser.ts) / DAY);
    if (!st.occasions[key]) return { key, kind: 'occasion', seed: `用戶已經 ${days} 日冇搵你、冇覆你。你嘅反應方式：${EXTRAS[c.id]?.absence || '自然問候'}。短短哋，1–2 個泡泡。` };
  }
  // 用戶生日：朝早 9 點後，一年一次
  const ub = parseBirthday(user.birthday);
  if (ub && ub === md(hk.date) && hk.hour >= 9) {
    const key = `ubday-${hk.date.slice(0, 4)}`;
    const wishedToday = recent.some((m) => m.role === 'char' && hkNow(m.ts).date === hk.date && /生日|birthday|生日快乐|誕生日|생일/i.test(m.text || ''));
    if (!st.occasions[key] && !wishedToday) return { key, kind: 'occasion', seed: '今日係用戶生日！用你自己嘅方式同佢講生日快樂（可以有小驚喜、計劃、或者 send 張相），要似你，唔好罐頭祝福。' };
  }
  // 識咗 N 日紀念：只喺熟絡之後、有啲機會先講
  const days = anniversaryDays(st, hk);
  if (days && atLeast(st, 55) && hk.hour >= 10) {
    const key = `anni-${days}`;
    if (!st.occasions[key] && Math.random() < 0.5) return { key, kind: 'occasion', seed: `今日係你哋開始喺呢度傾偈第 ${days} 日。你留意到（或者係你圈子嘅人提起），用你性格講出嚟：可以好隨意、扮唔在乎、或者有啲感觸。` };
    if (!st.occasions[key]) st.occasions[key] = -1; // 今次唔講，唔再試
  }
  // 儀式
  for (const r of unlockedRituals(c, st)) {
    if (!r.window(hk, user)) continue;
    const rs = ritualState(st, r.id);
    const key = periodKey(hk, r.period);
    if (rs.lastKey === key) continue;
    const ans = rs.lastAt ? answeredAfter(recent, rs.lastAt) : null;
    const first = rs.count === 0;
    const seed = first
      ? `你想同用戶開始一個小習慣「${r.title}」：${r.desc}。今次係第一次：用你自己方式提議同示範，等佢加入；佢唔想都唔好逼。`
      : `你哋嘅習慣「${r.title}」又到時間（第 ${rs.count + 1} 次）：${r.desc}。${ans === false ? (r.soft ? '上次佢冇回應，即係冇興趣：唔好提返、唔好怪佢，今次輕輕帶過或者淨係講自己。' : '上次佢冇回應，你可以寸返兩句或者扮唔在乎，但照做。') : '上次佢有參與。'}唔好每次一模一樣，加啲今次嘅新內容。`;
    return { key: `ritual:${r.id}:${key}`, kind: 'ritual', ritual: r, periodKey: key, seed };
  }
  return null;
}

export function markSpecialDone(st, sp, ts = Date.now()) {
  if (!sp) return;
  st.occasions ||= {};
  if (sp.kind === 'ritual') {
    const rs = ritualState(st, sp.ritual.id);
    rs.count += 1;
    rs.lastKey = sp.periodKey;
    rs.lastAt = ts;
  } else st.occasions[sp.key] = ts;
}

export function ritualSummary(c, st, recent) {
  return unlockedRituals(c, st).map((r) => {
    const rs = st.rituals?.[r.id];
    const streak = rs?.count ? `做咗 ${rs.count} 次` : '未開始';
    return { id: r.id, title: r.title, desc: r.desc.split('。')[0], status: streak, answered: rs?.lastAt ? answeredAfter(recent, rs.lastAt) : null };
  });
}

// ── 4. 生日同紀念日 ───────────────────────────────────
const MILESTONES = [30, 100, 200, 365, 500, 730, 1000, 1095];
export function anniversaryDays(st, hk) {
  if (!st.metAt) return null;
  const d = dayDiff(hkNow(st.metAt).date, hk.date);
  return MILESTONES.includes(d) || (d > 1095 && d % 365 === 0) ? d : null;
}

export function occasionNotes(c, st, user, hk = hkNow()) {
  const lines = [];
  const ub = parseBirthday(user.birthday);
  const uIn = daysUntil(ub, hk);
  if (uIn === 0) lines.push('- 🎂 今日係用戶生日！如果你今日仲未同佢講生日快樂，今次一定要講（用你方式）；講過就唔使再講，但可以繼續關心佢點慶祝。');
  else if (uIn != null && uIn <= 3) lines.push(`- 用戶 ${uIn} 日後生日（${fmtMD(ub)}）。如果你記得（睇記憶）可以暗中準備，唔使講穿。`);
  else if (!ub && atLeast(st, 45)) lines.push('- 你仲未知用戶幾時生日；啱時機可以自然咁問（唔好今次即刻問）。');
  const cb = EXTRAS[c.id]?.birthday;
  const cIn = daysUntil(cb, hk);
  if (cIn === 0) lines.push('- 🎂 今日係你生日。用戶知唔知要睇記憶；佢記得同你講生日快樂你會好開心（affinity +2～+3）。佢唔知就唔好怪佢，可以有意無意透露（按你性格）。');
  else if (cIn != null && cIn <= 4 && atLeast(st, 55)) lines.push(`- 你 ${cIn} 日後生日，可以有意無意提起（按你性格，唔好硬銷）。`);
  if (st.metAt) {
    const d = dayDiff(hkNow(st.metAt).date, hk.date);
    if (d >= 1) lines.push(`- 你哋喺呢度傾咗 ${d} 日${anniversaryDays(st, hk) ? '（今日係整數紀念）' : ''}。`);
  }
  return lines.length ? `# 日子\n${lines.join('\n')}` : '';
}

// ── 5. 呷醋 ──────────────────────────────────────────
const OTHER_GIRL_RE = /女仔|女同事|女朋友|女性朋友|女人|前度|前女友|\bex\b|相睇|拍拖|約會|約咗佢|\bdate\b|靚女|美女|好正|\bgirls?\b|她|女生|妹子|女の子|彼女|여자|소개팅/i;

export function jealousyNote(c, st, recent, mode) {
  if (mode === 'proactive' || mode === 'followup') return '';
  const lastUser = [...recent].reverse().find((m) => m.role === 'user');
  const text = lastUser?.text || '';
  if (!text) return '';
  const others = CHARACTERS.filter((x) => x.id !== c.id).flatMap((x) => [x.name, x.fullName]);
  const named = others.find((n) => text.includes(n));
  if (!named && !OTHER_GIRL_RE.test(text)) return '';
  const style = EXTRAS[c.id]?.jealousy || '';
  const level =
    atLeast(st, 72)
      ? st.stage === 'together' ? '你哋拍緊拖：呷醋就直接講，信佢，唔查行蹤、唔控制' : '你哋已經曖昧：會真係呷醋，可以講出口'
      : atLeast(st, 55)
        ? '你哋好熟：會有少少酸，用你方式包裝，唔好認'
        : '你哋未去到嗰步：最多八卦或者寸兩句，唔好呷醋';
  return `# 佢提起咗其他女仔${named ? `（${named}，你唔識佢）` : ''}
- 先判斷：如果只係中性咁提（工作、家人、新聞），正常回應就得，唔使有醋意。
- 如果係佢同其他女仔嘅私人互動（約會、好傾得埋、讚人靚、前度）：${level}。
- 你嘅呷醋方式：${style}
- 健康嘅呷醋：唔控制、唔質問、唔叫佢唔好同人傾、唔冷戰；講完就放低，唔好記仇。`;
}

// ── 6. 低潮故事線 ─────────────────────────────────────
// 每日生活更新時調用：推進或者開始一段低潮。回傳畀 tick prompt 用嘅文字。
export function advanceLowPoint(c, st, hk = hkNow(), rnd = Math.random) {
  const lp = st.lowPoint;
  if (lp) {
    lp.day = dayDiff(lp.start, hk.date) + 1;
    if (lp.day > lp.days) {
      st.lowPoint = null;
      st.lastLowPointEnd = hk.date;
      return { ended: lp, text: `你之前「${lp.title}」（${lp.desc}）今日好返／過咗，可以喺計劃同日記入面反映返嚟，有啲感受。` };
    }
    return { active: lp, text: lowPointText(lp) };
  }
  const since = st.lastLowPointEnd ? dayDiff(st.lastLowPointEnd, hk.date) : 99;
  // 章節已經改變咗嘅事，唔再抽舊版本
  const past = (key) => st.chapter?.key === key || (st.chaptersDone || []).some((x) => x.key === key);
  const pool = (EXTRAS[c.id]?.lowPoints || []).map((p) => (p.after && past(p.after) ? p.then : p));
  if (since >= 18 && pool.length && rnd() < 1 / 12) {
    const p = pool[Math.floor(rnd() * pool.length)];
    const days = p.days[0] + Math.floor(rnd() * (p.days[1] - p.days[0] + 1));
    st.lowPoint = { kind: p.kind, title: p.title, desc: p.desc, start: hk.date, days, day: 1 };
    return { started: st.lowPoint, text: `今日開始：${lowPointText(st.lowPoint)}` };
  }
  return null;
}

function lowPointText(lp) {
  return `你而家喺低潮「${lp.title}」第 ${lp.day}/${lp.days} 日：${lp.desc}。精力要低啲，計劃要配合。`;
}

export function lowPointNote(st) {
  const lp = st.lowPoint;
  if (!lp) return '';
  return `# 你最近狀態唔好
- 「${lp.title}」第 ${lp.day}/${lp.days} 日：${lp.desc}
- 表現出嚟：覆得慢啲、短啲、冇咁有心機，某啲笑位都冇咗；但唔好賣慘、唔好要用戶負責，亦唔好每句都講。
- 用戶關心你、記得問你好啲未，你會有反應（就算嘴硬）。`;
}

// ── 已讀不回之後嘅脈絡 ─────────────────────────────────
export function leftOnReadNote(st, mode) {
  const l = st.leftOnRead;
  if (!l || l.resolved) return '';
  const ago = Math.round((Date.now() - l.at) / 60000);
  const agoTxt = ago < 60 ? `${ago} 分鐘` : `${Math.round(ago / 60)} 個鐘`;
  if (mode === 'followup') return '';
  return `# 注意\n- 你 ${agoTxt} 前已讀咗佢之前嘅訊息但冇覆（你當時諗法：${l.reason || '冇講'}）。佢而家又搵你，自然咁接返，可以順手解釋一句，唔好長篇道歉。`;
}

export function followupModeText(st) {
  const l = st.leftOnRead || {};
  return `你之前已讀咗用戶嘅訊息但冇覆（你當時諗法：${l.reason || '一時唔知點覆'}）。而家隔咗一陣，你返嚟講：可以好自然咁接返（例如「頭先唔知點覆」「啱啱先得閒」），或者直接講另一樣嘢；唔好長篇道歉。1–3 個泡泡。`;
}

// 所有深化脈絡（俾 dynamicBlock 用）
export function extraNotes({ c, st, user, mode, recent, allowLeave }) {
  return [
    lowPointNote(st),
    feedbackNotes(st),
    absenceNote(c, st, recent, mode),
    occasionNotes(c, st, user),
    jealousyNote(c, st, recent, mode),
    flirtNote(c, st, mode),
    toneNotes(recent, c),
    leftOnReadNote(st, mode),
    allowLeave ? LEAVE_ON_READ_TEXT : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

// 已解鎖儀式（俾 persona 以外嘅動態段落）
export function ritualNotes(c, st) {
  const list = unlockedRituals(c, st);
  if (!list.length) return '';
  return `# 你哋嘅習慣\n${list.map((r) => `- ${r.title}：${r.desc}（${st.rituals?.[r.id]?.count ? `做咗 ${st.rituals[r.id].count} 次` : '未提議過'}）`).join('\n')}`;
}

// 低潮期間：佢會早啲瞓、偶爾多咗忙（休息）
export function lowPointPresence(st, p) {
  const lp = st.lowPoint;
  if (!lp || (lp.kind !== 'sick' && lp.kind !== 'hurt')) return p;
  if (p.status === 'busy' && /返工|做緊嘢|教|錄|班|趕|車線|更/.test(p.activity)) return { ...p, status: 'online', activity: lp.kind === 'sick' ? '病咗請假喺屋企' : '受咗傷休息緊' };
  return p;
}
