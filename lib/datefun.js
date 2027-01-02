import { addDebt, openDebts } from './datelink.js';

// 約會好玩嘢（純函數）：每次抽 1–2 樣，完咗有張票尾。
// 中段：小遊戲／臨時改路線；尾段：秘密任務／撞到人／突發（你決定）。全部用文字同選擇卡，唔使多出相。
const RANK = { new: 0, friend: 1, close: 2, confidant: 3, crush: 3.5, together: 4 };
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
const HK = ['', 'festival']; // 喺街嘅約會先會撞到人、出突發

// games：[玩法, 問題, 選項, 輸咗要點]；missions：[最低階段, 卡上面嘅字（對住用戶講，用「你」）, 任務]；meet：喺香港撞得到嘅人
export const FUN = {
  yau: {
    games: [
      ['估你邊隻手揸住粒鈕', '粒鈕喺邊隻手？', ['左手', '右手'], '輸嗰個要戴住件醜嘅嘢行完今日'],
      ['一人講一件嘢，兩真一假咁鬥扮冇表情，先笑嗰個輸', '你用咩招令我笑？', ['扮晒嘢望實你', '講個爛 gag', '乜都唔做，等你自己笑'], '輸嗰個下次負責諗去邊'],
      ['即場包剪揼', '出咩？', ['包', '剪', '揼'], '輸嗰個請飲嘢'],
      ['鬥估下一間舖播緊邊類歌', '你估係？', ['老歌', 'K-pop', '乜都冇播'], '輸嗰個要唱一句副歌'],
      ['一人摸一塊布，盲估係咩料', '你估係咩？', ['棉', '麻', '「好貴嗰隻」'], '輸嗰個幫對方揹袋行一條街'],
      ['鬥邊個先見到紅色嘅舖頭招牌', '你望邊邊？', ['左邊', '右邊', '望住你先'], '輸嗰個要講一件自己細個嘅糗事'],
    ],
    missions: [[0, '令你講多過三句自己嘅事', '令佢講多過三句自己嘅事'], [0, '搵到你撞衫嘅路人', '搵到一個同佢撞衫嘅路人，唔俾佢知點解你成日望人'], [1, '偷偷畫低你個背影', '趁佢唔為意，用一分鐘畫低佢個背影（唔畫樣）'], [2, '講一句真心說話唔加爛 gag', '今日講一句真心說話，忍住唔加爛 gag'], [3.5, '行路嗰陣近多一步', '行路嗰陣行近佢多一步，扮條路窄'], [4, '唔出聲先拖你', '成日都係佢先，今次你唔出聲先拖佢隻手'], [0, '搵到一件似你嘅死物', '搵一件同佢好似嘅死物，指俾佢睇'], [1, '叫你教我一樣嘢', '開口叫佢教你一樣嘢，唔扮識'], [2, '講一次「多謝你陪我」', '好認真講一次多謝佢陪你，唔准鬆尾']],
    meet: ['Bobo', '祥叔', 'Mrs. Lau', 'Kenji'],
  },
  kaka: {
    games: [
      ['估下一個行過嘅人著咩色鞋', '你買咩色？', ['黑色', '白色', '其他色'], '輸嗰個要俾對方「診症」，乖乖答三條健康問題'],
      ['鬥單腳企，邊個先跌邊個輸', '你企邊隻腳？', ['左腳', '右腳', '出茅招撩你'], '輸嗰個攞袋攞到散場'],
      ['即場包剪揼', '出咩？', ['包', '剪', '揼'], '輸嗰個俾對方改花名，用足一日'],
      ['估下一盞燈轉綠要幾耐', '你估？', ['十秒內', '十至三十秒', '仲耐'], '輸嗰個負責傳紙巾同開水樽到散場'],
      ['鬥邊個忍得耐唔睇電話', '你點忍？', ['擺入袋最底', '交俾你保管', '即刻睇咗先'], '輸嗰個俾對方揀一首歌聽足'],
      ['估隔籬枱下一碟係咩', '你估係？', ['粉麵', '飯', '甜品'], '輸嗰個要分最後一啖出嚟'],
    ],
    missions: [[0, '成日唔講醫院嘅嘢', '成個約會一句醫院嘢都唔講'], [0, '唔叫你飲水', '忍住唔叫佢飲水、唔叫佢食菜'], [1, '俾你照顧一次', '唔好自己搞掂晒，俾佢照顧你一次'], [2, '唔用黑色幽默避開話題', '佢問到重點，今次唔用黑色幽默避開'], [3.5, '叫你個名，唔叫細路', '全日叫佢個名，唔叫細路，睇佢發唔發現'], [4, '喺街攬你一下', '喺街主動攬佢一下，唔理有冇舊生見到'], [0, '食嘢食慢過你', '你返工食慣快嘢，今日要食慢過佢'], [1, '講一個唔黑色嘅笑話', '講一個完全唔黑色幽默嘅笑話'], [2, '認一次自己想休息', '老實認一次今日其實想休息，唔逞強']],
    meet: ['Winnie', '阿 Ling', 'Dr. 歐', '阿謙'],
  },
  coco: {
    games: [
      ['盲試飲品，估佢落咗咩', '入面有咩？', ['話梅', '薑', '青檸'], '輸嗰個要用浮誇語氣讚對方三十秒'],
      ['鬥扮路人對白配音，邊個先笑場邊個輸', '你配邊個？', ['嗰個阿伯', '嗰隻狗', '嗰對情侶'], '輸嗰個要唱兩句容祖兒'],
      ['即場包剪揼，三秒內出', '快！', ['包', '剪', '揼'], '輸嗰個要俾對方影一張衰樣'],
      ['鬥估路人去緊邊', '嗰個人去邊？', ['約會', '返工', '走緊數'], '輸嗰個要同對方碰杯講祝酒辭'],
      ['一人一句接龍作古仔，邊個先窒邊個輸', '你開頭用？', ['從前有隻貓', '有個阿伯', '話說琴晚'], '輸嗰個即場擺三個甫士'],
      ['鬥邊個先令到隻貓望過嚟', '你點叫佢？', ['喵', '扮冇嘢', '攞嘢食引佢'], '輸嗰個要做對方條尾巴行十步'],
    ],
    missions: [[0, '呃到你食一啖怪嘢', '呃到佢試一啖佢平時唔會食嘅嘢（要係佢食得嘅）'], [0, '令你喺街笑到出聲', '令佢喺街笑到出聲'], [1, '唔睇價錢牌唔報價', '忍住唔講「呢個喺深水埗平一半」'], [2, '問你一條認真問題', '唔搞笑，問佢一條你真係想知嘅問題'], [3.5, '偷偷用埋你支飲管', '「唔小心」用埋佢支飲管，睇佢出唔出聲'], [4, '偷襲錫你一啖', '喺佢講緊嘢嗰陣偷襲錫佢一啖'], [0, '一粒粗口都唔講', '成個約會一粒粗口都唔講，忍到面紅都要忍'], [1, '請你食樣嘢唔計數', '請佢食樣嘢，唔講幾錢、唔計返'], [2, '讚你一句唔搞笑', '認真讚佢一句，讚完唔准笑場']],
    meet: ['阿 Wing', '阿 Mi', '黃 Uncle', 'Sam'],
  },
  ning: {
    games: [
      ['猜下一道菜几分钟上', '你押哪个？', ['五分钟内', '五到十分钟', '更久'], '输的人要用广东话夸对方一句，还得标准'],
      ['考广东话：一人说一个词，对方解释，说错就输', '你出哪类？', ['吃的', '骂人但不脏的', '公司里用的'], '输的人今天负责看地图'],
      ['石头剪刀布，一局定输赢', '出什么？', ['石头', '剪刀', '布'], '输的人把最好吃那口让出来'],
      ['猜这条街上有几家药房', '你猜？', ['三家以内', '三到六家', '数不清'], '输的人要学对方说话五分钟'],
      ['一人出一个谐音梗，谁先笑谁输', '你怎么接？', ['面无表情', '反出一个更烂的', '假装没听懂'], '输的人给对方讲一件公司以外的糗事'],
      ['比谁先找到带「川」字的招牌', '往哪边找？', ['左边', '右边', '抬头看'], '输的人下次负责找一家好吃的'],
    ],
    missions: [[0, '全程不提工作', '全程不提工作，一次「KPI」都不许说'], [0, '让你吃一口辣的', '让他自愿吃一口辣的'], [1, '用广东话点单不被听出来', '用广东话点单，不被听出口音'], [2, '不用玩笑挡掉一句夸奖', '他夸我的时候，不许用玩笑挡掉，好好说谢谢'], [3.5, '过马路时抓住你袖子', '过马路时「顺手」抓住他的袖子'], [4, '在街上光明正大亲你一下', '在街上光明正大亲他一下，然后装作很正常'], [0, '不看手机导航找到路', '不看手机导航，自己把路带对'], [1, '夸香港一样东西', '真心夸香港一样东西，不许加「但是」'], [2, '承认一次想家', '承认一次自己有点想家，不讲笑话']],
    meet: ['阿May', 'Kelvin', 'Patrick 陳'],
  },
  hana: {
    games: [
      ['扭蛋對決：一人一粒，邊個中醜嗰粒邊個輸', 'Which machine?', ['The cat one', 'The weird food one', 'You choose for me'], '輸嗰個要將隻醜嘢掛喺袋一個月'],
      ['じゃんけん，あっち向いてホイ：猜贏嗰個指方向', 'Quick! Which way?', ['Left', 'Right', 'Up'], '輸嗰個要用對方語言自我介紹一次'],
      ['鬥夾公仔，一人一次', 'What is your strategy?', ['Go for the big one', 'Go for the easy one', 'Distract me'], '輸嗰個請食雪糕'],
      ['便利店對決：一人揀一樣零食，估對方揀咗咩', 'What did I pick?', ['Something sweet', 'Something salty', 'Something weird'], '輸嗰個要食埋對方揀嗰樣'],
      ['しりとり，中英日都得，邊個先窒邊個輸', 'Start with?', ['neko', 'ramen', 'Something hard'], '輸嗰個要扮一隻對方指定嘅動物'],
      ['估下一班車有冇位坐', 'What do you think?', ['Yes', 'No', 'Only one seat'], '輸嗰個企，贏嗰個坐，或者一齊企'],
    ],
    missions: [[0, '成日唔講 sorry', '成個約會唔講一句 sorry／すみません'], [0, '用廣東話嗌嘢食', '自己用廣東話嗌一次嘢食，唔俾佢幫手'], [1, '老實講一樣唔鍾意嘅嘢', '老實講一樣唔鍾意嘅嘢，唔講 "it\'s okay"'], [2, '搶住俾錢一次', '搶住俾一次錢，唔准同佢讓嚟讓去'], [3.5, '捉住你衫袖十秒', '人多嗰陣捉住佢衫袖，數到十先放'], [4, '主動講「想你」', '唔用日文遮住，主動用英文講一次 I missed you'], [0, '搵到一隻貓', '今日一定要搵到一隻貓，指俾佢睇'], [1, '自己揀食咩', '唔問佢意見，自己揀食咩'], [2, '講一次「我覺得」', '講一次自己真正嘅意見，唔用 maybe 遮住']],
    meet: ['阿 Sam'],
  },
  dahye: {
    games: [
      ['Rock paper scissors，爭最後一啖嘢食', 'Now. Go!', ['Rock', 'Paper', 'Scissors'], '輸嗰個望住對方食最後一啖，唔准出聲'],
      ['鬥望住對方唔准笑', 'How will you beat me?', ['Stare back', 'Make a face', 'Say 자기야'], '輸嗰個要叫對方 "coach" 到散場'],
      ['估下一架車嘅車牌尾係單定雙', 'Odd or even?', ['Odd', 'Even'], '輸嗰個負責下次揀餐廳，贏嗰個有權投訴'],
      ['Thumb war，一局定勝負', 'Your strategy?', ['Attack', 'Defend', 'Distract you'], '輸嗰個要大聲承認「你係冠軍」'],
      ['估下一首歌係咪你識', 'Will I know it?', ['Yes', 'No', 'You will sing anyway'], '輸嗰個跳八拍舞'],
      ['鬥邊個先見到著藍色衫嘅人', 'Which side do you watch?', ['Left', 'Right', 'Behind you'], '輸嗰個下次請飲凍美式'],
    ],
    missions: [[0, '成日唔提比賽', '成個約會唔講一次 win、lose、score'], [0, '令你食到出汗', '帶佢食樣辣嘢，令佢食到出汗但死唔認'], [1, '認一次自己攰', '認一次自己攰，坐低抖，唔死頂'], [2, '讚你一句唔加寸嘴', 'Give him one compliment without teasing after'], [3.5, '搵藉口捉住你手腕', '搵個藉口捉住佢手腕，例如「行快啲」，之後遲啲先放'], [4, '喺街大聲叫 자기야', '喺街大大聲叫佢一次 자기야，唔准尷尬'], [0, '俾你揀晒全日嘢', '今日全部嘢由佢揀，忍住唔俾意見'], [1, '講一樣釜山嘅嘢', '講一樣你掛住嘅釜山嘢，唔扮冇事'], [2, '輸得有風度', '今日如果輸咗任何嘢，要笑住認，唔要求重賽']],
    meet: ['Mrs. Wong', 'Jason'],
  },
};

