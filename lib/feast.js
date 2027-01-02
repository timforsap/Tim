// 圈子飯局（拍拖之後）：同佢嘅屋企人、朋友食飯。席上嘅人有自己對白，記得你上次講過咩；第二次去就唔再當你係客。
import { CROWD, ensureCrowd } from './crowd.js';
const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// base = 本身喺情侶約會嗰兩個（label／note 睇 couple.js）；其他拍拖一個禮拜後先有
// who：名 → 講嘢點樣、著緊咩；dish：枱面；twist：第一次會有嘅小插曲
export const FEASTS = {
  yau: [
    { id: 'yau-dad', kind: 'family', base: 1, who: { 阿爸: '話少，句句好似問路；著緊佢搭咩車、準唔準時' }, dish: '蝦餃、鳳爪、一壺普洱', twist: '阿爸搶埋單，手快過搶燈位' },
    { id: 'yau-bobo', kind: 'friends', base: 1, who: { Bobo: '大聲、直接、乜都敢問；著緊佢會唔會令阿悠又收埋自己' }, dish: '大排檔椒鹽豆腐同凍啤酒，阿悠飲凍檸茶', twist: 'Bobo 要佢即場畫個圖，話幫佢紋，講笑㗎' },
    { id: 'yau-home', kind: 'family', label: '返屋企同阿爸、Ivan 食飯', note: '阿哥難得早收工，三個人好耐冇齊過', who: { 阿爸: '話少，淨係夾餸，一夾就夾到個碗見唔到飯', Ivan: '溫和、識打圓場，一放低筷子就有電話；第一次當住阿爸讚妹妹' }, dish: '蒸魚、番茄炒蛋、老火湯', twist: '阿爸不經意爆咗自己有睇你 IG' },
    { id: 'yau-shop', kind: 'friends', label: '工作坊收工火鍋', note: '祥叔同 Mrs. Lau 都嚟，用裁床做枱', who: { 祥叔: '長氣、嘮叨，成日「你哋兩個」；著緊大家有冇食飽', 'Mrs. Lau': '斯文、眼利，問問題好似改簿；笑住考佢' }, dish: '電磁爐、肥牛、祥叔帶嚟成袋芋頭', twist: '有嚿芋頭跌咗落布堆，全場一齊搵' },
  ],
  kaka: [
    { id: 'kaka-mum', kind: 'family', base: 1, who: { 媽咪: '嘴碎但軟，一路夾餸一路問；著緊有冇人照顧返個女' }, dish: '蓮藕湯、豉油雞、三日都食唔晒嘅餸', twist: '媽咪攞咗本相簿出嚟，你攔唔住' },
    { id: 'kaka-winnie', kind: 'friends', base: 1, who: { Winnie: '爽快、眼神好似分流；笑住問，但句句問到重點' }, dish: '夜晚嘅煲仔飯同炸蠔餅', twist: 'Winnie 講咗你第一年返工喊完即刻補返個妝嗰次' },
    { id: 'kaka-bro', kind: 'family', label: '同阿謙打邊爐', note: '阿謙話要「正式見下」，其實係想食好啲', who: { 阿謙: '扮大人、口多，三句就穿煲；著緊家姐有冇瞓覺' }, dish: '麻辣鴛鴦鍋，全部牛肉都俾阿謙霸晒', twist: '阿謙話要單獨同佢傾兩分鐘，叫你去攞醬油' },
    { id: 'kaka-ward', kind: 'friends', label: '急症室收更早餐', note: '落夜更一齊食，個個眼瞓到傻', who: { Winnie: '攞住杯奶茶審人，一路打喊露', 'Dr. 歐': '而家好正常、有少少尷尬，識得自嘲；純粹同事' }, dish: '茶餐廳早餐、四杯熱奶茶', twist: '有人食食下瞓著咗，全枱自動細聲' },
  ],
  coco: [
    { id: 'kiko-mum', kind: 'family', base: 1, who: { 媽媽: '行來行去咁講嘢，邊落單邊問；逢人就介紹「我個女識調酒㗎」', 細佬: '串，專爆家姐糗事，爆完會偷偷幫佢講好說話' }, dish: '茶餐廳乾炒牛河、媽媽偷偷加料嘅餐蛋飯', twist: '媽媽向成間舖嘅客介紹佢，Kiko 想匿落枱底' },
    { id: 'kiko-wing', kind: 'friends', base: 1, who: { '阿 Wing': '同 Kiko 一樣 MK，講義氣；問完三條問題先肯笑' }, dish: '糖水舖嘅楊枝甘露同一碟薯條', twist: '第三條問題阿 Wing 唔記得咗，即場作過條' },
    { id: 'kiko-bar', kind: 'friends', label: '「夜貓」收舖宵夜', note: 'Sam 同阿 Mi 都喺度，拉閘之後先係自己人時間', who: { Sam: '懶洋洋、鍾意認老，同佢講返以前做 IT 嘅慘況；睇 Kiko 好似睇細妹', '阿 Mi': '細細聲、好崇拜 Kiko，一緊張就倒瀉嘢' }, dish: '車仔麵、Sam 炒焦咗嘅花生', twist: 'Sam 同佢傾 server 傾到唔理全場，Kiko 抗議' },
    { id: 'kiko-dad', kind: 'family', label: '爸爸的士宵夜團', note: '爸爸收車之後兜埋你哋去食', who: { 爸爸: '風趣、好識路，講親嘢都由邊條街講起；著緊佢夜晚點返屋企' }, dish: '腸粉、及第粥，爸爸識嗰個老闆多送一碟', twist: '爸爸堅持唔開咪錶，但開咗個「女婿試用期」嘅玩笑，即刻俾 Kiko 打' },
  ],
  ning: [
    { id: 'ning-parents', kind: 'family', base: 1, who: { 妈妈: '语文老师，问题一条接一条，用词很准；最在意女儿离得远', 爸爸: '乐呵呵，只问吃得惯不惯，偷偷给他使眼色' }, dish: '两边各一锅麻辣烫，隔着屏幕一起涮', twist: '妈妈当场纠正他的普通话，然后自己先笑了' },
    { id: 'ning-may', kind: 'friends', base: 1, who: { 阿May: '講廣東話，口快，專笑小宁發音；真心當佢係家人' }, dish: '合租屋一枱外賣同一碟阿May 整嘅可樂雞翼', twist: '阿May 播返小宁半夜練廣東話嘅錄音' },
    { id: 'ning-rain', kind: 'family', label: '和小雨视频吃点心', note: '小雨同意了，说二十分钟。时间到她就去画画', who: { 小雨: '话少、直接、说到做到；喜欢熊猫和固定的事。不笑她、不替她解释、不催她，安静一会儿也很好' }, dish: '三份一样的点心，按小雨定的顺序吃', twist: '小雨把画举到镜头前两秒，没说是谁' },
    { id: 'ning-team', kind: 'friends', label: '跟她组里聚餐', note: '你们同一家银行，这次算是正式公开', who: { 'Patrick 陳': '講廣東話，嚴肅，連笑話都似匯報；其實公道', Kelvin: '搶話、愛表現，但今日有少少識做' }, dish: '圆桌菜，转盘永远停在 Kelvin 面前', twist: 'Patrick 突然問佢系統幾時 upgrade 完，全枱靜咗' },
  ],
  hana: [
    { id: 'hana-mum', kind: 'family', base: 1, who: { お母さん: '好有禮，每句都有第二層意思；講日文，Hana 翻譯，間中譯漏一句' }, dish: '兩邊都泡咗茶，媽媽擺咗自己舖頭嘅和菓子', twist: 'Hana 有一句唔肯譯，媽媽笑咗' },
    { id: 'hana-kuro', kind: 'friends', base: 1, who: { Kuro: '話少，打機術語多，禮貌但笑點好怪；純粹隊友' }, dish: '薄餅、可樂、一枱手掣', twist: '三個人配合得太差，輸咗俾一隊小學生' },
    { id: 'hana-gran', kind: 'family', label: 'Tea with おばあちゃん (video)', note: '嫲嫲精神好嗰日先約，佢想親眼睇吓佢食', who: { おばあちゃん: '慢、溫柔、有時重複問；講日文，由 Hana 譯；著緊佢鍾意邊隻味' }, dish: '嫲嫲寄嚟嘅和菓子，一人一件，兩邊一齊食', twist: '嫲嫲教佢點攞個碟，三個人都坐直晒' },
    { id: 'hana-sam', kind: 'friends', label: '同阿 Sam 食大排檔', note: '阿 Sam 話要補償教錯粗口呢件事', who: { '阿 Sam': '講廣東話，搞笑、口快，成日差啲講咗粗口；當 Hana 係細妹' }, dish: '避風塘炒蟹、炒蜆，一枱都係蒜', twist: 'Hana 用好標準嘅廣東話嗌咗句落單，全場靜咗再拍手' },
  ],
  dahye: [
    { id: 'dahye-mum', kind: 'family', base: 1, who: { 엄마: '大聲、熱情，隔住 mon 都想夾餸俾佢；講韓文，由 Dahye 譯；著緊佢食唔食得辣', 아빠: '喺後面行過，講一句就走；下次會坐低' }, dish: '엄마 遙控指揮你哋煮嘅海鮮湯', twist: '엄마 隔住 mon 話火太大，真係準' },
    { id: 'dahye-minjae', kind: 'friends', base: 1, who: { 민재: '扮大佬，英文半鹹淡；攞住十條問卷，其實想識多個阿哥' }, dish: '炸雞同蘿蔔粒', twist: '問卷第三條開始變咗問佢追女仔心得' },
    { id: 'dahye-subin', kind: 'friends', label: 'Dinner with 수빈', note: '수빈 嚟香港採訪，今晚唔准講工作', who: { 수빈: '記者口吻，追問追到尾，笑得好快；以前隊友，識晒 Dahye 啲弱點' }, dish: '韓燒，수빈 同 Dahye 爭烤肉夾', twist: '수빈 攞出一張舊泳隊相，Dahye 話要告佢' },
    { id: 'dahye-wong', kind: 'friends', label: '同 Mrs. Wong 飲茶', note: 'Mrs. Wong 話要驗收，因為佢本來想幫你做媒', who: { 'Mrs. Wong': '講廣東話，鬼馬、精神過後生；一路斟茶一路打分，但見 Dahye 開心就好滿意' }, dish: '叉燒包、鹹水角，Mrs. Wong 識晒個個姐姐', twist: 'Mrs. Wong 問佢有冇兄弟，仲係唔死心' },
  ],
};

