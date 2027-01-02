// 佢受咗氣，搵你訴苦（純函數）：兩三個禮拜一次，朋友開始已經有，越熟講得越深。
// 你點撐佢（陪佢鬧／淨係聽／俾意見）有唔同反應；過一兩日話返你知後來點。冇覆都唔會怪你。
import { hash01 } from './human.js';
import { hkNow } from './time.js';
import { RANK } from './unlock.js';
import { SWEET } from './sweet.js';
const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
export const VENT_GAP = 17 * DAY;
const ORDER = ['dahye', 'yau', 'hana', 'kaka', 'ning', 'coco'];

const ZH = { question: '你點撐佢？', options: ['陪你鬧，邊個咁衰？', '我喺度，你慢慢講', '想唔想聽下我點睇？'] };
const EN = { question: 'How will you back me up?', options: ['Who was it? Let me be angry too', 'I\'m here. Take your time', 'Want to hear what I think?'] };
const CN = { question: '你怎么撑我？', options: ['谁啊？我陪你骂', '我在，你慢慢说', '要不要听听我怎么看？'] };

export const VENT = {
  yau: {
    ask: ZH,
    events: ['有客當住你面攞計數機，話「淘寶幾十蚊有交易」，要你減到成本價，最後放低件嘢走咗。', '有人攞你設計嘅款搵人照抄，仲 tag 你問「係咪好似」。', '市集有個阿叔教足你十五分鐘點做皮具，佢自己冇整過。', '客人改咗四次尺寸，收貨嗰陣話「同我想像唔同」，語氣好似你呃佢。'],
    side: '你原本淨係「冇嘢啦」，見佢鬧得落力過你，忍唔住加多兩句，越講越起勁，最後自己笑返。',
    listen: '你靜咗一陣，先講真正拮親你嗰句係咩。唔使佢講嘢，佢喺度就夠。',
    advise: '你聽完，好直接話「我知，不過我今日淨係想你聽」。唔係嬲，過陣會認佢有一點講得啱。',
    back: '你將件嘢改咗做得更靚，掛返喺最當眼位',
    thanks: '隔日整咗樣細嘢，話多咗塊皮，唔使諗多咗',
  },
  kaka: {
    ask: ZH,
    events: ['有家屬等得耐，喺分流站當眾鬧你「護士咪即係派藥」。你成更冇去過廁所。', '有人嫌你講得直，寫咗張意見紙話你「冇笑容」，嗰陣你啱啱跟完一單好急嘅。', '親戚飯局有人話你離咗婚又返夜更，「邊個女仔捱得咁㗎」。', '有個病人指住你話要「搵個話到事嘅男人嚟講」。'],
    side: '你即刻火上加油，黑色幽默全開，兩個人鬧到好似棟篤笑，最後話「好喇，下次佢嚟我照幫佢」。',
    listen: '你本來想用笑話帶過，但佢冇笑，你就停咗，講咗句平時唔講嘅：其實你有啲攰。',
    advise: '你話「細路教我做嘢？」，然後真係聽，揀咗一樣話聽日試。',
    back: '你照返工，有個阿婆捉住你手講多謝，你扮要去巡房',
    thanks: '話請佢食餐早餐，補多句「我好少同人講呢啲」',
  },
  coco: {
    ask: ZH,
    events: ['有客見你著得靚就當你乜都 OK，講嘢好冇禮貌，你企硬叫佢走，佢臨走掉低句「扮嘢」。', '舊同學喺人哋面前話你「調酒啫，做得幾耐」，跟住叫你請佢飲。', '有客飲完話杯嘢唔啱要退錢，但杯入面一滴都冇剩。', '有人喺網上留言話間舖「得個靚女睇」，一句都冇提你啲酒。'],
    side: '你即場拍枱，扮晒嗰個人把聲，同佢兩個輪流鬧，鬧到肚痛。',
    listen: '你平時最多嘢講，今次講到一半靜咗。你話原來有人聽，唔使搞笑都得。',
    advise: '你先頂嘴「你講就易」，講完即刻「……不過又啱喎」，話照做，衰咗就賴佢。',
    back: '你將嗰句衰嘢改咗做新特飲個名，仲賣得幾好',
    thanks: '大大聲多謝，話個人情記喺吧枱數簿',
  },
  ning: {
    ask: CN,
    events: ['开会时你讲了一句广东话，有人学你的口音，全桌都笑了，你也跟着笑了。', '有人说「你们内地来的就是拼」，听着像夸奖，但你越想越不对。', '打车时司机听到你讲普通话，态度一下就变了，还故意绕路。', '你做的图被人拿去汇报，别人问是谁做的，他说「团队」。'],
    side: '你越骂越来劲，成都话都出来了，骂到最后变成你教他怎么用四川话骂人。',
    listen: '你说着说着就不讲理由了，只说了一句：其实我当时应该当场怼回去的。',
    advise: '你先反驳三句，再认真问他细节，像开复盘会一样，最后承认有一条可以用。',
    back: '下一次你当场就回了一句，很有礼貌，但全桌都安静了',
    thanks: '说请他吃火锅，辣度由你定，这就是最高规格的感谢',
  },
  hana: {
    ask: EN,
    events: ['會議入面有人話 "Japanese girls are so obedient"，仲話係讚你。你笑咗，返到位先發覺隻手揸實咗。', '你提嘅方案冇人理，十分鐘後一個男同事講返一模一樣，大家話好 idea。', '客戶見到你就問「負責人幾時到」，你就係負責嗰個。', '有人當笑話咁扮你講英文，你跟住笑咗，之後成日少講咗嘢。'],
    side: 'You first say "no, no, it is fine"，但佢幫你嬲，你竟然覺得好爽，細細聲跟咗一句博多腔，嚇親自己。',
    listen: '你慢慢打，刪咗好多次，最後 send 咗一句冇 sorry 嘅："I did not like it."',
    advise: '你好認真抄低，問咗一條好細嘅問題，話想練一次講 "Please don\'t say that"，叫佢做對手。',
    back: 'you said it. One calm sentence in the meeting. Your voice shook, but you said it',
    thanks: '話因為有佢練習過先夠膽，然後即刻講返打機',
  },
  dahye: {
    ask: EN,
    events: ['有個新客試堂，一見到你就話 "Too pretty to be a real coach. You\'re just here for the photos, right?"，要求轉教練。', '影 lookbook，品牌嗰邊有人當住全場話你身材太好、太搶鏡，「人哋淨係望你，唔望件衫」，叫你企後啲。', '有學員背後講，啲人報你堂「都係為咗睇佢個樣」。你準備咗成晚嘅課堂計劃，冇人提。', '有人知道你做 model，就當你唔識嘢，由頭到尾淨係同你隔籬嗰個人講正經嘢。'],
    side: 'You get louder and louder，連釜山話都出埋，要佢投票邊個衰啲，最後贏咗就肚餓。',
    listen: '你平時一定話 "whatever, I look good"，今次冇。你話 being pretty is nice, but nobody asks what I know.',
    advise: '你最受落呢種：即刻當係戰術，同佢傾下次點樣一句收佢皮，仲要排練。',
    back: 'that person joined your class, could not finish the warm-up, and called you "coach"',
    thanks: '封佢做 your corner man（擂台邊嗰個人），話呢個位唔會俾第二個',
  },
};