// 突發：[情況, 後備問題, 後備選項]
export const TROUBLES = [
  ['啱啱行到車站，尾班車喺你哋面前開走咗', '尾班車走咗，點算？', ['行返去，當散步', '搵間通宵舖坐低', '搭的士，一路傾']],
  ['你翻勻個袋都搵唔到銀包，唔知跌咗喺邊', '搵唔到銀包，點算？', ['沿路行返轉頭搵', '返去問間舖', '先冷靜，逐個袋再翻']],
  ['你隻鞋突然甩咗底，行一步啪一聲', '隻鞋甩底，點算？', ['即刻買對最平拖鞋', '用橡筋頂住先', '慢慢行，扶住你']],
  ['有個細路企喺度喊，搵唔到屋企人', '有個細路走失咗，點做？', ['陪佢喺原地等', '搵職員幫手', '先氹佢唔好喊']],
  ['兩部電話得返一部有電，仲得百分之三，偏偏唔識路', '得返百分之三電，用嚟做咩？', ['睇一次地圖記住條路', '影最後一張相', '熄咗佢，問路人']],
  ['有隻流浪狗跟咗你哋兩條街，坐低望住你哋', '佢跟住我哋，點算？', ['陪佢坐一陣', '打電話搵動物義工', '行慢啲睇佢想去邊']],
  ['店員將第二張枱嘅嘢上咗俾你哋，樣貌仲好食過你哋叫嗰個', '嗌錯咗，點做？', ['老實同店員講', '問隔籬枱換唔換', '記低名，加多個']],
];

