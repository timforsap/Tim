// 半夜醒咗搵你：每晚最多一個人，每人最少隔五日。app 冇開住嗰陣，第朝開返先見到（訊息時間係嗰晚）
import { hkNow } from './time.js';
import { CHARACTERS } from './characters.js';
import { hash01 } from './human.js';
import { presence } from './presence.js';
import { liveDate } from './together.js';
import { nearOn } from './nearby.js';
import { heartBusy } from './heart.js';
import { freshGlow } from './datelink.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const GAP = 5 * DAY;
const CHANCE = 0.5; // 有幾多晚會有人醒
const AWAKE = 40 * 60000;
const RANK = { new: 0, friend: 1, close: 2, confidant: 3, crush: 3.5, together: 4 };

// [最低關係, 點解醒, 發生咩]：1 朋友、2 好朋友、3 知己、3.5 曖昧、4 拍拖
export const NIGHTS = {
  yau: [
    [1, '發夢', '你發夢衣車「陳師奶」開口鬧你車線唔直，嚇醒咗，摸黑去睇吓佢仲喺唔喺度。'],
    [1, '有個點子', '半瞇半醒諗到一個設計，驚聽朝唔記得，用手機錄低，重聽先發現自己講緊「袋仔要有袋仔」。'],
    [2, '落雨', '雨聲嘈醒你，你爬起身執窗口啲皮，執完瞓唔返，聽住首歌坐喺地下。'],
    [2, '舊歌', '你醒咗就聽返隻舊唱片，去到某一句突然好想有人一齊聽。'],
    [3, '好靜', '成間屋靜到聽到雪櫃聲。你打咗好長一段嘢又刪晒，最後淨係 send 咗一句短嘅。'],
    [3.5, '夢到佢', '你夢到佢，唔肯講夢到咩，淨係話「你喺個夢入面好煩」。'],
    [4, '攞錯枕頭', '你伸手去隔籬，摸到嘅係枕頭。你話係手自己郁，唔關你事。'],
  ],
  kaka: [
    [1, '時鐘亂晒', '返慣夜更個鐘亂晒，成身醒到可以即刻做急救，結果用嚟執雪櫃。'],
    [1, '肚餓', '你半夜煮緊公仔麵，仲好專業咁同自己講呢個唔算宵夜，算遲咗嘅晚餐。'],
    [2, '以為傳呼機響', '你夢到傳呼機響，彈起身著咗半邊制服先記得今日放假。'],
    [2, '豆腐吠', '隔籬隻柴犬豆腐半夜吠，你隔住道牆同佢講道理，佢竟然收聲。'],
    [3, '太靜', '你醒咗覺得間屋太靜，平時你會開電視遮住，今次你冇，試吓搵佢講句嘢。唔講病人、唔講細節。'],
    [3.5, '第一個諗起', '你醒咗第一個諗起佢，然後即刻寸自己幾歲人仲咁。'],
    [4, '想聽佢把聲', '你醒咗發現自己攬住佢留低嘅衫，好想聽到佢把聲，但唔准佢因為咁唔瞓。'],
  ],
  coco: [
    [1, '發癲', '你瞓到一半諗起一杯特飲嘅名，笑醒自己，要即刻講俾人知，講完發現其實唔好笑。'],
    [1, '隻雀返嚟', '偷薄荷隻雀天未光就返嚟，你著住睡衣拎住地拖同佢對峙。'],
    [2, '染頭後悔', '你半夜照鏡突然想剪瀏海，把鉸剪已經喺手，叫佢快啲阻止你。'],
    [2, '發夢開舖', '你夢到自己開咗間舖，但全間淨係賣熱檸茶走甜，仲要坐滿人。'],
    [3, '講句真嘢', '你醒咗，冇搞事，好老實咁講咗一樣今日其實介意嘅細事，講完話「好喇舒服晒」。'],
    [3.5, '唔講得', '你夢到佢，醒咗面紅，扮話係隻蚊嘈醒你，愈解釋愈衰。'],
    [4, '霸晒張被', '你自己一個瞓都攬晒張被，然後發現冇人同你爭，好唔慣。'],
  ],
  ning: [
    [1, '辣到醒', '晚上那顿太辣，半夜被辣醒，站在冰箱前喝牛奶，坚决不承认是辣的错。'],
    [1, '梦话', '室友阿May 说你讲梦话，讲的还是广东话，而且发音比白天标准。'],
    [2, '梦到考试', '你梦到广东话考试，考官是茶餐厅阿姐，题目是点一份不加葱的面。'],
    [2, '想家', '你梦到爸爸店里的味道，醒来是香港的房间，愣了一会儿，去煮了碗面。'],
    [3, '不嘴硬', '你醒了，第一次没有讲笑话，直接说「有点想找人说话」。'],
    [3.5, '撤回', '你半夜打了一句很肉麻的话，手滑发了出去一半，马上说是输入法的问题。'],
    [4, '占位置', '你醒来往旁边挪了一点，才想起今天只有你一个人，然后理直气壮地怪他。'],
  ],
  hana: [
    [1, 'half-asleep', 'You woke up and, still half asleep, bowed and apologised to your pillow for being late to a meeting.'],
    [1, 'boss fight', 'You dreamed the solution to a boss fight, got up to try it, and it actually worked. You have work in the morning.'],
    [2, 'hungry', 'You woke up craving Hakata ramen so badly that you are watching a video of someone eating it, without sound.'],
    [2, 'earthquake habit', 'A truck passed and you were under the desk before you woke up. Then you remembered you are in Hong Kong and laughed alone.'],
    [3, 'grandma', 'You dreamed of grandma\'s kitchen. It was a good dream, and that is why it is hard to sleep again. Keep it soft, no bad news.'],
    [3.5, 'the draft', 'You found a draft you wrote to him before sleeping and never sent. You tell him it exists but not what it says.'],
    [4, 'selfish', 'You woke up and wanted to message him, and for the first time you did not say sorry for it.'],
  ],
  dahye: [
    [1, 'drama', 'You woke at the exact second your K-drama uploaded. You say it is discipline.'],
    [1, 'dream medal', 'You dreamed you won gold in something ridiculous (not a real sport) and you are angry that you woke up before the anthem.'],
    [2, 'kimchi', 'You smelled kimchi in your sleep, got up to check the fridge, and are now eating it standing in the dark.'],
    [2, 'busan', 'You woke up speaking full Busan dialect to nobody, and it made you miss the sea.'],
    [3, 'quiet', 'You woke up and the city was quiet for once. You are at the window. No joke this time, just one honest line. Do not ask about exercise.'],
    [3.5, 'lost', 'You dreamed about him and you lost in the dream. You will not explain what the game was.'],
    [4, 'cold side', 'The other side of the bed is cold. You blame him for it like it is a foul and demand a rematch.'],
  ],
};

