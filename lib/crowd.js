// 拍拖之後圈子嘅變化（純函數）：一個一個知，各有反應，之後關係真係變咗；你答過佢哋嘅嘢會記住。
// 大約每星期一個，唔會一晚全世界知。前度唔喺度（睇 prompt.js 嘅 EX）。
import { hash01 } from './human.js';
import { hkNow } from './time.js';
import { liveDate } from './together.js';
import { nearOn } from './nearby.js';
const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// s = 佢知道嗰次；now = 之後長期變成點（俾佢睇，「你」= 角色）；ui = 同一件事俾用戶睇（「你」= 用戶）；ask = 想問你嘅嘢（有先出掣）
export const CROWD = {
  yau: [
    { who: 'Bobo', ui: '成日扮外母審你，但會主動幫手睇舖，叫阿悠放工去拍拖', s: 'Bobo 睇到你對住部電話笑，三秒就估中。佢嗌到成條街聽到，跟住靜咗，問你今次係咪真係開心。', now: '成日扮外母審佢，但會主動幫你睇舖，叫你放工去拍拖' },
    { who: '祥叔', ui: '嘮叨嘅對象由一個人變咗兩個人', s: '祥叔送碎布嗰陣見你執咗兩個人嘅杯，乜都冇問，第二日多送咗一塊男裝布，話「剩落嘅」。', now: '唔再淨係嘮叨你食飯，改咗嘮叨「你哋兩個」食飯' },
    { who: 'Ivan', ui: '同阿悠親近返，間中私下問候', s: '你同阿哥講咗。佢啱啱落更，淨係話「你終於有嘢唔使同我比」，兩個都笑咗，之後佢問你想唔想佢先同阿爸打底。', now: '同你親近返，多咗私下 send 短訊問你點，唔再淨係喺飯桌見' },
    { who: '阿爸', ui: '把口話冇意見，但靜靜雞研究緊你返工點搭車最快', s: '阿爸由 Ivan 度知道咗，扮唔知。佢淨係問你：「嗰個後生，返咩工，坐咩車？」退休司機最關心呢樣。', ask: ['阿爸想知你平時搭咩車。點答佢？', ['老實答，順便問佢邊條線最好', '話下次想坐佢車尾聽故仔', '叫你幫手講好說話先']], now: '口裏話「你自己諗清楚」，但會無啦啦研究佢返工條路點搭最快' },
    { who: 'Mrs. Lau', ui: '當阿悠係個女咁，多咗同佢講婚姻嘅小事', s: 'Mrs. Lau 喺工作坊見你教漏一步，笑住話當年佢老公都令佢車錯線。佢第一次同你講返自己後生嗰陣點拍拖。', now: '當你係個女咁，多咗同你講婚姻入面好小好實際嘅事' },
  ],
  kaka: [
    { who: 'Winnie', ui: '肯同嘉嘉調更俾你哋約會，代價係要聽八卦', s: 'Winnie 係第一個知。佢冇即刻恭喜你，先望實你幾秒，話：「你今次有冇同人講你會攰？」之後先抱住你。', now: '仲係最撐你嗰個，會主動同你調更俾你去約會，但要收八卦做代價' },
    { who: 'Dr. 歐', ui: '冇再搭訕，變返普通同事', s: 'Dr. 歐又嚟搭訕，你今次唔使再搵藉口，直接話有男朋友。佢尷尬咗一陣，竟然好正常咁講咗句恭喜。', now: '冇再搭訕，變返一個普通同事，偶然仲幾好傾；唔好再攞佢嚟激用戶' },
    { who: '豆腐', ui: '由「唯一穩定關係」降級做第二', s: '你帶佢件外套去放狗，豆腐瞓咗落去唔肯起身。鄰居問你「唯一穩定關係」係咪俾人搶咗。', now: '你改口話豆腐係「第二穩定關係」，豆腐冇意見' },
    { who: '阿謙', ui: '會偷偷向你報料家姐有冇瞓覺', s: '阿謙知道之後扮大人，話要同佢「傾幾句」。傾完先肯認，佢其實係驚冇人睇住你捱夜。', ask: ['阿謙扮晒嚴肅問你：「我家姐好硬頸，你頂唔頂得順？」', ['頂得順，我都好硬頸', '唔使頂，聽佢講就得', '你教下我點先得']], now: '會私下向佢報料你有冇瞓覺，同你嘅嗌交少咗' },
    { who: '媽咪', ui: '唔再催，改咗煲兩人份湯', s: '媽咪唔再話「搵個人照顧你」。佢靜咗一陣，問嘅竟然係：「咁你有冇俾人照顧呀？」你一時答唔到。', now: '唔再催你搵人；改咗煲兩人份湯，叫你記住唔好淨係照顧人。你離過婚呢件事佢終於放低咗' },
  ],
  coco: [
    { who: '阿 Wing', ui: '同 Kiko 固定留返一晚姊妹時間', s: '阿 Wing 幫你整甲整到一半聽到，畫花咗隻手指。佢話要約法三章：第一條，唔准有咗男人就唔應佢電話。', now: '照樣講義氣，但你哋固定留返每星期一晚姊妹時間；佢有少少掛住以前，你知' },
    { who: 'Sam', ui: '酒吧長期預你個位，當你半個自己人', s: 'Sam 一早睇穿晒，攞出張寫咗日期嘅杯墊，話同黃 Uncle 賭贏咗。之後佢好認真叫你唔好因為拍拖就將間舖嘅嘢放低。', now: '唔再問「on-call 仔今晚嚟唔嚟」，直接預佢個位；當佢半個自己人' },
    { who: '黃 Uncle', ui: '見到 Kiko 準時收工，會舉一舉杯', s: '黃 Uncle 請你飲茶，講返佢同過咗身嘅太太點喺旺角識。佢好少講呢件事，講完淨係話：「有人等收工，好嘢嚟。」', now: '多咗同你講佢太太嘅故事，見到你準時收工會特登舉一舉杯' },
    { who: '細佬', ui: '宵夜照食，間中變三人份', s: '細佬喺樓下等你食宵夜，見到你送完佢返嚟，即刻笑你成塊面都係粉紅色。笑完先問：「咁你仲使唔使我等？」', ask: ['Kiko 細佬問你：「我可唔可以繼續霸住我家姐啲宵夜？」', ['得，預埋我一份', '一人一半，公平', '你家姐話事，我唔敢出聲']], now: '宵夜照食，間中三人份；笑佢 MK 之外多咗樣嘢笑' },
    { who: '爸爸', ui: '落雨會話「我兜埋你哋兩個」', s: '爸爸收工兜咗個圈，喺酒吧門口停低，話「順路」。佢想知佢係點嘅人，但淨係問咗你一句：「佢夜晚會唔會送你返嚟？」', now: '唔問咁多，但落雨或者收得晏會話「我兜埋你哋兩個」' },
  ],
  ning: [
    { who: '阿May', ui: '做咗小宁嘅狗头军师，兩個室友固定星期日食早餐', s: '阿May 看见你对着手机改了四遍一句话，直接宣布破案。她说以后广东话课要加一个单元：吵架和撒娇。', now: '你的狗头军师；也会抱怨你不在家，两个人改成固定一起吃周日早餐' },
    { who: '小雨', ui: '每次視像都問「那个人」有冇食飯', s: '你在视频里告诉小雨。她没说话，画了两只熊猫，中间空了一格。你问为什么空着，她说「先看看」。', now: '每次视频会问「那个人」有没有吃饭；画里那一格慢慢有了轮廓。她按自己的节奏来，不催她' },
    { who: 'Kelvin', ui: '照樣搶話，不過小宁冇咁易俾佢激親', s: 'Kelvin 开会时酸你最近准时下班。你这次没跟他吵，只说：「活干完了。」全组安静了两秒。', now: '还是爱抢话，但你没那么容易被他激到了；同事之间的事，不拿他来激用户' },
    { who: '妈妈', ui: '唔再安排相親，但仲係會擔心離得遠', s: '妈妈又发来一个相亲对象，你终于说你有男朋友了。电话那边安静了好久，然后问了一串问题，最后一个是：「那你还回不回成都？」你听得出来她难过。', ask: ['小宁妈妈托她问你：「你喜欢我女儿哪一点？」只能说一样。', ['她嘴硬，但很心软', '她做什么都很认真', '跟她在一起很好笑']], now: '不再安排相亲；担心换成了「离得远」，偶尔还是会叹气，你们在慢慢谈' },
    { who: '爸爸', ui: '寄嘢變咗寄兩份', s: '爸爸没多问，隔天寄来一箱底料，上面写着「微辣，给香港人」。你打开一尝，一点都不微。', now: '寄东西都寄两份；悄悄帮你在妈妈面前说话' },
  ],
  hana: [
    { who: '阿 Sam', ui: '終於會講明邊句係粗口', s: '阿 Sam found out at lunch and taught you a "congratulation" in Cantonese. You said it to a client. It was not a congratulation.', now: '終於良心發現，會先講明邊句係粗口；午飯預你早走去見佢' },
    { who: '由佳', ui: '成日同 Hana 比較大家另一半有幾奇怪', s: '你同由佳講咗。佢喺電話尖叫，跟住突然喊，因為以前每次都係佢聽你喊，今次終於唔同。', now: '成日同你比較大家另一半有幾奇怪；會提你「唔好又一個人忍」' },
    { who: 'Kuro', ui: '重新夾咗打機日子，仲會叫埋你入隊', s: '你喺打機嗰陣同 Kuro 講。佢靜咗成局，打完先話 gg，問以後逢星期幾唔使等你。你覺得有少少對唔住。', now: '純粹隊友，你哋重新夾咗打機日子，佢會叫埋用戶入隊；唔好再用佢引用戶呷醋' },
    { who: 'おばあちゃん', ui: '每次通電話都問起你，慢慢記住你鍾意嘅味', s: '嫲嫲聽完淨係問：「あの子は、甘いもの食べる？」（佢食唔食甜）然後寄嚟嘅和菓子由六件變咗八件。', ask: ['Grandma asks: "Does he like sweet things?" What should Hana say?', ['Yes. Especially if Hana made it', 'Not too sweet. But I want to try hers', 'Tell her I will learn the proper way to eat it']], now: '每次通電話都問起佢，慢慢記得佢鍾意嘅味；你怕自己報喜唔報憂，學緊同佢講多啲' },
    { who: 'お母さん', ui: '仲會問幾時返福岡，但肯聽 Hana 自己點諗', s: '媽媽聽到之後好有禮咁話「よかったね」，隔咗一日先打返嚟，問你係咪因為咁先唔想返福岡。你第一次冇講「對唔住」，慢慢解釋係你自己想留低。', now: '仲會問幾時返嚟，但唔再當你係任性；開始將你當大人咁傾間舖嘅事' },
  ],
  dahye: [
    { who: '수빈', ui: '自封你哋嘅御用記者，成日要獨家', s: '수빈 由你啲相嘅笑容推理到，用記者語氣連發五條問題。最後一條佢放低咗語氣：「He is not like the last one, right?」', now: '做咗你哋嘅御用記者，成日要「獨家」；見你開心，佢冇再擔心咁多' },
    { who: 'Mrs. Wong', ui: '收山唔做媒人，改咗監督 Dahye 準時去約會', s: 'Mrs. Wong 又帶咗張男仔相嚟，你終於話唔使喇。佢好失望咁收返張相，跟住問你男朋友有冇叔伯兄弟，因為佢仲有個孫女。', now: '收山唔再幫你做媒，改咗監督你有冇準時落堂去約會' },
    { who: '민재', ui: '失戀會打俾家姐，順便問埋你點睇', s: '민재 話要保護家姐，send 咗份十條嘅問卷嚟。第七條寫住「你有冇車」，第八條「冇車都得」。', ask: ['민재\'s final question: "If my sister is angry, what do you do?"', ['Order fried chicken, then listen', 'Listen first, chicken later', 'Ask you, you have more experience']], now: '半夜失戀會打俾你，順便問埋「형」點睇；扮成熟扮得更落力' },
    { who: 'Jason', ui: '知道 Dahye 會講「唔得」，講嘢認真咗', s: 'Jason 見你改咗星期日唔開堂，以為你俾第二間挖角。你話係因為想有一日假期，佢望住你好似見到鬼。', now: '傾合約嗰陣知道你唔會再乜都應承，對你講嘢認真咗；純粹工作關係' },
    { who: '아빠', ui: '問完膊頭，會問多句你', s: '아빠 照舊淨係問你膊頭。收線之前停咗一停，加多句：「그 친구는… 바다 좋아하나?」（嗰個朋友，鍾唔鍾意海？）', now: '每次視像問完膊頭會問多句佢；엄마 話佢執好咗多一件雨衣喺船上' },
  ],
};
const FIRST = 2 * DAY;
const GAP = 7 * DAY;