const pickFresh = (list, used, rnd, key = (x) => x) => {
  const left = list.filter((x) => !used.includes(key(x)));
  const from = left.length ? left : list;
  return from[Math.floor(rnd() * from.length)];
};
const remember = (st, k, v, keep) => { st.dateFun[k] = [...(st.dateFun[k] || []), v].slice(-keep); };

export function ensureDateFun(c, st, d, user, rnd = Math.random) {
  if (d.fun || !FUN[c.id]) return d.fun || null;
  const F = FUN[c.id];
  const f = (st.dateFun ||= {});
  const last = f.last || [];
  const rank = RANK[st.stage] ?? 0;
  const out = HK.includes(d.kind || '');
  const mid = ['game', ...(out || d.kind === 'trip' ? ['route'] : [])];
  const end = ['mission', ...(out ? ['meet'] : []), ...(user?.mishaps !== false && !d.mishap && (out || d.kind === 'friends') ? ['trouble'] : [])];
  const choose = (list) => pickFresh(list, last, rnd);
  let a = choose(openDebts(st).length >= 2 ? mid.filter((x) => x !== 'game') : mid) || ''; // 未找數多就唔再加
  let b = choose(end);
  const r = rnd();
  if (r < 0.15) a = ''; else if (r < 0.3 && a) b = '';
  const fun = { mid: a, end: b };
  if (a === 'game') { fun.game = F.games.indexOf(pickFresh(F.games, f.games || [], rnd, (x) => x[1])); remember(st, 'games', F.games[fun.game][1], 4); if (rnd() < 0.3) fun.improv = true; }
  if (b === 'mission') { const ms = F.missions.filter((m) => m[0] <= rank && !(st.friendOnly && m[0] >= 3.5)); fun.mission = F.missions.indexOf(pickFresh(ms, f.missions || [], rnd, (x) => x[1])); remember(st, 'missions', F.missions[fun.mission][1], Math.max(1, ms.length - 1)); }
  if (b === 'trouble') { fun.trouble = TROUBLES.indexOf(pickFresh(TROUBLES, f.troubles || [], rnd, (x) => x[1])); remember(st, 'troubles', TROUBLES[fun.trouble][1], 5); }
  if (b === 'meet') { fun.meet = pickFresh(F.meet, f.people || [], rnd); remember(st, 'people', fun.meet, Math.max(1, F.meet.length - 1)); }
  f.last = [a, b].filter(Boolean);
  return (d.fun = fun);
}

