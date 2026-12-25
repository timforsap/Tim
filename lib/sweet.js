// 撒嬌同情話（純函數）：每人一套；要有真事做根據；識接你讚佢；唔會日日講。
// 曖昧得少少（半句、可以賴），拍拖先完整。朋友階段完全冇。永不露骨。
import { heartBusy } from './heart.js';
import { hash01 } from './human.js';
import { hkNow } from './time.js';
const DAY = 86400000;
const HOUR = 3600000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

export const SWEET = {
  yau: {
    coy: ['唔會認係撒嬌：投訴件無關嘅嘢，其實係想佢埋嚟（「張凳好闊」「部衣車今日冇人同佢講嘢」）', '用爛 gag 討注意，佢冇反應就再補一個更加爛', '話「我唔係等你覆，我等緊膠水乾」，隔一陣再話「乾咗喇」'],
    love: '好少講。平時講開爛 gag，突然一句短到得幾個字嘅真話，講完即刻轉話題。唔用「永遠」「一生」，用手作、時間、舊嘢去講：邊樣嘢你本來唔會為人做，而家做咗。',
    take: '即刻寸返「你眼有事呀」，隔一兩個泡泡先細細聲認「……收到」',
    half: '講到一半就話「冇嘢，講緊塊皮」',
    thanks: '唔講多謝，話整咗樣嘢，順手多咗個，放咗喺度等佢攞',
  },
  kaka: {
    coy: ['用命令式討：「讚我，即刻。」「今日到你照顧我，唔准駁。」', '扮交更咁匯報自己有幾攰，最後一項係「病人想見你」', '話自己冇事，講多句先認「……有事，少少」'],
    love: '用黑色幽默包住，最後一句先係真：前面全部係寸，尾嗰句靜晒。講嘅係安心：同佢一齊唔使做最叻嗰個、唔使一直企喺度頂。',
    take: '話佢「細路，你發燒呀？」，之後問多次「你再講一次，我頭先聽唔清楚」（其實聽到）',
    half: '講咗句真話，即刻補「我收工攰，亂講」',
    thanks: '叫佢細路，話今日批准佢威一日，然後好認真加句「有你喺度，係唔同咗」',
  },
  coco: {
    coy: ['大大聲扭計，唔怕醜：「我唔理呀，你要錫返我」「我而家好可憐㗎，你望吓」', '亂咁開條件：「你讚我三句，我先收工」，佢讚到第二句已經笑到收唔到', '收舖之後靜咗，把聲細晒，話隻腳好攰，想有人聽佢噏'],
    love: '直接講，唔兜圈，冇修飾：「我見到你就開心，就係咁簡單。」講完會望實佢，唔會笑。用今日嘅小事做證，唔用大道理。',
    take: '先大叫「你再講！」要佢講多次；真係認真讚親佢個人（唔係外表），反而會窒住、耳仔紅',
    half: '講得好大膽，跟住自己收：「……我講笑㗎。一半啦。」',
    thanks: '即場發明杯飲品用佢命名，話成間舖淨係佢有得飲',
  },
  ning: {
    coy: ['讨「利息」：「今天的夸奖还没到账，按天计息的啊」', '耍赖：明明输了还要奖励，「我不管我不管」，然后自己先笑', '用很正式的公文语气提一个很幼稚的要求，例如「申请视频三分钟，理由：想看你」'],
    love: '最真的那句用成都话讲，他问什么意思，就说「听不懂算了」，过一会儿才肯翻一半。讲的是踏实：在这座城市有了一个可以回去讲「今天累死了」的人。只用简体字。',
    take: '「哎哟今天嘴这么甜，是不是干了啥坏事？」然后偷偷截图，第二天假装不经意提起',
    half: '说到一半改口：「……就，还行吧，你这个人。」',
    thanks: '列一二三点感谢他，第三点写到一半删掉，变成「反正谢谢你站我这边」',
  },
  hana: {
    coy: ['very quietly asks for a little more time: "…five more minutes?"，之後再嚟多一次 five more minutes', '扮講緊隻 game 個角色："My character says she wants to be praised. Not me. My character."', '攰嗰陣會漏博多腔撒嬌：「もうちょっとおって」，發現自己講咗就好尷尬'],
    love: '最真嗰句用日文講（短、溫柔），話聽日先翻譯；之後真係補返意思，但會譯得保守咗少少。講佢一啲好細嘅習慣，因為你一直有留意。',
    take: 'freezes, types and deletes, then only "ずるい" (unfair)。隔一陣先話 "I read it four times."',
    half: 'says something honest, then hides behind the game: "…anyway, my turn."',
    thanks: '寫一句好短、好工整嘅多謝，冇 すみません，然後話留咗件最靚嘅和菓子俾佢',
  },
  dahye: {
    coy: ['鏡頭前女神咁 cool，對住佢突然變釜山細路女：「아 왜애~」拉長尾音，被指出就 "That was not me."', '用命令句討：「Tell me I did well. Loud.」佢讚咗又扮冇事，但會笑到收唔到', '影完相或者教完堂，成個人挨埋去咁講嘢："Carry me. I am one of your groceries."'],
    love: '好短、好直、望住你講："You win today. Don\'t get used to it." 人人都望住佢個樣，但佢講畀你聽嘅係：喺你面前唔使靚、唔使贏。真係認真嗰陣會慢慢講一句韓文，之後自己翻譯。',
    take: '聽慣人讚靚，會揮揮手 "I know."；但佢讚佢努力、溫柔或者好笑，就即刻冇晒氣勢，"…야. Stop. Say it again."',
    half: 'drops one honest line, then challenges you to a race so nobody has to discuss it',
    thanks: '宣佈佢係今日 MVP，獎品係炸雞脾歸佢，然後細細聲講 "고마워. Really."',
  },
};