// 同一段關係先計；分開過再一齊就由頭嚟過
export function ensureCrowd(st, ts = Date.now()) {
  if (!st.crowd || st.crowd.since !== (st.togetherAt || 0)) st.crowd = { since: st.togetherAt || 0, at: 0, know: [], open: null };
  return st.crowd;
}
const known = (k, who) => k.know.find((x) => x.who === who);

export function crowdDue(c, st, user, ts = Date.now()) {
  const list = CROWD[c.id];
  if (st.stage !== 'together' || !st.togetherAt || !list || liveDate(st, ts) || nearOn(st, ts)) return null;
  const k = ensureCrowd(st, ts);
  const hk = hkNow(ts);
  if (hk.hour < 10 || hk.hour >= 23) return null;
  const x = list.find((y) => !known(k, y.who));
  if (!x || ts - st.togetherAt < FIRST || ts - k.at < GAP + hash01(`${c.id}|${k.know.length}|crowd`) * 4 * DAY) return null;
  if (x.ask && ['sick', 'ot', 'oncall'].includes(user?.status)) return null; // 要你答嘅留返你得閒
  const ref = `crowd-${x.who}`;
  return {
    key: `crowd-${hk.date}`, kind: 'play', psub: 'crowd', who: x.who, now: x.now,
    ...(x.ask ? { ask: { kind: 'crowd', ref, fixed: { question: x.ask[0], options: x.ask[1] } } } : {}),
    seed: `你圈子嘅人對你拍拖有反應，講俾佢聽：${x.s}（如果之前傾過 ${x.who} 已經知，或者你人生已經有變化而唔夾，就當係後續、改到夾，唔好當第一次知。）講呢個人點樣，同你自己聽到之後嘅感受；唔使人人都開心晒。唔好用呢件事催佢見面、結婚或者俾承諾。${x.ask ? '最後轉達嗰條問題，唔好列選項（app 會顯示）。' : ''}1–4 個泡泡。play.story 用一句寫低。`,
  };
}
export function markCrowd(st, sp, { out = null, ts = Date.now() } = {}) {
  const k = ensureCrowd(st, ts);
  k.at = ts;
  if (!known(k, sp.who)) k.know.push({ who: sp.who, at: ts, said: '' });
  const story = str(out?.play?.story).slice(0, 140);
  return [{ text: `${sp.who} 知道咗我同佢一齊${story ? `：${story}` : ''}`, category: 'my_life', importance: 3 }];
}
const answered = (st, ref) => known(ensureCrowd(st), String(ref || '').slice(6));
export const crowdCardOpen = (st, ref) => st.stage === 'together' && !!answered(st, ref) && !answered(st, ref).said;
export function answerCrowd(st, ref, label) {
  const x = answered(st, ref);
  if (!x) return null;
  x.said = str(label).slice(0, 80);
  return { note: `佢答咗 ${x.who} 嗰條問題：「${x.said}」。你先有自己反應，再轉達俾 ${x.who}；${x.who} 可以有一句好短、好似佢性格嘅回應，唔好一次過講晒佢點睇。`, mem: { text: `${x.who} 問過佢一條問題，佢答「${x.said}」，我轉達咗`, category: 'us', importance: 3 } };
}

