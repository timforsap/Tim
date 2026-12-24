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

export function petNotes(c, st, user) {
  if (custom(st) || !PET[c.id]) return '';
  const p = st.pet;
  if (st.stage !== 'together') return p?.at ? '- 你哋而家唔係一齊：情侶稱呼唔再用，叫返舊時嗰個，唔好特登提。' : '';
  const set = '用戶想你叫第二樣，play.pet 就填佢想要嗰個叫法；佢話唔好咁叫，填 stop，即刻改返，唔好追問。';
  if (p?.off) return `- 稱呼：佢話過唔想你用情侶稱呼，照舊叫法。${set}`;
  if (!p?.at) return `- 稱呼：你未改口，照舊叫法，唔好突然叫情侶稱呼。真係自然咁第一次叫咗「${PET[c.id].name || str(user?.name) || '佢個名'}」，play.pet 填 on。${set}`;
  return `- 稱呼：${p.name ? `佢想你叫佢「${p.name}」，用你自己方式叫` : PET[c.id].how}。間中先叫（大約五六次回覆一次），唔好句句都叫。${st.nickname ? `舊花名「${st.nickname}」講笑嗰陣照用。` : ''}${set}`;
}