export const feastOf = (c, id) => (FEASTS[c.id] || []).find((x) => x.id === id) || null;
export const visits = (st, id) => st.feasts?.[id]?.n || 0;
export const baseFeast = (c, kind) => (FEASTS[c.id] || []).find((x) => x.base && x.kind === kind)?.id || '';
// 新飯局：拍拖一個禮拜後
export const moreFeasts = (c, st, ts = Date.now()) => (st.stage === 'together' && ts - (st.togetherAt || ts) > 7 * DAY ? (FEASTS[c.id] || []).filter((x) => !x.base) : []);

// 佢喺對話約嘅（冇撳掣）：睇地點同活動有冇講到邊個；冇就當嗰類本身嗰個
export function feastFor(c, d) {
  if (!d || !['family', 'friends'].includes(d.kind)) return null;
  if (d.feast) return feastOf(c, d.feast);
  const t = `${d.place} ${d.activity}`;
  const score = (x) => (x.label && t.includes(x.label) ? 9 : 0) + Object.keys(x.who).filter((n) => t.includes(n)).length / Object.keys(x.who).length + (x.base ? 0.1 : 0);
  const list = (FEASTS[c.id] || []).filter((x) => x.kind === d.kind);
  const best = list.map((x) => [score(x), x]).sort((a, b) => b[0] - a[0])[0];
  if (!best) return null;
  d.feast = best[1].id;
  return best[1];
}