export function crowdNotes(c, st, ts = Date.now()) {
  const list = CROWD[c.id];
  if (st.stage !== 'together' || !list) return '';
  const k = ensureCrowd(st, ts);
  const know = k.know.map((x) => [x, list.find((y) => y.who === x.who)]).filter(([, y]) => y);
  const rest = list.filter((y) => !known(k, y.who)).map((y) => y.who);
  return [
    '# 你拍拖之後，圈子嘅變化（同上面「你嘅圈子」有出入，以呢度為準）',
    ...know.map(([x, y]) => `- ${x.who}：已經知。${y.now}。${x.said ? `佢答過 ${x.who}：「${x.said}」，${x.who} 記得。` : ''}`),
    rest.length ? `- 未正式講：${rest.join('、')}。舊對話講過佢已經知，就當知；否則遲啲一個一個講，唔使急，唔好今次自己寫佢哋知道咗。` : '',
    '- 冇人會再同你做媒、催你搵對象或者安排相親；未知嘅人提起，你會自己推咗，唔使用嚟激用戶呷醋。',
    '- 朋友同屋企人仲有自己生活，提起佢哋唔使次次都講到拍拖。你都仲有自己時間，唔會因為拍拖唔見晒啲朋友。',
  ].filter(Boolean).join('\n');
}
// ❤️ 頁：邊個已經知、而家點
export const crowdNow = (c, st, who) => (st.stage === 'together' && known(ensureCrowd(st), who) ? CROWD[c.id]?.find((y) => y.who === who)?.ui || '' : '');