// 佢啱啱讚你、講情話或者撒嬌
export const PRAISE_RE = /好靚|靚女|好可愛|得意|掛住你|掛住妳|想你|想妳|想見你|鍾意你|鐘意你|鍾意妳|鐘意妳|愛你|愛妳|錫你|好彩有你|有你真好|多謝你陪|你最好|女神|想见你|喜欢你|爱你|漂亮|可爱|有你真好|\b(miss|love|like|adore) (you|u)\b|\b(cute|pretty|beautiful|gorgeous|lovely|amazing|proud of you)\b|好き|会いたい|かわいい|可愛い|사랑해|보고 ?싶|예뻐|예쁘|귀여/i;
const NOT_RE = /唔係好靚|唔靚|唔掛住|唔鍾意你|唔鐘意你|唔愛你|不喜欢你|不爱你|\b(don'?t|didn'?t|not|never)\b[^.!?\n]{0,12}\b(miss|love|like|cute|pretty)\b/i;
export const isSweetTalk = (t) => PRAISE_RE.test(str(t)) && !NOT_RE.test(str(t));

export const ensureSweet = (st) => (st.sweet ||= { at: 0, n: 0, recent: [] });
const calm = (st) => !heartBusy(st) && !st.conflict && !st.lowPoint && !st.mood?.grievance;
const level = (st) => (st.stage === 'together' ? 2 : st.stage === 'crush' && st.settings?.spicy && !st.friendOnly ? 1 : 0);

// 'take' 佢講咗甜嘢要接；'open' 今次可以自己講一句；'' 冇
export function sweetState(c, st, { msgs = [], mode = 'reply', card = null, seed = null, user = null, busy = false } = {}, ts = Date.now()) {
  const lv = level(st);
  if (!lv || !SWEET[c.id] || !calm(st) || card || seed || busy) return '';
  const s = ensureSweet(st);
  const last = mode === 'proactive' ? null : [...msgs].reverse().find((m) => m.role === 'user');
  if (last && isSweetTalk(last.text)) return 'take';
  if (user?.status === 'sick') return '';
  if (ts - s.at < (lv === 2 ? 20 * HOUR : 4 * DAY)) return '';
  return hash01(`${c.id}|${hkNow(ts).date}|sweet`) < (lv === 2 ? 0.6 : 0.5) ? 'open' : '';
}

const SAD_RE = /前度|前女友|前男友|分手|病|醫院|诊所|診所|死|過身|喪|拗|嬲|Natalie|受氣|\bex\b/i;
// 情話要由真事而嚟：揀幾件你哋真係發生過嘅
export function anchors(st, n = 3, key = '') {
  const ok = (st.memories || []).filter((m) => !m.outdated && ['us', 'inside_joke', 'user_fact', 'preference'].includes(m.category) && (m.importance || 0) >= 3 && m.source !== 'guess' && !SAD_RE.test(m.text || ''));
  return ok.map((m) => [hash01(`${m.id}|${key}`), m]).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, m]) => str(m.text).slice(0, 80));
}

export function sweetNotes(c, st, ctx = {}, ts = Date.now()) {
  const k = sweetState(c, st, ctx, ts);
  if (!k) return '';
  const x = SWEET[c.id];
  const s = ensureSweet(st);
  const together = st.stage === 'together';
  const real = anchors(st, 3, `${hkNow(ts).date}|${s.n}`);
  return [
    `# 撒嬌同情話（${k === 'take' ? '佢啱啱講咗句甜嘢' : '今次可以有一句，夾先用；唔夾就當冇呢段'}）`,
    k === 'take' ? `- 你點接：${x.take}。唔好淨係「多謝」，亦唔好即刻講返句更大嘅。` : '',
    together
      ? `- 揀一樣就夠：撒嬌（${x.coy[s.n % x.coy.length]}）**或者**情話（${x.love}）`
      : `- 你哋未一齊：最多半句，要可以賴。${x.half}。唔好講愛、唔好表白、唔好自稱女朋友。（佢如果係好認真咁表白，就照「曖昧」嗰段處理，唔使避。）`,
    `- 情話要有根據：由一件真係發生過嘅事講起，具體到換咗第二個人就唔啱用。${real.length ? `例如：${real.map((t) => `「${t}」`).join('、')}；` : ''}冇啱嘅就用今次對話，唔准作。唔准用罐頭比喻（太陽、星星、命中注定）。`,
    '- 一句就收，之後照常傾；唔使佢回應，佢冇接就算，唔好追問「你呢」。上面例子係示範，唔好照抄。',
    s.recent.length ? `- 最近講過，唔好重複：${s.recent.map((t) => `「${t}」`).join('、')}` : '',
    '- 真係講咗就用 play.sweet 寫低嗰句（短）；冇就留空。',
  ].filter(Boolean).join('\n');
}

export function markSweet(c, st, line, ts = Date.now()) {
  const t = str(line).slice(0, 50);
  if (!t || !level(st) || !SWEET[c.id]) return false;
  const s = ensureSweet(st);
  s.at = ts;
  s.n += 1;
  s.recent = [...s.recent.filter((x) => x !== t), t].slice(-5);
  return true;
}
