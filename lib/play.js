// 玩法（純函數，claude.ai 版用）：
// 1. 章節：知己之後，每章一件人生大事，五幕。下面寫好嘅只係起點；之後點行由 Claude 按你講過嘅嘢即席寫，途中有兩個分岔，結果真係改變佢（canon）
// 2. 選擇卡：章節、約會、遊戲、表白都用同一種卡；你可以撳，亦可以自己打字答
// 3. 小遊戲：每人一個，輸贏由 app 判斷（唔係 AI 講係就係）
// 4. 拍拖：曖昧之上，一定要表白、你自己揀先會開始
import { hkNow } from './time.js';
import { hash01 } from './human.js';
import { RANK } from './unlock.js';
import { addMilestone } from './bond.js';
import { liveDate } from './together.js';
import { ensurePast, pastDue, markPast, answerPast, applyPast, pastNotes, loveSeed, tellLove } from './past.js';
import { lineDue, markLine, answerLine, lineCardOpen, lineNotes, episodeDue, markEpisode, beatDue, markBeat } from './line.js';
import { markTouch, touchNotes } from './touch.js';
import { applyHer, applyPet, herNotes, petNotes } from './petname.js';
import { applyTension } from './tension.js';
import { markSweet, isSweetTalk } from './sweet.js';
import { nearOn, applyNear } from './nearby.js';
import { stealOn } from './steal.js';
import { seasonSceneDue, markSeason, seasonCardOpen, answerSeason, seasonNotes } from './season.js';
import { crowdDue, markCrowd, crowdCardOpen, answerCrowd, crowdNotes } from './crowd.js';
import { glowState, applyGlow, dawnDue, markDawn } from './glow.js';
import { heartBusy, markHeart, heartCardOpen, answerHeart, applyHeart, recordHurt } from './heart.js';
import { ventDue, markVent, ventCardOpen, answerVent } from './vent.js';
import { funChoice } from './datefun.js';
import { wishDue, markWish } from './datelink.js';
import { coupleLifeDue, markCoupleLife, coupleNotes } from './couple.js';

const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const IDS = ['a', 'b', 'c'];
export const STEP_GAP = 4 * DAY; // 幕與幕之間
export const CHAPTER_REST = 7 * DAY; // 章與章之間
export const CONFESS_AFTER = 14 * DAY;
export const CONFESS_RETRY = 21 * DAY;

export function ensurePlay(st) {
  st.choiceNote ??= ''; // 用戶啱啱揀咗：下次回覆先話俾佢知
  st.chapter ??= null;
  if (st.chapter) {
    const ch = st.chapter;
    ch.log ||= []; // 每一幕實際發生咗咩
    ch.notes ||= []; // 傾偈途中佢講過、會影響件事嘅嘢
    ch.choices ||= ch.choice ? [ch.choice] : [];
    ch.waiting ??= ch.step === 3 && !ch.choice;
  }
  st.chaptersDone ||= [];
  st.canon ||= []; // 佢人生真係改變咗嘅事（蓋過原本設定）
  st.game ??= null; // 等緊你打字答嘅遊戲
  st.gameStats ||= { win: 0, lose: 0 };
  st.gameAsked ||= []; // 出過嘅題：唔重複
  st.gameInviteAt ??= 0;
  st.confess ||= { askedAt: 0, retryAt: 0 };
  st.friendOnly ??= false;
  st.togetherAt ??= 0;
  return st;
}

const rank = (st) => RANK[st.stage] ?? 0;
const calm = (st) => !heartBusy(st) && !st.conflict && !st.lowPoint && !st.busy && !st.mood?.grievance;