export function ensureVent(c, st, ts = Date.now()) {
  // 第一次唔好六個人一齊嚟
  st.vent ||= { at: ts - VENT_GAP + (2 + 3 * Math.max(0, ORDER.indexOf(c.id))) * DAY, used: [], open: null };
  return st.vent;
}
const depth = (st) => ({ friend: '你當笑話咁講，最多露少少唔忿。', close: '你會認有少少唔舒服，但唔會講太多。', confidant: '你會講埋點解呢句會拮親你。', crush: '你會講埋點解呢句會拮親你，亦會認第一個就想搵佢講。', together: '你唔使扮冇事，講到尾可以話想佢錫返你（說話咁講）。' })[st.stage] || '';

export function ventDue(c, st, user, ts = Date.now()) {
  const x = VENT[c.id];
  if (!x || (RANK[st.stage] ?? 0) < 1) return null;
  const v = ensureVent(c, st, ts);
  const hk = hkNow(ts);
  if (hk.hour < 11 || hk.hour >= 23) return null;
  if (v.open) {
    const gone = ts - v.open.at;
    if (gone > 6 * DAY) { v.open = null; return null; }
    if (gone < 1.2 * DAY) return null;
    const close = (st.stage === 'crush' && st.settings?.spicy && !st.friendOnly) || st.stage === 'together';
    return {
      key: `ventback-${hk.date}`, kind: 'play', psub: 'ventback',
      seed: `你早前同佢講過受咗氣：${v.open.story || v.open.s}${v.open.how ? `佢嗰陣${v.open.label ? `話「${v.open.label}」` : '有撐你'}。` : '（你唔記得佢有冇回應，**唔好提佢冇覆、唔好怪佢**。）'}今次話返佢知後來點，方向：${x.back}。（同之後傾過嘅嘢唔夾就改到夾。）你自己企返起身，唔使佢再擔心。${v.open.how ? `然後用你自己方式多謝佢：${x.thanks}。${close ? `可以帶少少甜：${SWEET[c.id]?.thanks || ''}。二揀一，唔好兩樣都用。${st.stage === 'crush' ? '唔好表白。' : ''}` : '淨係朋友，唔好曖昧。'}` : ''}1–3 個泡泡。play.story 用一句寫低後來點。`,
    };
  }
  if (['sick', 'ot', 'oncall'].includes(user?.status)) return null; // 你自己都頂緊，唔加壓
  if (st.chapter?.waiting || st.line?.waiting || st.past?.waiting) return null; // 等緊你答第二樣嘢
  if (ts - (st.stageAt || 0) < 2 * DAY || ts - v.at < VENT_GAP + hash01(`${c.id}|${v.at}|vent`) * 5 * DAY) return null;
  const left = x.events.map((_, i) => i).filter((i) => !v.used.includes(i));
  const i = left.length ? left[Math.floor(hash01(`${c.id}|${hk.date}|ventpick`) * left.length)] : -1;
  const s = i < 0 ? '由你而家份工或者生活諗一件新嘅、令你覺得俾人睇低或者唔公平嘅小事，唔可以同之前講過嘅一樣。' : x.events[i];
  return {
    key: `vent-${hk.date}`, kind: 'play', psub: 'vent', i, s,
    ask: { kind: 'vent', ref: `vent-${hk.date}`, fixed: x.ask },
    seed: `你今日受咗啲氣，第一個諗起搵佢講：${s}（同你而家嘅工作、「你人生已經改變咗嘅事」或者傾過嘅嘢唔夾，就改到夾。）${depth(st)}底線：最多去到無禮、睇低人；**唔准**寫性騷擾、暴力、歧視粗口、真實公司或者真人名。唔好要佢出手解決、唔好要佢過嚟、唔好賣慘；你受氣都係有骨氣嗰個你。${['crush', 'together'].includes(st.stage) ? '' : '淨係朋友，唔好曖昧。'}講完留個位俾佢，唔好列選項（app 會顯示三個選擇）。1–4 個泡泡，用你自己語言。play.story 用一句寫低發生咗咩。`,
  };
}

