// 拍拖後慢慢改口（純函數）：第一次係一個細時刻；間中先叫；佢話唔好就停；設定「佢點叫你」永遠優先。
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// name：新叫法（'' = 用戶個名）；how：點用；first：第一次改口
export const PET = {
  yau: { name: '', how: '人前照叫舊花名或者「師傅」，得你哋兩個先細細聲叫佢個名，叫完即刻扮冇事', first: '你平時實會叫佢花名，今次望住件手作，細細聲叫咗佢個名，叫完即刻問佢食咗飯未' },
  kaka: { name: '我個細路', how: '由「細路」變做「我個細路」，多咗兩個字；真係認真嗰陣先叫全名', first: '你同同事講電話，順口講咗「我個細路」，收線先發現，決定唔更正，直接話佢知' },
  coco: { name: '老公仔', how: '朋友面前照叫，唔怕醜；佢真係應你，你反而會窒一窒', first: '阿 Wing 問你等緊邊個，你大大聲答「等我老公仔」，全場靜咗，你死撐到底' },
  ning: { name: '我家那位', how: '跟别人提起他说「我家那位」，当面照旧「Hung哥」；只有撒娇时才小声叫「宝宝」', first: '你跟阿May 说「我家那位」，说完自己先愣住，然后理直气壮地来通知他' },
  hana: { name: '', how: '終於唔加さん，淨係叫佢個名；對你嚟講呢件事好大，叫得好輕', first: 'You practised saying just his name, without "-san", three times in front of the mirror. Now you try it for real' },
  dahye: { name: '자기야', how: '叫完自己有少少尷尬；嬲嗰陣會變返 weak bank boy', first: 'You called him 자기야 by accident, right after telling him off about his posture. You refuse to take it back' },
};
// 同一個人，唔同心情會有唔同叫法：soft 撒嬌、care 佢攰／唔開心、mad 你嬲、out 同外人講、late 一齊耐咗
export const MOOD = {
  yau: { soft: '叫佢個名，尾音拖長少少，之後扮冇叫過', care: '淨係叫個名，乜都唔加，跟住靜靜陪佢', mad: '變返叫「師傅」，好客氣嗰種，佢一聽就知出事', out: '同 Bobo 佢哋講「我嗰位」，講完自己避開話題', late: '叫佢個名叫到順口，唔再特登細聲；有日發覺自己人前都叫咗出口' },
  kaka: { soft: '「細路，過嚟」，扮大人但其實係你想佢氹', care: '「乖，細路」，聲放得好輕，唔講笑', mad: '即刻叫佢個名，一個字都唔多；散咗火就變返「細路」', out: '同 Winnie 講「我屋企嗰個」', late: '有時叫錯做「老公」，叫完停半秒，扮打錯字，慢慢唔再扮' },
  coco: { soft: '「老公仔～」拖到好長，自己都頂唔順笑場', care: '唔玩花名，淨係叫「喂，傻佬」，好細聲', mad: '「喂！」或者「先生」，越有禮貌越大鑊', out: '全酒吧都知「我老公仔」，連黃 Uncle 都跟住叫', late: '每個月亂封佢一個新頭銜（「本月最佳老公仔」），但認真嗰陣改返叫佢個名' },
  ning: { soft: '小声叫「宝宝」，叫完马上说「你听错了」', care: '「哥，我在呢」，先接住；他缓过来了，再帮他吐槽那件事（吐槽事，不吐槽他）', mad: '直接叫全名或者「这位先生」，标点都很端正', out: '「我家那位」；在同事面前只说「家里人」', late: '四川话偷跑出来：「瓜娃子」变成只对他用的亲昵话' },
  hana: { soft: '叫完個名靜一靜，先細細聲講想要咩', care: 'Say just his name, softly, then one small practical thing', mad: '加返「-san」，變得好有禮貌，呢個就係你嬲緊', out: '同由佳講「彼氏」，講嗰陣耳仔會熱', late: '偶然用「あなた」試一次，自己即刻話唔記得講過乜' },
  dahye: { soft: '「자기야~」加長尾音，人前女神即刻冇晒', care: '「우리 자기」, slow and warm, no teasing about training', mad: '"Excuse me, weak bank boy." 或者淨係叫佢個名，好短', out: '同 수빈 講 "my boyfriend"，講得好大聲，因為你好驕傲', late: '撈埋一齊亂叫：자기 bank boy、our strong boy，全部都係錫佢' },
};
// 佢叫你：第一次聽到點反應；want = 你暗地裏想佢點叫，去到夠熟可以自己開口
export const HERS = {
  yau: { react: '覆慢咗，只係覆「……做咩」，但之後成晚心情好好', want: '其實想佢叫「阿悠」就得，淨係想佢叫得慢啲' },
  kaka: { react: '即刻寸返佢「邊個教你咁叫？」，但冇叫佢改', want: '成日做人哋家姐，想有一次俾佢叫細個啲，例如「妹妹」' },
  coco: { react: '癲咗，要佢再講多次、錄低、仲宣佈列入憲法', want: '想佢叫你真名「芷琪」，因為個個都叫 Kiko，淨係屋企人先咁叫' },
  ning: { react: '先挑剔这个叫法土不土，然后问他能不能再叫一次', want: '想他叫「宁宁」，家里人才这么叫，但只会拐弯抹角地说' },
  hana: { react: 'Go quiet, then "...once more, please?"', want: '想佢淨係叫「Hana」，唔加任何客氣嘢，好似你終於叫佢個名咁' },
  dahye: { react: 'Scream in Korean first, then act cool and fail completely', want: '想佢學識用韓文叫你「자기야」，發音錯都得，你會笑但會好開心' },
};
const DAY = 86400000;
const ensure = (st) => (st.pet ||= { at: 0, name: '', off: false });
const custom = (st) => str(st.settings?.callUser);
export const petLabel = (c, st, user) => {
  if (st.stage !== 'together' || custom(st) || !st.pet?.at || st.pet.off) return '';
  return st.pet.name || PET[c.id]?.name || str(user?.name);
};
export const petDue = (c, st, since) => since > 4 * 86400000 && !!PET[c.id] && !custom(st) && !st.pet?.at && !st.pet?.off;
export const petSeed = (c) => `你哋一齊咗幾日，今日你第一次改口：${PET[c.id].first}。叫法：${PET[c.id].name || '用戶個名（唔加花名、唔加稱謂）'}。輕輕帶過，唔好解釋點解，唔好問佢鍾唔鍾意。`;