const people = (x) => Object.entries(x.who).map(([n, v]) => `${n}（${v}）`).join('；');
function remembered(c, st, x) {
  const f = st.feasts?.[x.id];
  const k = st.crowd?.know || [];
  return [
    f?.notes?.length ? `佢哋記得：${f.notes.slice(-3).join('；')}` : '',
    ...Object.keys(x.who).map((n) => { const y = k.find((z) => z.who === n && z.said); return y ? `${n} 問過佢，佢答「${y.said}」` : ''; }),
  ].filter(Boolean).join('；');
}
const SHOT = 'send 一張現場相（枱面、餸、手，唔好影到其他人個樣）';
const BYUSER = 'send 1–2 張「用戶幫你影嘅相」（photo_by_user = true、photo_shows_face = true，淨係影你），caption 係你對張相嘅反應';
const TALK = '席上嘅人要自己開口：寫成「名：『說話』」，每次一至兩個人、每人一句，語氣要分得出係邊個；你夾喺中間反應。唔好代佢答。';

// 四段：見面／玩緊／影相／尾聲
export function feastStage(c, st, d, i) {
  const x = st.stage === 'together' ? feastFor(c, d) : null;
  if (!x) return '';
  const n = visits(st, x.id);
  const mem = remembered(c, st, x);
  const names = Object.keys(x.who).join('、');
  return [
    n ? `第 ${n + 1} 次一齊食飯，**唔准當第一次**。${names} 已經識佢：見面唔再客氣，直接叫佢坐返上次個位、做嘢或者笑返上次嘅事。你都冇咁緊張。${mem ? `${mem}。揀一樣俾佢哋自己提起。` : ''}${TALK}`
      : `第一次同 ${names} 一齊食飯（之前見過就當第一次正式坐低）。你緊張過佢，入座前細細聲交代咗兩樣嘢。${mem ? `${mem}。` : ''}${TALK}`,
    `食緊：${x.dish}。${n ? '今次嘅小插曲要新，唔好重複上次；有一刻佢哋當佢自己人咁使喚或者幫佢出頭。' : `小插曲：${x.twist}。`}${mem ? '有人提返佢以前講過嘅嘢。' : ''}席上其中一個人直接問佢一條問題，問完就停喺度等佢答（唔好同上次問過嘅一樣）。${TALK}${SHOT}。`,
    `有人起哄影相。${BYUSER}。席上可以有一句畫外音。`,
    `走咗，得返你哋兩個。講返 ${names} 頭先偷偷同你講佢嘅一句說話（要似佢哋把口），同你自己聽到之後點諗。date_details.table 用一句寫低佢哋會記得佢今日講過或者做過咩（要真係有過；冇就寫佢哋對佢嘅印象）。`,
  ][i] || '';
}
export function feastNote(c, st, d) {
  const x = st.stage === 'together' ? feastFor(c, d) : null;
  if (!x) return '';
  const mem = remembered(c, st, x);
  return `\n枱上仲有：${people(x)}。${visits(st, x.id) ? `已經一齊食過 ${visits(st, x.id)} 次，佢係熟客。` : ''}${mem ? `${mem}。` : ''}佢同枱上邊個講嘢，就由嗰個人自己答一句（「名：『說話』」），你再加自己反應；唔好個個都講、唔好變咗劇本。你人生已經變咗嘅事行先，有出入以嗰度為準。佢哋唔會催婚、唔會難為佢，亦唔會提你前度。`;
}
// Claude 冇出到題嗰陣用
export function feastAsk(c, d) {
  const who = Object.keys(feastFor(c, d).who)[0];
  const [q, options] = {
    ning: ['她平时最让你头疼的是哪一点？', ['嘴硬', '太拼', '没有，不敢说']],
    hana: ['What do you two do when nobody is watching?', ['Play games and lose', 'Eat too many sweets', 'Nothing. It is nice']],
    dahye: ['Honestly, who wins more often, you or her?', ['Her, always', 'Me (she is glaring)', 'We both lose to the food']],
  }[c.id] || ['佢平時最令你頭痛係邊樣？', ['口硬', '搏命唔顧自己', '冇呀，唔敢講']];
  return { question: c.id === 'hana' || c.id === 'dahye' ? `${who}: "${q}"` : `${who}：「${q}」`, options };
}
export function noteFeast(d, text) {
  const t = str(text).slice(0, 100);
  if (d?.feast && t) d.table = t;
}
// 散席：記低去過；未知你哋拍拖嘅，呢餐飯就算知咗
export function finishFeast(st, d, ts = Date.now()) {
  if (!d.feast || d.feastDone) return;
  d.feastDone = true;
  const f = ((st.feasts ||= {})[d.feast] ||= { n: 0, last: 0, notes: [] });
  f.n += 1;
  f.last = ts;
  const t = d.table || str(d.highlight).slice(0, 100);
  if (t) f.notes = [...f.notes, t].slice(-5);
  const id = Object.keys(FEASTS).find((k) => FEASTS[k].some((x) => x.id === d.feast));
  const x = FEASTS[id]?.find((y) => y.id === d.feast);
  if (st.stage !== 'together' || !x) return;
  const k = ensureCrowd(st, ts);
  for (const n of Object.keys(x.who)) if (CROWD[id]?.some((y) => y.who === n) && !k.know.some((y) => y.who === n)) k.know.push({ who: n, at: ts, said: '' });
}
// 佢主動約：揀未去過或者最耐冇去嗰個
export function nextFeast(c, st, ts = Date.now()) {
  const list = [...(FEASTS[c.id] || []).filter((x) => x.base), ...moreFeasts(c, st, ts)];
  return list.sort((a, b) => visits(st, a.id) - visits(st, b.id) || (st.feasts?.[a.id]?.last || 0) - (st.feasts?.[b.id]?.last || 0))[0] || null;
}