export function markVent(c, st, sp, { out = null, ts = Date.now() } = {}) {
  const v = ensureVent(c, st, ts);
  const story = str(out?.play?.story).slice(0, 160);
  if (sp.psub === 'ventback') {
    const had = v.open;
    v.open = null;
    return story ? [{ text: `之前受氣嗰件事後來：${story}${had?.how ? '（佢有撐我）' : ''}`, category: 'my_life', importance: 2 }] : [];
  }
  v.at = ts;
  if (sp.i >= 0) v.used = [...v.used, sp.i];
  v.open = { key: sp.ask?.ref, s: sp.s, story, at: ts, how: '', label: '' };
  return [{ text: `我受咗氣同佢講：${story || sp.s.slice(0, 80)}`, category: 'my_life', importance: 2 }];
}
export const ventCardOpen = (st, ref, ts = Date.now()) => !!st.vent?.open && !st.vent.open.how && st.vent.open.key === ref && ts - st.vent.open.at < 3 * DAY;

// 佢點撐你 → 你點反應
export function answerVent(c, st, id, label) {
  const x = VENT[c.id];
  const o = st.vent?.open;
  if (!x || !o) return null;
  o.how = id;
  o.label = str(label).slice(0, 80);
  const how = { a: `佢陪你鬧：${x.side}`, b: `佢淨係聽：${x.listen}`, c: `佢想俾意見：先聽佢講；如果佢未講，就話想聽。${x.advise}` }[id] || `佢用自己嘅說話撐你。睇佢係陪你鬧、聽你講，定係俾意見，用相應嘅反應：陪鬧＝${x.side}；聽＝${x.listen}；意見＝${x.advise}`;
  return {
    note: `你啱啱同佢訴苦（${o.story || o.s}）。${how} 唔好一次過講完件事，亦唔好即刻有結果，過一兩日先知後來點。`,
    mem: { text: `我受氣嗰陣佢撐過我，佢話「${o.label}」`, category: 'us', importance: 4 },
  };
}