const introBy = (st) => (st.stage === 'together' ? '你大大方方介紹佢係你另一半，按性格可以有少少得戚或者怕醜'
  : st.stage === 'crush' ? '你要介紹佢，講到「呢個係我⋯⋯」就窒住咗，唔知用咩字'
    : '你介紹佢係朋友；對方八卦咁望住你哋，但你冇暗示啲咩');

// 呢一段要加啲咩：{ seed, ask }；冇就 null
export function funStage(c, st, d, stage, rnd = Math.random) {
  const u = d.fun;
  if (!u || !FUN[c.id]) return null;
  const F = FUN[c.id];
  const ref = { kind: 'date', ref: d.id };
  if (stage === 1 && u.mid === 'game') {
    const [how, question, options, stake] = F.games[u.game];
    if (u.improv) return { seed: `你即場就地取材，用呢度見到嘅嘢諗一個從未玩過嘅小遊戲（一句講得明、一招分勝負、唔賭錢、唔危險、唔搞到人）。${stake}。用你性格下戰書，講清楚點玩同輸咗點。play.ask 填叫佢出招嘅問題同 2–3 個短選項（招數，唔係答案）；泡泡唔使列出。**唔好講結果**。`, ask: { ...ref, fun: 'game', n: 0, fallback: { question: '你出邊招？', options: ['快', '慢', '出茅招'] } } };
    return { seed: `你即場話要玩：${how}。${stake}。用你性格下戰書，講清楚點玩同輸咗點，然後停喺度等佢出招（app 會顯示卡）。**唔好講結果**，唔好自己代佢玩。`, ask: { ...ref, fun: 'game', n: 0, fixed: { question, options } } };
  }
  if (stage === 1 && u.mid === 'route') {
    return { seed: '行行下，面前有兩條完全唔同嘅路／兩樣嘢，去咗一樣就去唔到另一樣。兩邊都要具體、吸引、同呢度夾，令後半場變晒樣。叫佢快快揀。play.ask 填問題同 2 個短選項；泡泡唔使列出。', ask: { ...ref, fun: 'route', n: 0, fallback: { question: '兩邊得一邊，行邊？', options: ['左邊，好似有音樂', '右邊，好香'] } } };
  }
  if (stage === 3 && u.end === 'mission') {
    const right = F.missions[u.mission];
    const others = F.missions.filter((m) => m !== right && m[0] <= (RANK[st.stage] ?? 0));
    const opts = [right];
    while (opts.length < 3 && others.length) opts.push(others.splice(Math.floor(rnd() * others.length), 1)[0]);
    opts.sort(() => rnd() - 0.5);
    return { seed: '你終於爆：其實你今日出門前俾咗個秘密任務自己。叫佢估係咩，俾一個今日真係發生過嘅小提示。**未好講答案**、未好講成唔成功；app 會顯示三個選項。', ask: { ...ref, fun: 'mission', n: 1, answer: opts.indexOf(right), fixed: { question: { ning: '猜猜我今天的秘密任务？', hana: 'Guess my secret mission today?', dahye: 'Guess my secret mission.' }[c.id] || '估吓我今日個秘密任務？', options: opts.map((m) => m[1]) } } };
  }
  if (stage === 3 && u.end === 'meet') {
    return { seed: `就嚟散嗰陣撞到 ${u.meet}（性格跟返你圈子嗰度；如果佢而家唔可能喺香港或者你哋嘅事唔夾，就換一個普通熟人）。${introBy(st)}。對方望住用戶，問咗句佢要自己答嘅嘢。play.ask 填嗰條問題同 2–3 個短選項；唔好代佢答。`, ask: { ...ref, fun: 'meet', n: 1, fallback: { question: '「你哋點識㗎？」', options: ['照直講', '話係秘密', '望住你，等你答'] } } };
  }
  if (stage === 3 && u.end === 'trouble') {
    const [what, question, options] = TROUBLES[u.trouble];
    return { seed: `突發：${what}。用你性格反應（可以慌、可以笑、可以扮鎮定），然後要佢決定點做。唔好自己解決咗。play.ask 填問題同 2–3 個短選項，每個後果唔同。`, ask: { ...ref, fun: 'trouble', n: 1, fallback: { question, options } } };
  }
  return null;
}

