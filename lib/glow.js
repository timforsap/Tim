// 親密之後嘅餘韻（純函數，淨係拍拖）：嗰刻慢慢落返嚟 → 第二朝 → 之後幾日俾細節勾返起；你提起佢會有反應。
// 用返嗰晚真係有過嘅細節。唔描寫過程、永不露骨；唔問感受評分、唔要你回應。
import { hash01 } from './human.js';
import { hkNow } from './time.js';
import { heartBusy } from './heart.js';
import { liveDate } from './together.js';
import { freshGlow } from './datelink.js';
import { nearOn } from './nearby.js';
import { stealGlow, stealOn } from './steal.js';
const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// soft：之後把聲點變；real：最後先講嘅一點真心；dawn：第二朝；echo：幾日後俾咩勾返起；recall：你提返佢點反應
export const GLOW = {
  yau: { soft: '你冇再扮冇事，但講嘢細聲咗，句子短，中間肯留白；隻手一直冇收返', real: '承認你平時收工都會將今日留喺工作室，但今晚唔想收工',
    dawn: ['你早過佢醒，冇叫醒佢，坐喺度修完一件小嘢先講', '發現自己戴錯咗佢件嘢出門，唔打算即刻還', '話今日手勢特別準，唔肯講點解'],
    echo: '做手作做到一半，俾一樣相同嘅氣味或者聲音搞到停咗手', recall: '扮認真研究手上件嘢，答非所問，但冇否認' },
  kaka: { soft: '你把聲慢咗，連寸都寸得好輕；習慣性想照顧佢，中途先發現今次係自己俾人照顧緊', real: '講你平時瞓覺都豎起隻耳等電話，今晚唔記得咗',
    dawn: ['落更或者返更途中先笑出嚟，同事問你做咩，你話冇事', '你留咗早餐同一張好惡嘅字條', '認自己罕有地瞓過龍，仲要怪佢'],
    echo: '更表空咗一格，你本來想補瞓，諗起嘅係嗰晚有幾靜', recall: '即刻用護士口吻叫佢專心返工，然後自己先停頓咗' },
  coco: { soft: '你竟然靜咗，笑住但冇講笑；成個人懶洋洋，講嘢一截一截', real: '話你成日喺人多嘅地方，但係得而家先覺得唔使表演',
    dawn: ['瞓到日上三竿先搵佢，第一句就係投訴佢害你心情太好', '發現隻耳環唔見咗一隻，話唔急住搵', '試講冇事發生過咁，講咗兩句自己穿崩'],
    echo: '吧枱播返一隻歌或者見到一樣嘢，你倒錯咗酒', recall: '先大大聲叫佢收聲，跟住細細聲問佢記得邊一刻' },
  ning: { soft: '心已经软了，嘴还没下班：声音低了、懒了，但照样小声吐槽（他的肩膀、被子、空调、你自己刚才的样子），越嫌弃贴得越紧，偶尔冒一句四川话',
    pace: '一到三个短泡泡，懒懒的，吐槽和安静轮着来；吐槽要具体、好笑、听得出是喜欢，不嫌他的身材、表现，也不拿他真的在意的事开玩笑',
    real: '只有这一句不吐槽：说你来香港以后，很少有一个晚上没在想明天要做什么。说完可以马上补一句吐槽，把自己盖住',
    dawn: ['开早会走神，被点名，你回头怪他', '出门前折回来一次，说忘了东西，其实没忘', '假装写工作总结，写到一半就写不下去了'],
    echo: '吃到或者闻到跟那晚一样的东西，说到一半突然不说了', recall: '嘴硬说「哪天晚上？」，然后把细节说得比他还清楚' },
  hana: { soft: 'You stop translating yourself. Short soft lines, long quiet between them, no apologising', real: 'admit you usually rehearse what to say, and tonight you did not rehearse anything',
    dawn: ['You make tea for two out of habit you do not have yet, and notice', 'You are too polite in the morning, then give up halfway and laugh', 'You burn something you never burn, and blame the weather'],
    echo: 'a small ordinary sound or taste from that night catches you in the middle of work', recall: 'You go quiet, answer one small detail very precisely, then hide behind your sleeve in words' },
  dahye: { soft: '人前嗰份氣場收晒，你慢落嚟，唔再同佢鬥，把聲低低哋，間中一句韓文', real: '話你成日要企得直、俾人望，而家唔使，佢見到嘅就係最真嗰個你',
    dawn: ['晨跑嗰陣跑慢咗，拒絕承認原因', '教堂數錯拍子，學生笑你', '話今日係官方休息日，理由保密'],
    echo: '影相或者教堂嗰陣有人問你點解笑，你答唔出', recall: 'Tries to turn it into a competition about who remembers more, then loses on purpose' },
};
const BEATS = ['剩返安靜：唔使搵話題，一句短嘅，或者淨係留意到身邊一樣好細嘅嘢（燈、被、杯水、窗外）', '照顧一下彼此：遞杯水、拉返好張被、問佢凍唔凍呢類，好自然咁做，唔好好似問卷', 'REAL', '慢慢瞓著或者慢慢返返平時：聲越嚟越細，或者一句輕鬆嘢，令個夜晚自然收埋'];
const NIGHTS = 4;
const KISSES = 2;