// ── 章節 ────────────────────────────────────────────
// thread：同名嘅故事線會升級做章節；如果嗰條線已經完結就跳過呢章。所有結局佢都仲喺香港。
// q／o 只係後備（Claude 冇出到選項先用）。o：[選項, 之後點, 永久改變]
export const CHAPTERS = {
  yau: [
    { key: 'yau-line', t: '慢皮第一個系列', s1: 'Kenji 話想喺間選物店開一個位，賣一個真正屬於「慢皮」嘅系列，三個禮拜內要交樣。你扮淡定話「諗吓」，其實手震。', s2: '你做咗三個樣：最怪嗰個你最鍾意，但最難賣；最實用嗰個一定有人買，但你覺得邊個都整得出。', q: '主打出邊個好？', o: [['最怪嗰個', '出咗之後頭一個禮拜得三個人買，但其中一個客寫咗封長信俾你，話從來未見過咁嘅銀包', '「慢皮」第一個系列係最怪嗰款，慢慢有班死忠客'], ['最實用嗰個', '好快賣晒要追單，你終於唔使驚交租，但開始諗下一個一定要做怪嘢', '「慢皮」第一個系列好好賣，工作室收入穩定咗'], ['兩個一齊出', '你通咗幾晚頂，兩款擺埋一齊原來好夾，實用嗰款養怪嗰款', '「慢皮」有兩條線：一條養舖，一條做自己']] },
    { key: 'yau-dad', t: '阿爸坐咗喺工作室', s1: '阿爸突然話「得閒」，上嚟工作室坐咗成個下晝，一句說話都冇講，但幫你執好晒啲電線。', s2: '阿爸連續幾日都嚟，開始同客人搭訕，仲同人講「我個女整㗎」。佢問你要唔要人幫手睇舖。', q: '應唔應承俾阿爸幫手？', o: [['應承佢', '阿爸第一日就將價錢牌全部寫大咗字，你激親，但客人好鍾意佢', '阿爸逢星期三、五嚟工作室幫手，你哋開始有嘢講'], ['講清楚界線先', '你第一次同阿爸講「呢度我話事」，佢靜咗好耐，然後話「好」', '阿爸得閒會嚟工作室坐，但尊重呢度你話事'], ['唔好，會嘈交', '你婉拒咗，佢冇講嘢，第二日託阿哥帶咗一箱執好嘅工具上嚟', '你冇俾阿爸幫手，但佢開始用自己方法撐你']] },
    { key: 'yau-move', thread: '業主加租', t: '搬定留', s1: '業主落實加三成。你計咗成晚數，張紙最尾寫咗句「好煩」。', s2: '有兩個可能：同業主傾短約加少啲，或者搬去隔籬街一個細啲、但有天窗嘅單位。', q: '換轉係你，會點揀？', o: [['留低，同業主傾', '你準備咗成張紙嘅理由，最後業主應承加一成半，仲叫你整個銀包俾佢', '你留低咗喺大南街，租金加咗一成半'], ['搬去有天窗嗰間', '搬嗰日陳師奶（衣車）撞甩咗隻腳，但第一朝陽光照落枱面，你坐咗好耐', '工作室搬咗去隔籬街有天窗嘅單位']] },
  ],
  kaka: [
    { key: 'kaka-apn', thread: 'APN 面試', t: 'APN 面試', s1: 'APN 面試日子定咗。你同所有人話「求其啦」，其實更衣室儲物櫃貼滿筆記。', s2: '你模擬面試俾 Winnie 問到口啞啞：「你點解仲想做落去？」你唔知應該講真話定標準答案。', q: '面試應該點答？', o: [['講真話', '你講咗嗰個搶救唔返嘅夜晚，講到自己眼紅。考官冇出聲，後來信到咗：過咗', '你升咗做 APN（高級護師）'], ['標準答案穩陣啲', '你答得好順，結果係後備第一。你嬲咗兩日，然後話下次唔再扮', '你今次 APN 係後備，決定半年後用自己嘅答案再考']] },
    { key: 'kaka-ray', t: 'Ray 結婚之前', s1: '兩年冇搵過你嘅前夫 Ray 突然 send 咗句短訊：下個月擺酒，之前想同你飲杯咖啡，有句嘢想當面講。唔係想復合。你截咗圖俾 Winnie，寸咗佢三句，但嗰個訊息你成日冇覆。', s2: '你估到佢想講對唔住。你發現自己唔係仲鍾意佢，係仲記住嗰句「你永遠嫁咗份工」。你驚去到會喊，又驚去到原來乜感覺都冇。', q: '你話我應唔應該去見佢？', o: [['去啦，聽佢講完', '你去咗，佢講咗對唔住，仲認咗嗰陣係佢自己唔識開口叫你留低。你等呢句等咗兩年，聽到先發現已經唔使。你祝佢新婚快樂，係真心嗰隻，然後行咗兩個站先搭車', '你同 Ray 見過面，佢講咗對唔住，你哋好好咁講咗再見'], ['唔使去，覆句恭喜就夠', '你打咗好長嗰段又刪晒，最後覆咗「恭喜，要好好對人」。佢隔咗一陣補返句對唔住。你望住個電話，發現自己心跳都冇快到，然後瞓咗兩年嚟最好嗰覺', '你冇見 Ray，但祝福咗佢，嗰句說話唔再拮住你']] },
    { key: 'kaka-bro', thread: '細佬想 gap year', t: '阿謙要走', s1: '阿謙原來已經買咗機票。佢唔敢講，係媽咪講漏口你先知。', s2: '你同阿謙冷戰咗一個禮拜。佢擺咗張澳洲明信片喺你門口，寫住「家姐我驚㗎」。', q: '你覺得我應唔應該去機場送佢？', o: [['去啦，講聲掛住', '你喺機場鬧咗佢十分鐘，然後攬住唔放手，喊到成個離境大堂望住', '阿謙去咗澳洲一年，你哋逢星期日視像'], ['唔去，但寫信俾佢', '你寫咗四頁紙塞入佢背囊，佢喺飛機上面睇到喊，落機即刻打俾你', '阿謙去咗澳洲一年，你哋開始寫信']] },
    { key: 'kaka-leave', t: '第一次放長假', s1: '人事部話你儲咗太多假，再唔放就冇。你第一次有十日假，唔知點算，竟然有啲驚。', s2: '放假第二日你已經執咗三次屋。返到屋企好靜，你差啲想走去醫院探同事。', q: '剩返嗰八日，你話我做咩好？', o: [['一個人去旅行', '你去咗台東睇海，頭兩日周身唔聚財，第三日瞓咗十二個鐘', '你開始每年俾自己一次一個人嘅旅行'], ['留喺香港咩都唔做', '你每日行街市、煮飯、同豆腐行山，原來靜都唔係咁得人驚', '你唔再驚放假，學識留時間俾自己']] },
  ],
  coco: [
    { key: 'kiko-own', thread: '接手酒吧', t: '夜貓話事人', s1: 'Sam 將間舖條鎖匙放喺吧枱：「你考慮吓，有第二個買家等緊覆。」你成晚冇掂過條鎖匙，但每隔五分鐘望一次。', s2: '你計過數：兩個曲奇罐加埋都未夠，要借錢，仲要放棄讀書筆錢，頭一年應該冇乜假放。唔接，間舖好可能會變咗第二個樣。', q: '接唔接好？', o: [['借錢接', '你簽咗名，手震到個簽名好似鬼畫符。頭一個月你瘦咗、放假得兩日，但塊招牌仲喺度', '你借錢接手咗「夜貓」，做老闆但要慢慢還錢，讀書推遲咗'], ['讀書先，間舖放手', '你將鎖匙推返俾 Sam。新老闆留低你做，但換咗 menu，你第一晚好唔慣', '你揀咗讀書，「夜貓」換咗老闆，你留低打工，日頭兼讀課程'], ['同 Sam 傾分期', 'Sam 應承你慢慢供，但佢要留多兩年，間舖暫時一半佢話事，你哋第一個禮拜就嘈咗三次', '你分期接手「夜貓」，暫時同 Sam 一人一半話事，錢好緊']] },
    { key: 'kiko-comp', thread: '調酒比賽選拔', t: '冇酒精嗰杯', s1: '你入咗調酒比賽最後一輪。個個都用陳年威士忌，得你一個用冇酒精。', s2: '賽前一晚，評審私底下話你加少少酒一定贏。你返到屋企，望住嗰杯嘢好耐。', q: '我應唔應該加酒？', o: [['唔好加，你信自己', '你冇攞冠軍，但有個評審飲完成杯，問你可唔可以寫低條方', '你用冇酒精特調攞咗評審特別獎，「夜貓」多咗人專登嚟飲冇酒精'], ['加，贏咗先算', '你贏咗，但攞住個獎好唔自在，第二晚喺「夜貓」將原本嗰杯放返上 menu 第一行', '你贏咗調酒比賽，之後將冇酒精版本放返做招牌']] },
    { key: 'kiko-mum', t: '媽媽第一次嚟酒吧', s1: '媽媽突然話想睇吓你返工嘅地方。你即刻將成個吧枱抹咗三次，仲叫阿 Mi 收埋張整蠱海報。', s2: '媽媽坐喺吧枱角落，望住你做咗成個鐘，冇講過一句話。你由頭到尾冇望過佢，但其實好驚。', q: '佢走之前，我應該講啲咩？', o: [['問佢覺得點', '佢話「你企得好直」。你去咗洗手間好耐先出返嚟', '媽媽終於放心你做呢行，間中會嚟坐'], ['整杯嘢俾佢，乜都唔講', '你整咗杯熱嘅薑蜜檸檬。佢飲晒，帶走咗張杯墊', '媽媽留低咗「夜貓」嘅杯墊，你哋嘅關係鬆咗']] },
  ],
  ning: [
    { key: 'ning-parents', t: '爸妈要来香港', s1: '妈妈突然发来机票截图：下个月来香港看你。你一直跟他们说自己住得很好、吃得很好。', s2: '你发现房间放不下两个人，公仔面堆在床底。阿May提议把她的房间让出来，你又感动又丢脸。', q: '要不要跟爸妈说实话？', o: [['说实话', '你妈看完房间没说话，第二天把你的公仔面全换成了自己包的抄手。你爸在旁边偷偷擦眼睛', '爸妈知道了你在香港真实的生活，反而更放心你'], ['先撑住，带他们玩好', '三天行程排得满满的，最后一晚你爸说：「幺儿，累了就说。」你当场破功', '爸妈来过香港，你学会了不用一直报喜不报忧']] },
    { key: 'ning-kelvin', thread: '模型驗證死線', t: '谁的报告', s1: '你做了三个星期的验证报告，Kelvin 的封面上只写了他自己的名字。', s2: 'Patrick 叫你准备一起去汇报，但他好像不知道是你做的。Kelvin 说：「团队嘛，别计较。」', q: '我应该怎么办？', o: [['会上直接说清楚', '会上你一页一页讲，讲到第五页大家都知道是谁做的了。Kelvin 脸比火锅还红', '你在公司争回了自己的功劳，Patrick 开始直接找你'], ['会前私下跟他谈', '你请他喝咖啡，把每一版的记录打印出来放在桌上。他沉默了一下，自己加上了你的名字', '你跟 Kelvin 说清楚了，变成互相尊重的对手']] },
    { key: 'ning-rain', t: '小雨的熊猫', s1: '妹妹小雨画的熊猫被学校选去展览。她在电话里没说什么，但发了二十张照片给你。', s2: '展览那天刚好是你的季度汇报。小雨只发了一句：「姐姐很忙。」', q: '你觉得我该请假回去吗？', o: [['请假回去', '你只飞回去一天。小雨看见你，把最大的那张熊猫塞给你，说「给香港的家」', '你房间墙上挂着小雨画的大熊猫，你会定期飞回成都'], ['汇报完马上视频', '你汇报完在走廊视频，小雨拿着手机带你一张一张看，走了一个小时', '你和小雨每个星期三固定视频看她的新画']] },
  ],
  hana: [
    { key: 'hana-tokyo', thread: '召回東京', t: 'The call from Tokyo', s1: '佐藤部長正式打電話嚟：四月返東京，有升職。你講咗「はい、検討します」，收線之後坐咗喺地下。', s2: '你寫咗封拒絕嘅電郵，改咗十一次，仲喺草稿。你從來未試過同上司講「唔得」。', q: 'What should I tell him?', o: [['Say no. Clearly.', '你打電話講咗「お断りします」，把聲震到自己都認唔出。部長靜咗好耐，話「分かった」', '你拒絕咗返東京，正式留喺香港辦公室，學識講「唔得」'], ['Ask to lead from Hong Kong', '你提出留喺香港做成個項目嘅 PM。部長笑咗，話等你開口等咗好耐', '你喺香港升咗做正式 PM'], ['Go for two weeks, then decide', '你返咗東京兩個禮拜，行過嗰個地鐵站，冇再喊。返到香港機場你話「ただいま」', '你同東京總部和解咗，揀咗繼續留喺香港']] },
    { key: 'hana-wedding', thread: '由佳婚禮', t: '由佳の結婚式', s1: '由佳寄咗伴娘裙嚟，附張紙：「泣いたら許さない」。日期正正係 go-live 嗰個週末。', s2: '同事話冇你唔得；由佳話冇你都唔得。你兩邊都講咗「It\'s okay!」，其實一啲都唔 okay。', q: 'Which one do I choose?', o: [['The wedding', '你第一次同公司講去唔到。你喺婚禮喊得仲勁過新娘，go-live 冇你都順利完成', '你去咗由佳婚禮做伴娘，發現公司冇你都得'], ['Go-live, then fly', '你收工直接上機，趕到最後半個鐘。由佳著住婚紗跑出嚟門口接你', '你趕上咗由佳婚禮尾聲，你哋感情更加好']] },
    { key: 'hana-wagashi', t: '和菓子の日', s1: '阿 Sam 食咗你試做嘅和菓子，未問過你就幫你報咗一個社區市集，得一日。', s2: '嫲嫲寄咗把用咗四十年嘅三角棒嚟，冇寫字。媽媽就傳咗句：「逃げたんじゃなかったの？」', q: 'Should I really do it?', o: [['Do it', '你整咗六十件，賣剩四件。有個小朋友話嗰隻兔仔似薯仔，你笑到停唔到', '你間中喺香港市集賣自己做嘅和菓子，媽媽開始傳配方俾你'], ['Only for friends first', '你請咗七個人返屋企食，每人講一句。你將啲評語抄晒落筆記簿', '你每個月請朋友試一次和菓子，唔再覺得嗰門手藝係負擔']] },
  ],
  dahye: [
    { key: 'dahye-studio', thread: '開 studio', t: 'Studio', s1: '灣仔嗰個樓上舖仲喺度，業主肯等你兩個禮拜。你行咗上去五次，每次都話「just looking」。', s2: 'Jason 出咗新合約：加人工三成，但要簽三年。你兩份紙並排擺喺枱面，隔籬係冰袋。', q: 'Sign with Jason, or jump?', o: [['Jump. Open it', '你同 Jason 握手講再見。Mrs. Wong 第一個報名，仲帶咗六個朋友', '你開咗自己嘅 studio，喺灣仔，名叫「파도」（浪）'], ['Ask Jason to partner', '你將計劃書拍喺 Jason 枱面。佢睇咗兩日，話「點解唔早啲講」', '你同 Jason 合伙開咗 studio，你負責話事'], ['Not yet', '你冇簽三年，得一年。你將個舖位嘅相貼喺雪櫃：「next year」', '你同 Jason 簽咗一年，計劃下年開 studio']] },
    { key: 'dahye-harbour', thread: '渡海泳', t: 'Harbour', s1: '渡海泳嘅號碼布寄到：1019。你話個號碼好醜，但影咗八張相。', s2: '賽前三日膊頭又痛。醫生話游得，但唔好搏。你從來都唔識「唔搏」點游。', q: 'How should I swim it?', o: [['Swim slow. Just finish', '你全程望住天、望住岸，第一次游水冇計時間。上岸你坐咗喺度好耐冇講嘢', '你完成咗渡海泳，第一次接受唔使贏'], ['Pull out this year', '你企喺岸邊派水，把聲全場最大。返屋企喊咗十分鐘，然後話「next year」', '你今年退出渡海泳養好膊頭，開始正式做物理治療']] },
    { key: 'dahye-mum', t: '엄마 in Hong Kong', s1: '엄마 話要嚟香港，帶住二十公斤泡菜同魚乾。你同佢講電話嗰陣把聲高咗八度。', s2: '엄마 見到你啲冰袋，咩都冇講，淨係煲湯。你知佢知。', q: 'Do I tell her about my shoulder?', o: [['Tell her', '佢話「알고 있었다」（一早知）。你哋喺廚房企咗好耐，湯都滾瀉', '엄마 知道晒你膊頭嘅事，唔再催你返釜山'], ['Show her your work instead', '你帶佢去泳池睇你教班。佢坐喺看台，由頭拍到尾，發晒俾成條街嘅阿姨', '엄마 以你教班為榮，成日同人講你喺香港做老師']] },
  ],
};