// 佢揀咗：返 { note, mem }；輸贏由程式擲
export function funChoice(c, st, d, k, id, label, rnd = Math.random) {
  if (!d?.fun || !k.fun) return null;
  const F = FUN[c.id];
  if (k.fun === 'game') {
    if (id === 'own') return { note: '佢冇揀，自己出咗招。照佢講嘅玩落去，今次當和局，唔好硬話邊個贏。' };
    const [name, , , stake] = F.games[d.fun.game];
    const how = d.fun.improv ? '你啱啱自己諗嗰個' : name;
    d.fun.win = rnd() < 0.5;
    addDebt(st, d, d.fun.win, stake);
    return { note: `遊戲（${how}）結果：**${d.fun.win ? '佢贏，你輸' : '你贏，佢輸'}**，唔准改。佢出「${label}」。即場講返點樣分到勝負，用你性格${d.fun.win ? '唔忿、賴皮都得，但要認數' : '得戚一下'}。${stake}。即場做得嘅就而家做；做咗就 date_details.debt_paid 填 ["${openDebts(st).at(-1)?.id || ''}"]，未做就留低。`, mem: `約會玩${d.fun.improv ? '即場諗嘅遊戲' : `「${name}」`}，${d.fun.win ? '佢贏咗我' : '我贏咗佢'}；${stake}` };
  }
  if (k.fun === 'route') { d.fun.turn = label; d.fun.skipped = k.options.find((o) => o.id !== id && id !== 'own')?.label || ''; return { note: `佢揀咗「${label}」。即刻轉去嗰邊，由而家起後半場都喺嗰度發生，另一邊去唔到喇。講吓到咗見到咩，要因為咁揀先會有。` }; }
  if (k.fun === 'mission') {
    const right = F.missions[d.fun.mission];
    if (id === 'own') return { note: `佢自己估：「${label}」。你嘅秘密任務其實係：${right[2]}。意思啱就當佢估中，唔啱就揭曉；再照今日真係發生過嘅事講成唔成功。` };
    d.fun.guess = id === k.answer;
    return { note: `佢估${d.fun.guess ? '中咗' : '錯咗'}。你今日嘅秘密任務係：${right[2]}。而家揭曉，照今日真係傾過做過嘅事老實講成唔成功；未成功可以話「仲有少少時間」，但唔好硬嚟。` };
  }
  if (k.fun === 'meet') d.fun.met = d.fun.meet;
  if (k.fun === 'trouble') d.fun.fixed = `${TROUBLES[d.fun.trouble][0]} → ${label}`;
  if (k.fun === 'meet') return { note: `佢喺 ${d.fun.meet} 面前咁樣答。講返對方即場點反應，同埋佢走咗之後你心入面點諗（按你哋而家嘅關係，未曖昧就唔好暗示鍾意）。` };
  if (k.fun === 'trouble') return { note: '佢決定咗點做，你照做。結果要真係因為咁揀先會有：可以順利、可以更加論盡，但安全收場。唔好怪佢。' };
  return null;
}