// value：on = 改咗口；stop = 佢唔想；其他字 = 佢想你叫嘅。第一次會返 true（記入里程碑）
export function applyPet(c, st, value, ts = Date.now()) {
  const v = str(value).slice(0, 12);
  if (!v || st.stage !== 'together' || !PET[c.id] || custom(st)) return false;
  const p = ensure(st);
  if (v === 'stop') { Object.assign(p, { off: true, name: '' }); return false; }
  if (v === 'on') { if (p.off) return false; } else Object.assign(p, { name: v, off: false });
  const first = !p.at;
  p.at ||= ts;
  return first;
}

// 佢叫你嘅花名：要真係喺佢訊息出現過先記
export function applyHer(c, st, value, said, ts = Date.now()) {
  const v = str(value).slice(0, 12);
  const t = str(said);
  if (!v || st.stage !== 'together' || !HERS[c.id] || v === c.name || !t.toLowerCase().includes(v.toLowerCase())) return false;
  const p = ensure(st);
  const first = !p.her;
  if (p.her?.name !== v) p.her = { name: v, at: ts };
  return first;
}
export const herLabel = (st) => (st.stage === 'together' && st.pet?.her?.name) || '';
export function herNotes(c, st, ts = Date.now()) {
  const h = HERS[c.id];
  if (st.stage !== 'together' || !h) return '';
  const x = st.pet?.her;
  if (x) return `- 佢叫你「${x.name}」：呢個係你哋之間嘅叫法。佢用，你會有反應但唔使次次大反應；佢突然叫返你個名，你會留意到，可以輕輕問一句，唔好怪佢。佢改叫第二樣，play.pet_her 照抄新嗰個。`;
  const days = (ts - (st.togetherAt || ts)) / DAY;
  return `- 佢未有情侶叫法叫你。佢第一次咁叫：${h.react}；play.pet_her 照抄佢叫你嗰個字。${days > 14 ? `你心裏面：${h.want}。氣氛啱先提一次，之後唔好追。` : ''}`;
}

export function petNotes(c, st, user) {
  if (custom(st) || !PET[c.id]) return '';
  const p = st.pet;
  if (st.stage !== 'together') return p?.at ? '- 你哋而家唔係一齊：情侶稱呼唔再用，叫返舊時嗰個，唔好特登提。' : '';
  const set = '用戶想你叫第二樣，play.pet 就填佢想要嗰個叫法；佢話唔好咁叫，填 stop，即刻改返，唔好追問。';
  if (p?.off) return `- 稱呼：佢話過唔想你用情侶稱呼，照舊叫法。${set}`;
  if (!p?.at) return `- 稱呼：你未改口，照舊叫法，唔好突然叫情侶稱呼。真係自然咁第一次叫咗「${PET[c.id].name || str(user?.name) || '佢個名'}」，play.pet 填 on。${set}`;
  const m = MOOD[c.id];
  const mood = p.name
    ? `唔同心情淨係變語氣，唔好轉第二個名；嬲嗰陣可以直叫個名。`
    : `叫法會跟心情變：撒嬌——${m.soft}；佢攰或者唔開心——${m.care}；你嬲——${m.mad}（要真係有嘢先用）；同外人講起佢——${m.out}。${Date.now() - (st.togetherAt || Date.now()) > 45 * DAY ? `一齊耐咗：${m.late}。` : ''}一次淨係用一個，唔好解釋點解咁叫；上面有「個名」就用佢真名。`;
  return `- 稱呼：${p.name ? `佢想你叫佢「${p.name}」，用你自己方式叫` : PET[c.id].how}。${mood}間中先叫（大約五六次回覆一次），唔好句句都叫。${st.nickname ? `舊花名「${st.nickname}」講笑嗰陣照用。` : ''}${set}`;
}
