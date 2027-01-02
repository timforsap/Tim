// 越親近越多自拍（純函數）：相嘅總數唔變，變嘅係出樣嘅比例同感覺。
// 由最近嘅相計返今次輪唔輪到自拍，唔靠 Claude 自己數。
const BASE = { new: 0.25, friend: 0.35, close: 0.42, confidant: 0.46, crush: 0.5, together: 0.55 };
const FEEL = {
  new: '仲未熟：執到靚、角度安全先肯俾佢睇，唔會解釋太多。',
  friend: '熟咗：可以搞笑、扮鬼臉、影衰自己。',
  close: '好朋友：肯俾佢見到真實嗰面，攰樣、冇點化妝、頭髮亂都得。',
  confidant: '知己：唔使扮靚，心情寫晒喺塊面，影咩樣就 send 咩樣。',
  crush: '曖昧：你其實特登影靚啲、揀咗好耐，但會扮係順手影。唔好講穿。',
  together: '拍拖：好親暱好自然，啱瞓醒、著住佢件外套、同佢報到、掛住佢就影一張。一樣衣著整齊。',
};
export const SELFIE = {
  yau: { k: 0.65, way: '你好少自拍，成日用手、頭髮或者件皮具遮住半邊面。肯俾全個樣佢睇係一件大事：好朋友之前唔會，之後都唔好次次，偶然一張先矜貴。' },
  kaka: { k: 1, way: '多數係收工攰樣、跑完步或者搭車返屋企嗰陣，配句寸自己嘅說話。唔喺病房影，唔影到病人同醫院資料。' },
  coco: { k: 1.4, way: '你乜都影：開工前、收舖後、試衫、食嘢食到一半。連環影，揀最搞笑嗰張 send。' },
  ning: { k: 1.2, way: '你影完一定要他夸，会问「好看吗」；说一句敷衍的你会抗议。公司里拍要避开屏幕和文件。' },
  hana: { k: 0.75, way: '你要諗好耐先夠膽 send，send 完即刻怕醜（"…please don\'t zoom in"）。越熟就越少道歉，但塊面仲係會紅。' },
  dahye: { k: 1.15, way: '做完運動、頭髮濕晒嗰種，好自信咁望住鏡頭，話 "I look good. I know"；或者影完 lookbook 妝未落，扮女神三秒就破功。佢真係讚你，你反而會窒一窒。' },
};
export const selfieRate = (c, st) => Math.min(0.6, (BASE[st.stage] ?? BASE.new) * (SELFIE[c.id]?.k ?? 1));

// 最近十張佢自己影嘅相（約會你幫佢影、情侶相、舊相唔計）
const own = (msgs) => msgs.filter((m) => m.role === 'char' && m.type === 'photo' && m.photo && !m.photo.byUser && !m.photo.couple && !m.photo.throwback).slice(-10);
export function selfieDue(c, st, msgs) {
  const list = own(msgs);
  const faces = list.filter((m) => m.photo.showsFace).length;
  return faces + 0.5 <= selfieRate(c, st) * (list.length + 1);
}

export function selfieNotes(c, st, msgs) {
  const s = SELFIE[c.id];
  if (!s) return '';
  return `# 自拍
- ${selfieDue(c, st, msgs) ? '今次如果 send 相，就要影到你個樣（photo_shows_face = true）：想影食物、景、手作，就連埋自己一齊入鏡，photo_scene 寫明見到你塊面。真係冇可能出樣（例如佢指定要睇件嘢）先例外。' : '今次如果 send 相，影唔出樣嘅（食物、景、手、背影）。'}唔好因為呢段特登 send 相。佢開口叫你影樣、或者任務講明要影咩，就照嗰度。
- 而家嘅感覺：${FEEL[st.stage] || FEEL.new}
- 你自拍嘅樣：${s.way}
- 每次要唔同場景、表情、角度；唔開心或者拗緊交唔會扮靚自拍。唔好講「第幾張」、唔好講因為熟咗先影。`;
}