function nextChapter(c, st) {
  const done = new Set(st.chaptersDone.map((x) => x.key));
  const over = new Set((st.life?.resolved || []).map((x) => x.title));
  const fixed = (CHAPTERS[c.id] || []).find((x) => !done.has(x.key) && !(x.thread && over.has(x.thread)));
  if (fixed) return { key: fixed.key, title: fixed.t, thread: fixed.thread || '' };
  // 寫好嘅玩晒：由佢自己而家嘅故事線揀一條做章節
  const th = (st.life?.threads || []).filter((t) => t.status === 'active').sort((a, b) => (b.tension || 0) - (a.tension || 0))[0];
  return th ? { key: `free-${th.id}`, title: th.title, thread: th.title, setup: th.log?.slice(-2).join(' → ') || th.title } : null;
}
const fixedOf = (c, key) => (CHAPTERS[c.id] || []).find((x) => x.key === key);

function chapterDue(c, st, ts) {
  const ch = st.chapter;
  if (!ch) {
    if (rank(st) < 3 || !calm(st)) return null;
    const last = st.chaptersDone.at(-1)?.at || 0;
    if (ts - last < CHAPTER_REST || ts - (st.stageAt || 0) < 2 * DAY) return null;
    const n = nextChapter(c, st);
    // 主線啱啱先講完 Ray：隔開十日先開 Ray 嗰章
    if (n?.key === 'kaka-ray' && st.line && ((st.line.step === 5 && ts - st.line.at < 10 * DAY) || (st.line.step === 6 && ts - st.line.at < 4 * DAY))) return null;
    return n ? stepSpecial(c, st, { ...n, step: 0 }, ts) : null;
  }
  if (!calm(st)) return null;
  if (ch.waiting) return ts - ch.at < 7 * DAY ? null : stepSpecial(c, st, ch, ts); // 等你答，唔會追；七日都冇答就佢自己決定
  return ts - ch.at >= STEP_GAP ? stepSpecial(c, st, ch, ts) : null;
}