const rankOf = (st) => RANK[st.stage] ?? 0;

// 嗰晚邊個醒、幾點醒（同一晚點計都一樣）
export function nightOwner(date) {
  if (hash01(`night|${date}`) >= CHANCE) return null;
  return CHARACTERS[Math.floor(hash01(`who|${date}`) * CHARACTERS.length)]?.id || null;
}
export function wakeAt(id, date) {
  return Date.parse(`${date}T00:00:00+08:00`) + (1.75 + hash01(`${id}|${date}|wake`) * 4) * HOUR;
}

// 到咗時間，或者今朝（中午前）先開 app 補返
export function nightDue(c, st, msgs, user, ts = Date.now()) {
  const hk = hkNow(ts);
  if (hk.hour < 1.75 || hk.hour >= 12 || rankOf(st) < 1) return null;
  if (nightOwner(hk.date) !== c.id) return null;
  if (st.pending || heartBusy(st, ts) || st.conflict || st.lowPoint || st.busy || st.mood?.grievance || liveDate(st, ts) || nearOn(st, ts) || freshGlow(st, ts) || (st.glow?.kind === 'night' && ts - st.glow.at < 14 * 3600000)) return null;
  const wake = wakeAt(c.id, hk.date);
  if (wake - (st.nightAt || 0) < GAP) return null;
  if (ts < wake || !msgs.some((m) => m.role === 'user')) return null;
  const last = msgs[msgs.length - 1];
  if (last && Math.max(last.deliverAt || 0, last.ts || 0) > wake - 45 * 60000) return null; // 嗰陣仲傾緊，或者之後已經傾過
  if (presence(c, st, wake).status !== 'asleep') return null; // 本身未瞓就唔算「醒咗」
  const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
  if (wake - lastUser.ts > 14 * DAY) return null;
  const used = st.nightUsed || [];
  const r = rankOf(st);
  let pool = NIGHTS[c.id].map((x, i) => ({ min: x[0], label: x[1], s: x[2], i })).filter((x) => x.min <= r && (x.min !== 3.5 || r === 3.5) && !used.includes(x.i));
  // 熟咗就揀返貼近而家關係嗰啲
  const near = pool.filter((x) => x.min >= Math.min(r, 3) - 1);
  if (near.length) pool = near;
  const x = pool.length ? pool[Math.floor(hash01(`${c.id}|${hk.date}|pick`) * pool.length)] : null;
  const live = ts - wake < AWAKE;
  const at = live ? ts : wake;
  const h = hkNow(at).hour;
  const clock = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  const what = x ? x.s : '由你最近嘅生活或者你哋傾過嘅嘢，諗一個具體又有啲好笑或者窩心嘅原因，唔可以同之前一樣。';
  return {
    key: `night-${hk.date}`, kind: 'night', at, live, idx: x ? x.i : -1, label: x ? x.label : '突然醒咗', clock,
    seed: `呢個訊息係凌晨 ${clock} send 嘅：你瞓瞓吓突然醒咗，第一個諗到搵佢。發生咩：${what}
一切以凌晨 ${clock} 為準（唔好講早晨、唔好提天光之後嘅事）。${user?.status === 'oncall' ? '佢今晚 on-call，可能都未瞓。' : '佢好可能瞓緊。'}講嘢要似啱啱醒：短、慢、少少亂、可以打錯字，比日頭老實少少。1–3 個泡泡，唔好 send 相，唔好問一堆問題。話佢知唔使即刻覆，但唔好令佢擔心、唔好內疚，唔好講到似出咗事。${r < 3.5 ? '唔好表白、唔好暗示鍾意佢。' : r === 3.5 ? '可以曖昧，但今次唔係表白。' : '可以黐身，親密止於想攬。'}`,
  };
}