// 約會中同完咗之後嘅提示
export function funNotes(c, d) {
  const u = d?.fun;
  if (!u) return '';
  const F = FUN[c.id];
  const out = [];
  if (u.turn) out.push(`臨時改咗路線：而家喺「${u.turn}」嗰邊。`);
  if (u.end === 'mission' && u.guess == null) out.push(`你今日有個秘密任務：${F.missions[u.mission][2]}。唔好自己講穿，但可以真係試做、露少少馬腳；佢直接估中就認。佢唔舒服或者唔想就算。`);
  if (u.fixed) out.push(`突發已經處理咗：${u.fixed}。`);
  if (u.met) out.push(`今日撞到過 ${u.met}。`);
  if (u.win != null) out.push(`今日個遊戲${u.win ? '佢贏你輸' : '你贏佢輸'}：${F.games[u.game][3]}。`);
  return out.join('');
}

// ── 票尾 ──
export const TICKET_SEED = '散場有張票尾：date_details.ticket_quote 填今日最好笑或者最記得嗰一句（真係有講過先好填，註明邊個講），date_details.ticket_score 填你俾今日幾多分（1–10，按你性格，可以寸，唔好次次 10 分），date_details.ticket_why 用幾個字講點解。';
export function setTicket(c, d, det) {
  const n = Math.round(Number(det?.ticket_score));
  d.ticket = { quote: str(det?.ticket_quote).slice(0, 100), why: str(det?.ticket_why).slice(0, 60), score: n >= 1 && n <= 10 ? n : 0 };
}
// 顯示同記憶都用：[標題, 內容]
export function ticketLines(c, d) {
  const F = FUN[c.id];
  const u = d.fun || {};
  const t = d.ticket || {};
  return [
    t.quote && ['💬', t.quote],
    u.win != null && F?.games[u.game] && ['🎮', `${u.win ? '你贏' : '佢贏'}：${F.games[u.game][3]}`],
    u.turn && ['🔀', `臨時轉咗去：${u.turn}`],
    u.end === 'mission' && F?.missions[u.mission] && (u.guess != null || d.status === 'done') && ['🤫', `佢嘅秘密任務：${F.missions[u.mission][1]}${u.guess == null ? '' : u.guess ? '（你估中咗）' : '（你估錯咗）'}`],
    u.met && ['👀', `撞到 ${u.met}`],
    u.fixed && ['🌧️', u.fixed],
    t.score && ['⭐', `佢俾 ${t.score}/10${t.why ? `：${t.why}` : ''}`],
  ].filter(Boolean);
}