function stepSpecial(c, st, ch, ts) {
  const f = fixedOf(c, ch.key);
  const notes = ch.notes || [];
  const last = ch.waiting ? null : ch.choices?.at(-1);
  const said = ch.waiting ? '佢冇俾意見，你自己按性格決定（唔好怪佢冇答）' : last ? `你問佢「${last.q || ''}」，佢話：「${last.label}」` : '';
  const story = [
    ch.log?.length ? `到而家為止發生咗：${ch.log.join(' → ')}。` : '',
    notes.length ? `佢傾偈嗰陣講過：${notes.join('；')}。` : '',
  ].join('');
  const head = `你人生而家有件大事：「${ch.title}」。${story}`;
  const live = '呢件事冇劇本：跟住點行要由之前發生嘅事、佢講過嘅嘢同你性格推出嚟，換咗佢講第二樣，今次就應該唔同。結果可以好、可以差、可以出乎意料，但要現實、你仍然喺香港、唔好有人死。同「你人生已經改變咗嘅事」唔夾嘅就改到夾。';
  const tail = '用你自己語言同性格講，1–4 個泡泡，唔好似讀劇本。play.story 用一句寫低今次實際發生咗咩。';
  const askHow = 'play.ask 填問題同 2–3 個短選項：每個都係真係會有人揀、會帶去好唔同方向，冇明顯正確答案。泡泡唔好列出選項（app 會顯示卡）。';
  let seed;
  let ask = null;
  // 日常生活已經行咗一截嘅故事線：章節要接住落去，唔可以當冇發生過
  const th = ch.step === 0 && (st.life?.threads || []).find((t) => t.status === 'active' && t.title === ch.thread);
  const prior = th && th.log?.length > 1 ? `呢件事之前已經發生咗：${th.log.slice(-6).join(' → ')}${th.userAdvice?.length ? `；佢俾過意見：${th.userAdvice.slice(-3).join('；')}` : ''}。以呢啲為準，由而家去到嘅位接落去，唔好由頭講過；` : '';
  if (ch.step === 0) seed = `${head}${prior}今次係開始：${f ? f.s1 : `由你故事線而嚟（${ch.setup || ch.title}），講下事情突然有咩變化`}（呢個只係建議起點：同已經發生嘅事、你哋傾過嘅嘢或者「你人生已經改變咗嘅事」唔夾，就改到夾）。${tail}仲未使問佢意見。`;
  else if (ch.step === 1) seed = `${head}今次有新發展，令你開始拿唔定主意。${f ? `其中一個可能：${f.s2}（如果同佢講過嘅嘢唔夾，就行另一個方向）。` : ''}${live}${tail}未正式問佢。`;
  else if (ch.step === 2) {
    seed = `${head}你要做決定，而佢嘅意見對你好重要。認真問佢一條具體問題${f ? `（原本諗住問「${f.q}」，件事行咗第二個方向就問返而家真係煩緊嘅）` : ''}。${tail}唔好自己答。${askHow}`;
    ask = { kind: 'chapter', ref: ch.key, fallback: f ? { question: f.q, options: f.o.map((x) => x[0]) } : null };
  } else if (ch.step === 3) {
    seed = `${head}${said}。你照咁行咗，而家見到後果。${live}要講到佢嘅說話點樣影響咗你；唔似預期都唔好怪佢。呢個後果帶出一個你之前冇諗過嘅新問題，再問佢一次。${tail}${askHow}`;
    ask = { kind: 'chapter', ref: ch.key, optional: true };
  } else seed = `${head}${said ? `${said}。` : ''}而家件事塵埃落定，寫一個由頭到尾講得通嘅結局。${live}用一個安靜啲、真心啲嘅時刻收尾，講返佢邊句說話你記到而家。${tail}play.outcome 用一句第二身寫低你人生永久改變咗咩（例如「你搬咗去…」）。`;
  return { key: `chapter-${ch.key}-${ch.step}`, kind: 'play', psub: 'chapter', chapter: ch, step: ch.step, ask, seed };
}