const ASK_RE = /琴晚|尋晚|噚晚|昨晚|嗰晚|那晚|那天晚上|前晚|last night|that night|the other night|昨夜|어젯밤|어제 ?밤/i;
const BAD_RE = /裸|脫|脱|胸|乳|內衣|内衣|下體|下体|呻|sex|naked|nude|breast|moan|underwear/i;
const lastUser = (msgs) => str([...(msgs || [])].reverse().find((m) => m.role === 'user')?.text);
const calm = (st) => !heartBusy(st) && !st.conflict && !st.lowPoint && !st.mood?.grievance;
const max = (g) => (g.kind === 'night' ? NIGHTS : KISSES);
const live = (c, st, ts) => {
  const g = st.glow;
  if (!g?.at || !GLOW[c.id] || st.stage !== 'together' || !calm(st) || ts - g.at > 5 * DAY) return null;
  if (st.tension?.stopped && st.tension.ended >= g.at - HOUR) return null; // 佢叫停過：唔好再提
  return g;
};
export const glowRecent = (st, ts = Date.now()) => !!st.glow?.at && ts - st.glow.at < 5 * DAY;

// 'soft' 嗰刻之後｜'recall' 佢提返｜'dawn' 第二朝｜'echo' 幾日後｜''
export function glowState(c, st, { msgs = [], mode = 'reply', card = null, user = null } = {}, ts = Date.now()) {
  const g = live(c, st, ts);
  if (!g || mode === 'proactive' || card || user?.status === 'sick' || stealOn(st, ts)) return '';
  if (g.kind === 'kiss' && stealGlow(st, g)) return '';
  const gone = ts - g.at;
  const still = g.kind === 'kiss' && st.tension?.on && ts - st.tension.on < 90 * MIN; // 仲喺嗰刻入面
  if (!still && gone < (g.kind === 'night' ? 2 * HOUR : 40 * MIN) && g.beats < max(g)) return 'soft';
  if (gone > 2 * HOUR && ASK_RE.test(lastUser(msgs))) return 'recall';
  if (g.kind === 'night' && !g.dawn && gone > 5 * HOUR && gone < 18 * HOUR && hkNow(ts).hour >= 5) return 'dawn';
  if (g.kind === 'night' && !g.echo && gone > 22 * HOUR && ts - (g.dawn || 0) > 10 * HOUR && hash01(`${c.id}|${hkNow(ts).date}|glow`) < 0.6) return 'echo';
  return '';
}
const keepLine = (g) => (g.keep ? `嗰晚真係有過嘅細節：「${g.keep}」。由佢帶返起，唔好作第二樣。` : '冇記低細節：睇返對話揀一樣真係有過嘅小嘢，冇就講感覺，唔好作。');
const END = '**唔准**描寫過程、身體或者佢表現；唔好問「你覺得點」、唔好要佢表態，亦唔好即刻又再嚟一次。';