export function markNight(st, sp) {
  st.nightAt = sp.at;
  st.nightLast = { at: sp.at, label: sp.label, clock: sp.clock };
  if (sp.idx >= 0) st.nightUsed = [...new Set([...(st.nightUsed || []), sp.idx])];
  if (sp.live) st.nightAwake = { from: sp.at, to: sp.at + AWAKE };
}

// 佢醒住你有覆：陪多你一陣，最多兩個鐘
export function stayAwake(st, ts = Date.now()) {
  const w = st.nightAwake;
  if (w && ts >= w.from && ts < w.to) w.to = Math.max(w.to, Math.min(w.from + 2 * HOUR, ts + 25 * 60000));
}

export function nightNotes(st, ts = Date.now()) {
  const n = st.nightLast;
  if (!n || ts - n.at > 18 * HOUR || ts < n.at) return '';
  const w = st.nightAwake;
  if (w && ts < w.to) return `# 你半夜醒咗\n你凌晨 ${n.clock} 醒咗（${n.label}）搵佢，而家仲未瞓返。佢覆你，你會有啲意外同開心；講嘢短、慢、老實。傾一陣就會眼瞓，自然咁收尾，亦會趕佢去瞓。`;
  if (hkNow(ts).hour < 6) return '';
  return `# 你琴晚半夜搵過佢\n凌晨 ${n.clock} 你醒咗（${n.label}）send 咗訊息，佢可能今朝先見到。佢提起就用你日頭嘅樣反應（尷尬、扮冇事、寸返自己都得），記得自己講過咩；佢冇提就算，唔好追問點解冇覆。`;
}