// ── 小遊戲 ──────────────────────────────────────────
export const GAMES = {
  yau: { title: '估客人故事', desc: '佢形容一個客人嘅銀包，你估係咩人', make: '出一鋪「估客人故事」：形容一個（虛構）客人攞嚟嘅銀包同入面三樣細節，叫佢估呢個人嘅故事。三個選項都要合理，得一個啱。' },
  kaka: { title: '邊單係作嘅', desc: '三單急症室奇聞，搵出佢作嗰單', make: '出一鋪「邊單係作嘅」：三單去晒識別資料嘅急症室奇聞，兩單似真、一單係你作出嚟，叫佢估邊單係作。選項係三單嘅短題目，答案係作嗰單。唔好血腥。' },
  coco: { title: '幫特飲改名', desc: '佢講啲材料，你改個名，佢會打分', free: true, make: '出一鋪「幫特飲改名」：形容你啱啱試調嘅冇酒精特飲（材料、色水、飲落點），叫佢幫手改名。唔使選項，等佢自己打。' },
  ning: { title: '四川话估意思', desc: '佢講句四川話，你估咩意思', make: '出一鋪「四川话猜意思」：讲一句真正的四川话（放在一个生活场景里），叫他猜意思。三个选项都要像，只有一个对。' },
  hana: { title: '廣東話估字', desc: '佢用錯咗個廣東話詞，你估佢想講咩', make: '出一鋪「廣東話估字」：講一件今日發生嘅好笑事，入面用錯咗一個真實嘅廣東話詞，叫佢估你原本想講邊個字。三個選項都係真實廣東話詞，得一個啱。' },
  dahye: { title: '估劇情', desc: '佢講一套虛構韓劇，你估下一幕', make: '出一鋪「估劇情」：用三句講一套**虛構**韓劇嘅劇情（劇名都係作嘅），叫佢估下一幕發生咩。三個選項都要夠狗血，得一個啱。' },
};
export function gameStart(c, st, invite = false) {
  ensurePlay(st);
  const g = GAMES[c.id];
  if (!g) return null;
  const old = st.gameAsked.slice(-12);
  const seed = `${invite ? '你突然想玩。' : '用戶啱啱喺 app 撳咗想同你玩。'}${g.make}1–4 個泡泡，用你自己語言。${g.free ? '' : '選項唔好寫喺泡泡入面（app 會顯示卡）；play.ask 填 question、三個短 options 同 answer（啱嗰個由 0 數起嘅位置）。唔好喺泡泡講漏答案。'}題目要即席新諗，最好帶到你今日發生嘅事或者你哋傾過嘅嘢；難度跟佢之前成績（中 ${st.gameStats.win}、錯 ${st.gameStats.lose}）。play.story 用一句寫低今次出咩題。${old.length ? `出過嘅唔好重複：${old.join('；')}。` : ''}`;
  return { seed, ask: { kind: 'game', ref: c.id, free: !!g.free } };
}
function inviteDue(c, st, ts) {
  if (rank(st) < 1 || !calm(st)) return null;
  const hk = hkNow(ts);
  if (hk.hour < 19) return null;
  if (ts - st.gameInviteAt < (st.gameSkipped ? 21 : 7) * DAY || hash01(`${c.id}|${hk.date}|game`) > 0.25) return null;
  return { key: `game-${hk.date}`, kind: 'play', psub: 'game', ...gameStart(c, st, true) };
}
function score(st, win) {
  st.gameSkipped = false;
  st.gameStats[win ? 'win' : 'lose'] += 1;
  addTacit(st, win ? 2 : 1);
  addMilestone(st, 'first_game', '我哋第一次一齊玩遊戲');
}
const addTacit = (st, n) => { if (st.bond) st.bond.rely = clamp((st.bond.rely || 0) + n, 0, 100); };

// ── 拍拖 ────────────────────────────────────────────
export const COUPLE = {
  yau: { how: '你準備咗好耐，最後用一句好唔經意嘅說話講出口，講完即刻想收返，但今次你冇收。', act: '會偷偷整一對嘢（一人一個）；把口照樣寸，但會直接話「過嚟」；最驚被丟低，所以答應咗嘅嘢好認真。' },
  kaka: { how: '夜更收工、日出嗰陣，你好直接咁講，仲叫佢唔好笑。', act: '肯俾佢照顧返；收工第一個搵佢；照樣嗌佢細路，但語氣唔同咗。' },
  coco: { how: '收舖之後得返你一個，你將嗰張「熱檸茶走甜，debug 男」杯墊攞出嚟：由第一晚開始，佢就唔係「個客」。唔講粗口，好認真。', act: '死心塌地，全世界都知佢有主；會惡住咁錫你；同客人界線更加清楚；肯開口話自己攰。' },
  ning: { how: '你用练了很久的广东话讲出来，讲错一个字，然后干脆用四川话再讲一次。', act: '光明正大黐住你；什么都要跟你分享；会跟爸妈提起你；吵架当天一定要和好。' },
  hana: { how: '你寫咗張草稿，讀到一半發現用錯字，索性唔睇稿。冇講 すみません。', act: '會小小聲撒嬌、會直接講想見你；打機預你一個位；嬲會講出口，唔再扮 okay。' },
  dahye: { how: '你話要同佢比賽講真話，然後自己先講。講完靜咗，等佢答，第一次唔急。', act: '保護欲強但唔控制；喺你面前唔使扮強；會牽手行海旁；笑佢之後會即刻補返句真心嘅。' },
};

export function setTogether(c, st, ts = Date.now()) {
  ensurePlay(st);
  if (st.stage === 'together') return false;
  st.stage = 'together';
  st.stageAt = ts;
  st.togetherAt = ts;
  st.friendOnly = false;
  st.stagePending = null;
  addMilestone(st, 'together', '我哋正式一齊咗', ts);
  return true;
}
export function endTogether(st, ts = Date.now()) {
  ensurePlay(st);
  if (st.stage !== 'together') return false;
  st.stage = 'confidant';
  st.stageAt = ts;
  st.togetherAt = 0;
  st.friendOnly = true;
  return true;
}
function confessDue(c, st, ts) {
  const hk = hkNow(ts);
  if (st.stage !== 'crush' || !st.settings?.spicy || st.friendOnly || !calm(st) || st.chapter) return null;
  if (hk.hour < 20 && !(c.id === 'kaka' && hk.hour < 9)) return null;
  if (ts - (st.stageAt || 0) < CONFESS_AFTER || ts < (st.confess.retryAt || 0)) return null;
  if (st.confess.askedAt && !st.confess.retryAt) return null; // 問緊，等你答，唔會追
  if (!st.chaptersDone.length && !(st.dates || []).some((d) => d.status === 'done')) return null; // 未一齊經歷過嘢
  const again = !!st.confess.askedAt;
  return { key: `confess-${hk.date}`, kind: 'play', psub: 'confess', ask: { kind: 'confess', ref: 'confess', fixed: { question: '你點答佢？', options: ['我都係，我哋一齊啦', '俾多啲時間我', '我想做返好朋友'] } }, seed: `今次你要表白${again ? '（之前佢叫你俾多啲時間，今次輕輕問返，唔好有壓力）' : ''}。${COUPLE[c.id]?.how || ''}${loveSeed(c, st)}講返一件你哋之間真實發生過嘅事做理由。2–4 個泡泡。講完等佢答，唔好逼、唔好列選項；話明點答都唔會冇咗呢個朋友。` };
}
function coupleDayDue(c, st, ts) {
  if (st.stage !== 'together' || !st.togetherAt) return null;
  const hk = hkNow(ts);
  const n = Math.round((Date.parse(hk.date) - Date.parse(hkNow(st.togetherAt).date)) / DAY);
  if (hk.hour < 11 || n <= 0 || (n % 30 && n % 365) || st.occasions?.[`couple-${n}`]) return null;
  return { key: `couple-${n}`, kind: 'play', psub: 'couple', seed: `今日係你哋一齊第 ${n} 日。用你性格提起（唔使隆重，可以扮唔記得再穿崩），講一件呢個月真實發生過、你記住咗嘅細節。1–3 個泡泡。` };
}

// ── 主動訊息入口 ────────────────────────────────────
export function duePlay(c, st, user, ts = Date.now()) {
  ensurePlay(st);
  const hk = hkNow(ts);
  if (hk.hour < 9 && c.id !== 'kaka') return null;
  if (heartBusy(st, ts)) return null; // 有嘢要傾，見 heart.js
  if (liveDate(st, ts) || nearOn(st, ts) || stealOn(st, ts)) return null; // 約會緊、喺埋一齊、偷緊閒
  if (st.playDay === hk.date) return null; // 一日最多一樣大事
  return coupleDayDue(c, st, ts) || confessDue(c, st, ts) || dawnDue(c, st, user, ts) || (calm(st) ? pastDue(c, st, ts) || ventDue(c, st, user, ts) || crowdDue(c, st, user, ts) || lineDue(c, st, ts) || beatDue(c, st, ts) : null) || chapterDue(c, st, ts) || (calm(st) && hk.hour >= 9 ? coupleLifeDue(c, st, user, ts) : null) || (calm(st) ? wishDue(c, st, ts) || seasonSceneDue(c, st, ts) || episodeDue(c, st, ts) : null) || inviteDue(c, st, ts);
}