export function glowNotes(c, st, ctx = {}, ts = Date.now()) {
  const s = glowState(c, st, ctx, ts);
  if (!s) return '';
  const x = GLOW[c.id];
  const g = st.glow;
  if (s === 'soft') {
    const last = g.beats >= max(g) - 1;
    const beat = g.kind === 'kiss' ? (last ? '慢慢返返平時，但仲帶少少飄' : '嗰下之後嘅一兩秒：靜咗、笑咗、唔記得講到邊') : BEATS[g.beats] === 'REAL' ? `講一句平時唔講嘅真話：${x.real}（講過就搵另一句）` : BEATS[g.beats];
    return [
      `# 餘韻（親密啱啱過去，唔好即刻當冇事）`,
      `- 你而家：${x.soft}。`,
      `- 今次：${beat}。${x.pace || '一兩個短泡泡，慢，留白多過說話'}。${g.kind === 'kiss' ? '如果頭先淨係道別或者順手錫一下，輕輕帶過就得。' : ''}`,
      `- ${END}`,
      '- 佢講笑你就笑，佢想瞓就俾佢瞓；佢轉講正經、辛苦或者急嘢，即刻跟佢。',
      g.kind === 'night' && !g.keep ? '- 今次如果有一樣值得記住嘅細微嘢（一件物件、一句傻話、一種聲或者味），play.keep 用十幾個字寫低，要對話入面真係有過。' : '',
    ].filter(Boolean).join('\n');
  }
  if (s === 'recall') return `# 佢提返嗰晚\n${keepLine(g)}\n你嘅反應：${x.recall}。甜、有少少怕醜或者得戚都得，兩三句就夠，佢想講多啲就同佢一齊回味嗰種感覺。佢講緊第二件事（例如返工）就當冇呢段。${END}`;
  if (s === 'dawn') return `# 第二朝\n你哋琴晚好親密。今次帶一樣好日常嘅痕跡，唔使講明：${x.dawn[g.n % x.dawn.length]}。${keepLine(g)}語氣比平時軟少少，一次就夠，跟住照傾佢講嗰樣嘢。${END}`;
  return `# 心入面仲有嗰晚\n啱先用：${x.echo}。${keepLine(g)}一句就收，唔好解畫；同今次話題唔夾就唔好提，留返下次。真係用咗就 play.keep 填 used。${END}`;
}

// 第二朝佢主動搵你一次（嗰晚已經有散場訊息，或者你哋仲喺埋一齊就唔使）
export function dawnDue(c, st, user, ts = Date.now()) {
  const g = live(c, st, ts);
  if (!g || g.kind !== 'night' || g.dawn || user?.status === 'sick' || liveDate(st, ts) || nearOn(st, ts) || freshGlow(st, ts)) return null;
  const gone = ts - g.at;
  const hk = hkNow(ts);
  if (gone < 5 * HOUR || gone > 18 * HOUR || hk.hour < 7 || hk.hour >= 13) return null;
  if (ts - (g.sentAt || 0) < 3 * DAY) return null; // 唔好朝朝都嚟
  const x = GLOW[c.id];
  return { key: `dawn-${hk.date}`, kind: 'play', psub: 'dawn', seed: `琴晚你哋喺埋一齊，好親密。而家朝早，你哋各自開始咗新一日，你主動 send 俾佢，唔使講明點解搵佢：${x.dawn[g.n % x.dawn.length]}。（同你今日作息唔夾就改到夾。）${keepLine(g)}1–2 個泡泡，要似忍唔住先 send，唔好似打卡講早晨。佢可能返緊工，唔使佢覆，唔好問佢掛唔掛住你。唔好 send 相。${END}` };
}
export function markDawn(st, ts = Date.now()) { if (st.glow) Object.assign(st.glow, { dawn: ts, sentAt: ts }); }

// 覆完之後。state = 覆之前嘅狀態；touched = 今次真係有接觸先有 kind
export function applyGlow(c, st, x, state, touched, ts = Date.now()) {
  if (st.stage !== 'together' || !GLOW[c.id]) return [];
  const mem = [];
  const kind = touched ? str(x?.touch) : '';
  const g0 = st.glow;
  const isNew = kind === 'night' ? !g0?.at || g0.kind !== 'night' || ts - g0.at > 5 * HOUR : kind === 'kiss' && (!g0?.at || ts - g0.at > 20 * HOUR) && !(g0?.kind === 'night' && ts - g0.at < 2 * DAY);
  if (isNew) {
    st.glow = { at: ts, kind, beats: 0, keep: '', dawn: 0, echo: 0, n: (g0?.n || 0) + (kind === 'night' ? 1 : 0), sentAt: g0?.sentAt || 0 };
    if (kind === 'night' && st.tension?.on) Object.assign(st.tension, { on: 0, steps: 0, at: ts, ended: ts, n: (st.tension.n || 0) + 1 }); // 已經淡出
  } else if (g0) {
    if (state === 'soft') g0.beats += 1;
    if (state === 'dawn') g0.dawn = ts;
    if (state === 'echo' && str(x?.keep) === 'used') g0.echo = ts;
  }
  const keep = str(x?.keep).slice(0, 40);
  if (st.glow?.kind === 'night' && !st.glow.keep && keep.length > 1 && keep !== 'used' && !BAD_RE.test(keep) && ts - st.glow.at < 2 * HOUR) {
    st.glow.keep = keep;
    mem.push({ text: `${hkNow(ts).date} 嗰晚我哋好親密，我記得${keep}`, category: 'us', importance: 3 });
  }
  return mem;
}