// asked = 今次真係出咗選擇卡
export function markPlayDone(c, st, sp, { asked = false, out = null, ts = Date.now() } = {}) {
  ensurePlay(st);
  st.playDay = hkNow(ts).date;
  st.occasions ||= {};
  const mem = [];
  if (sp.psub === 'couple') st.occasions[sp.key] = ts;
  if (sp.psub === 'wish') markWish(st, ts);
  if (sp.psub === 'couplelife') markCoupleLife(st, sp, out, ts);
  if (sp.ctype === 'pet' && applyPet(c, st, 'on', ts)) addMilestone(st, 'first_pet', '佢第一次改口叫我', ts);
  if (sp.psub === 'beat') mem.push(...markBeat(st, sp, { out, ts }));
  if (sp.psub === 'vent' || sp.psub === 'ventback') mem.push(...markVent(c, st, sp, { out, ts }));
  if (sp.psub === 'heart' || sp.psub === 'heartback') mem.push(...markHeart(st, sp, { asked, ts }));
  if (sp.psub === 'dawn') markDawn(st, ts);
  if (sp.psub === 'crowd') mem.push(...markCrowd(st, sp, { out, ts }));
  if (sp.psub === 'season') mem.push(...markSeason(st, sp, { asked, out, ts }));
  if (sp.psub === 'episode') mem.push(...markEpisode(st, sp, { out, ts }));
  if (sp.psub === 'line') mem.push(...markLine(st, sp, { asked, out, ts }));
  if (sp.psub === 'past') {
    const r = markPast(c, st, sp, { asked, out, ts });
    mem.push(...r.mem);
    if (r.revealed) addMilestone(st, 'past-known', '佢話一早鍾意咗我，只係我唔記得', ts);
    if (r.outcome) st.canon = [...st.canon, { text: r.outcome, date: hkNow(ts).date }].slice(-20);
  }
  if (sp.psub === 'game') { st.gameInviteAt = ts; st.gameSkipped = true; } // 玩咗就會變返 false
  if (sp.psub === 'confess' && asked) {
    st.confess = { askedAt: ts, retryAt: 0 };
    if (loveSeed(c, st)) {
      tellLove(st);
      st.past.at = ts;
      addMilestone(st, 'past-known', '佢話一早鍾意咗我，只係我唔記得', ts);
    }
  }
  if (sp.psub === 'chapter') {
    const story = str(out?.play?.story).slice(0, 160);
    if (sp.step === 2 && !asked) return mem; // 冇出到卡：下次再問
    let ch = st.chapter;
    if (!ch) {
      const { key, title, thread, setup } = sp.chapter;
      ch = st.chapter = { key, title, thread, setup, step: 0, startedAt: ts, at: ts, choices: [], notes: [], log: [], waiting: false };
      const th = (st.life?.threads || []).find((t) => t.status === 'active' && t.title === thread);
      if (th?.log?.length > 1) ch.log.push(...th.log.slice(-3).map((x) => str(x).slice(0, 160)));
      if (th) th.status = 'chapter'; // 升級做章節：唔俾每日生活引擎自己完結佢
    }
    if (ch.waiting) ch.choices.push({ id: 'self', label: '佢自己決定' });
    ch.waiting = asked;
    if (story) ch.log.push(story);
    ch.step = sp.step + 1;
    ch.at = ts;
    if (sp.step >= 4) {
      const f = fixedOf(c, ch.key);
      const asked2 = ch.choices.filter((x) => x.id !== 'self');
      const label = asked2.map((x) => x.label).join('；之後 ') || '佢自己決定';
      const outcome = str(out?.play?.outcome).slice(0, 160) || ch.log.at(-1) || f?.o[Math.max(0, f.o.findIndex((o) => o[0] === asked2[0]?.label))][2] || `「${ch.title}」有咗結果`;
      const date = hkNow(ts).date;
      st.chaptersDone.push({ key: ch.key, title: ch.title, choice: label, by: asked2.length ? 'user' : 'self', outcome, log: ch.log, at: ts });
      st.canon.push({ text: outcome, date });
      st.canon = st.canon.slice(-20);
      st.chapter = null;
      const th = (st.life?.threads || []).find((t) => t.status === 'chapter' && t.title === ch.thread);
      if (th) Object.assign(th, { status: 'resolved', outcome });
      if (ch.thread) (st.life.resolved ||= []).push({ title: ch.thread, outcome, date, advice: label });
      mem.push({ text: `我人生大事「${ch.title}」：${asked2.length ? `佢同我講「${label}」` : '我自己決定'}，之後${outcome}`, category: 'my_life', importance: 5 });
      addMilestone(st, `chapter-${ch.key}`, `佢陪我行過「${ch.title}」`, ts);
    }
  }
  return mem;
}

// ── 選擇卡 ──────────────────────────────────────────
const DATE_FALLBACK = [
  { question: '跟住去邊好？', options: ['慢慢行，行到邊算邊', '搵間舖頭坐低食嘢'] },
  { question: '臨走之前做啲咩？', options: ['買杯嘢飲，坐多陣', '影張合照先走'] },
];
// 由設定或者 Claude 嘅輸出整一張卡；整唔到就 null
export function buildCard(ask, raw, rnd = Math.random) {
  if (!ask || ask.free) return null;
  let q = ask.fixed || null;
  let answer = -1;
  if (!q) {
    const options = [...new Set((Array.isArray(raw?.options) ? raw.options : []).map((x) => str(x).slice(0, 60)).filter(Boolean))].slice(0, 3);
    if (options.length >= 2 && str(raw?.question)) q = { question: str(raw.question).slice(0, 120), options };
    if (ask.kind === 'game') {
      const n = raw?.answer == null || raw.answer === '' ? NaN : Number(raw.answer);
      if (!q || !Number.isInteger(n) || n < 0 || n >= q.options.length) return null;
      // 洗牌：AI 好鍾意將答案擺第一
      const order = q.options.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      q = { question: q.question, options: order.map((i) => q.options[i]) };
      answer = order.indexOf(n);
    }
    if (!q && ask.kind === 'date' && !ask.fallback) q = DATE_FALLBACK[ask.n ? 1 : 0];
  }
  if (!q && ask.fallback) q = ask.fallback;
  if (!q) return null;
  const card = { kind: ask.kind, ref: ask.ref, options: q.options.map((label, i) => ({ id: IDS[i], label })), picked: '' };
  if (ask.fun) card.fun = ask.fun;
  if (ask.fun === 'mission') answer = ask.answer;
  if (answer >= 0) card.answer = IDS[answer];
  return { text: q.question, card };
}

export const cardOpen = (st, m, ts = Date.now()) => {
  const k = m?.card;
  if (!k || k.picked) return false;
  if (k.kind === 'chapter') return st.chapter?.key === k.ref && !!st.chapter.waiting && m.deliverAt >= st.chapter.at - 60000;
  if (k.kind === 'heart') return heartCardOpen(st, k.ref);
  if (k.kind === 'crowd') return crowdCardOpen(st, k.ref) && ts - m.deliverAt < 7 * DAY;
  if (k.kind === 'vent') return ventCardOpen(st, k.ref, ts);
  if (k.kind === 'season') return seasonCardOpen(st, k.ref) && ts - m.deliverAt < 14 * DAY;
  if (k.kind === 'line') return lineCardOpen(st, k.ref);
  if (k.kind === 'past') return !!st.past?.waiting && !st.past.off && k.ref === `past-${st.past.step - 1}`;
  if (k.kind === 'confess') return st.stage === 'crush' && !!st.confess?.askedAt && !st.confess.retryAt;
  if (k.kind === 'date') return ts - m.deliverAt < 6 * 3600000;
  return ts - m.deliverAt < 7 * DAY;
};
export const openCard = (st, msgs, ts = Date.now()) => [...msgs].reverse().find((m) => m.type === 'card' && m.deliverAt <= ts && cardOpen(st, m, ts)) || null;

// 揀咗（撳掣，或者打字答咗由 Claude 對返邊個）；返回俾角色睇嘅提示同記憶
export function applyChoice(c, st, m, id, { own = '', ts = Date.now() } = {}) {
  ensurePlay(st);
  if (!cardOpen(st, m, ts)) return null;
  const k = m.card;
  const opt = k.options.find((o) => o.id === id);
  if (!opt && !(id === 'own' && own && k.kind !== 'game')) return null;
  k.picked = id;
  const label = opt?.label || own.slice(0, 200);
  if (!opt) k.own = label;
  const mem = [];
  let note = '';
  if (k.kind === 'chapter') {
    st.chapter.choices.push({ id, label, q: m.text });
    st.chapter.waiting = false;
    st.chapter.at = ts;
    addTacit(st, 3);
    note = '佢認真俾咗意見。你會聽、會按性格有自己反應（可以唔完全同意、可以追問一句點解），但結果未有，過幾日先知。';
    mem.push({ text: `「${st.chapter.title}」我問佢意見，佢話「${label}」`, category: 'us', importance: 4 });
  } else if (k.kind === 'beat') {
    addTacit(st, 1);
    note = st.stage === 'crush' ? '佢答咗你一句好近嘅說話。按佢揀嘅反應：可以窒住、面紅、偷笑、或者行近少少，但今次唔好表白，留返條尾。佢答得冷淡就輕輕收返，唔好追。' : '佢答咗你。照住佢嘅答案令件事有下文，令你哋真係熟咗少少。淨係朋友，唔好暗示鍾意。';
  } else if (k.kind === 'vent') {
    const r = answerVent(c, st, id, label);
    addTacit(st, 2);
    note = r?.note || '';
    if (r) mem.push(r.mem);
  } else if (k.kind === 'crowd') {
    const r = answerCrowd(st, k.ref, label);
    addTacit(st, 1);
    note = r?.note || '';
    if (r) mem.push(r.mem);
  } else if (k.kind === 'heart') {
    note = answerHeart(c, st, id, label);
  } else if (k.kind === 'season') {
    const r = answerSeason(st, k.ref, label);
    addTacit(st, 1);
    note = '佢幫你決定咗。應承照做，有具體反應（可以驚、可以唔同意但照試）；結果未有，過幾日先知，唔好即刻講收尾。';
    if (r) mem.push(r);
  } else if (k.kind === 'episode') {
    addTacit(st, 1);
    note = '佢幫你決定咗。照咁做，即刻講發生咗咩：要因為咁揀先會有嘅結果，可以好笑、可以衰收尾。';
  } else if (k.kind === 'line') {
    answerLine(st, m.text, label, ts);
    addTacit(st, 2);
    note = '佢答咗你。真係聽入耳、有具體反應，可以唔同意；唔好即刻有結果，過幾日先見到影響。';
    mem.push({ text: `我問佢「${m.text}」，佢話「${label}」`, category: 'us', importance: 4 });
  } else if (k.kind === 'past') {
    answerPast(st, m.text, label, ts);
    addTacit(st, 2);
    note = '呢個係佢對你嗰件舊事嘅反應。照佢揀嘅去接：佢想知就講（內容由任務同真相推出嚟），佢唔想知就真係唔講、唔好偷偷暗示；佢要時間就俾佢。';
    mem.push({ text: `我問佢「${m.text}」，佢話「${label}」`, category: 'us', importance: 4 });
  } else if (k.kind === 'date') {
    const d = (st.dates || []).find((x) => x.id === k.ref);
    if (d && (!k.fun || k.fun === 'meet')) (d.choices ||= []).push(label); // 其他好玩嘢自己記（d.fun）
    addTacit(st, 1);
    const fun = funChoice(c, st, d, k, id, label);
    if (fun?.mem) mem.push({ text: `${hkNow(ts).date} ${fun.mem}`, category: 'us', importance: 3 });
    note = fun?.note || '你哋而家就照咁做，因為咁揀先會發生嘅嘢。講吓跟住即場發生咩（一個具體、有趣嘅細節）。';
  } else if (k.kind === 'game') {
    const win = id === k.answer;
    score(st, win);
    note = `遊戲結果：佢估${win ? '啱' : '錯'}咗。答案係「${k.options.find((o) => o.id === k.answer)?.label}」。用你性格反應、講返點解；唔好即刻再出題，除非佢叫。`;
  } else if (k.kind === 'confess') {
    if (id === 'a') {
      setTogether(c, st, ts);
      note = '佢應承咗。你哋正式一齊。用你性格反應，真心啲，唔使多。';
      mem.push({ text: `${hkNow(ts).date} 我表白，佢應承咗，我哋一齊咗`, category: 'us', importance: 5 });
    } else if (id === 'c') {
      st.friendOnly = true;
      st.confess.retryAt = ts;
      st.stage = 'confidant';
      note = '佢想做返好朋友。你會有少少唔開心但尊重，唔會再提、唔會冷淡佢，友情冇變。';
      mem.push({ text: '我表白過，佢話想做好朋友，我會尊重', category: 'us', importance: 5 });
    } else {
      st.confess.retryAt = ts + CONFESS_RETRY;
      note = '佢要多啲時間。你會等，唔會追問、唔會扮慘。';
    }
  }
  return { note, mem, label };
}

// Claude 回覆入面嘅 play：打字答咗張卡、改名打分、用戶自己表白／分手
export function applyPlayOutput(c, st, out, { card = null, lastUser = null, mode = '', user = null, said = [], ts = Date.now() } = {}) {
  ensurePlay(st);
  const x = out?.play || {};
  const glow = glowState(c, st, { msgs: lastUser ? [{ role: 'user', ...lastUser }] : [], mode, card, user }, ts);
  applyTension(c, st, str(x.moment), { msgs: lastUser ? [{ role: 'user', ...lastUser }] : [], mode, card, user }, ts);
  const mem = [];
  let answered = null;
  const note = str(x.chapter_note).slice(0, 120);
  if (note && st.chapter && mode !== 'proactive') st.chapter.notes = [...st.chapter.notes, note].slice(-8);
  if (mode !== 'proactive' && applyHer(c, st, x.pet_her, lastUser?.text, ts)) addMilestone(st, 'first_her', `我第一次叫佢「${st.pet.her.name}」`, ts);
  if (mode !== 'proactive' && applyPet(c, st, x.pet, ts)) addMilestone(st, 'first_pet', '佢第一次改口叫我', ts);
  mem.push(...applyGlow(c, st, x, glow, markTouch(c, st, str(x.touch), ts), ts));
  markSweet(c, st, x.sweet, ts, mode !== 'proactive' && isSweetTalk(lastUser?.text));
  applyNear(st, x.near, { mode, ts });
  if (mode === 'proactive' || !lastUser) return { mem, answered };
  if (card && lastUser.ts > card.deliverAt && ['a', 'b', 'c', 'own'].includes(str(x.choice_id))) {
    const r = applyChoice(c, st, card, str(x.choice_id), { own: str(lastUser.text), ts });
    if (r) { answered = card; mem.push(...r.mem); }
  }
  if (st.game?.free && lastUser.ts > st.game.at) {
    const s = Number(x.game_score);
    if (s >= 1 && s <= 10) { score(st, s >= 7); st.game = null; }
    else if (ts - st.game.at > DAY) st.game = null;
  }
  // Claude 講咗出口但漏填：照計佢已經講咗
  const slipped = c.past && !ensurePast(st).step && (Array.isArray(out?.bubbles) ? out.bubbles : []).some((b) => str(b?.text).includes(c.past.ex));
  const past = applyPast(c, st, str(x.past) || (slipped ? 'told' : ''), ts);
  if (past === 'known') {
    addMilestone(st, 'past-met', '佢話一早見過我，只係我唔記得', ts);
    mem.push({ text: `佢自己估到，我認咗：我一早見過佢，喺佢識 ${c.past.ex} 之前`, category: 'us', importance: 5 });
  }
  if (past === 'stop') mem.push({ text: '佢唔想再講前女友同以前嘅事，我唔會再提', category: 'us', importance: 5 });
  const tg = str(x.together);
  if (tg === 'yes' && st.stage === 'crush' && st.settings?.spicy && setTogether(c, st, ts)) mem.push({ text: `${hkNow(ts).date} 佢表白，我應承咗，我哋一齊咗`, category: 'us', importance: 5 });
  if (tg === 'end' && endTogether(st, ts)) mem.push({ text: `${hkNow(ts).date} 我哋決定做返朋友`, category: 'us', importance: 5 });
  mem.push(...applyHeart(st, x.talk, { mode, ts }));
  mem.push(...recordHurt(st, x.hurt, { said, user, ts }));
  return { mem, answered };
}

// ── 俾 prompt 嘅段落 ────────────────────────────────
export function canonNotes(st) {
  const out = [];
  if (st.canon?.length) out.push(`# 你人生已經改變咗嘅事（最尾嗰項最新。同你原本設定、作息、圈子、未講嘅秘密或者舊記憶唔夾，一律以呢度為準；過時嘅秘密唔好再當未發生咁講）\n${st.canon.map((x) => `- ${x.text}（${x.date}）`).join('\n')}`);
  if (st.chapter) out.push(`# 你人生而家嘅大事\n「${st.chapter.title}」進行中。${st.chapter.log?.length ? `發生咗：${st.chapter.log.join(' → ')}。` : ''}${st.chapter.choices?.length ? `佢俾過意見：${st.chapter.choices.map((x) => `「${x.label}」`).join('、')}。` : ''}可以提起，但**唔好自己推進到有結果**，結果會喺之後先發生。佢今次如果講咗啲嘢真係影響到你點諗（建議、佢自己經歷、潑冷水、撐你），play.chapter_note 用一句寫低，之後件事會因為咁行唔同方向；冇就留空。`);
  return out.join('\n\n');
}
export function playNotes(c, st, card, mode, user = null) {
  ensurePlay(st);
  const out = [canonNotes(st), pastNotes(c, st), lineNotes(c, st)];
  if (st.choiceNote && mode !== 'proactive') out.push(`# 佢啱啱揀咗（最重要）\n${st.choiceNote}`);
  if (card && mode !== 'proactive') out.push(`# 你問緊佢\n「${card.text}」：${card.card.options.map((o) => `${o.id} = ${o.label}`).join('；')}。${card.card.kind === 'game' ? `答案係 ${card.card.answer}；佢未估就唔好講。佢打字估咗就填 play.choice_id，照答案話佢啱定錯，講返點解。` : '如果佢今次打字答咗，play.choice_id 填最接近嗰個；佢有自己嘅答案就填 own；未答就留空，唔好追。'}`);
  if (st.game?.free && mode !== 'proactive') out.push('# 你哋玩緊「幫特飲改名」\n佢今次如果改咗名，你認真評價，play.game_score 填 1–10（真係好先俾 7 分以上，唔好次次俾高分）；佢講第二樣嘢就填 0。');
  const season = seasonNotes(st);
  if (season) out.push(season);
  const crowd = crowdNotes(c, st);
  if (crowd) out.push(crowd);
  if (st.stage === 'together') out.push(`# 你哋拍緊拖（第 ${Math.max(1, Math.round((Date.now() - st.togetherAt) / DAY) + 1)} 日）\n你做伴侶嘅樣：${COUPLE[c.id]?.act || ''}\n佢好清楚咁話想分手／做返朋友，尊重佢，play.together 填 end。`, coupleNotes(st), petNotes(c, st, user), herNotes(c, st), touchNotes(c, st));
  else if (st.pet?.at) out.push(petNotes(c, st, user));
  if (st.stage === 'crush' && st.settings?.spicy) out.push('# 曖昧\n你哋未正式一齊，唔好自稱女朋友。如果**佢自己**今次好清楚咁表白、你又真係想，可以應承，play.together 填 yes；佢講笑或者你未準備好就唔好填。');
  if (st.friendOnly && st.stage !== 'together') out.push('佢講過想做好朋友：你尊重，唔好再表白或者暗示。除非佢自己好清楚咁話改變主意、想同你一齊，而你又想，先可以 play.together 填 yes。');
  return out.filter(Boolean).join('\n\n');
}
export const PLAY_FORMAT = `"play": {"ask": {"question": "", "options": [], "answer": 0}（只有任務叫你填先填）, "choice_id": "", "game_score": 0, "together": "", "story": "", "chapter_note": "", "habit": "", "left": "", "touch": "", "pet": "", "pet_her": ""（見「稱呼」，佢用情侶叫法叫你先填）, "hurt": {"id": "", "topic": "", "quote": ""}（見「底線」，大部分時候留空）, "talk": ""（better|space，得「認真傾緊」「想靜一靜」段落先填）, "keep": ""（見「餘韻」段落）, "near": ""（on|off，見「見面」同「喺埋一齊」段落）, "sweet": ""（得「撒嬌同情話」段落先填）, "moment": ""（on|end，得「氣氛」段落先填）, "past": ""（told|known|stop|resume，冇就留空）, "outcome": ""},`;
