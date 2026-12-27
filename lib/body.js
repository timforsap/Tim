// 身高、尺碼同年紀：六個角色嘅真實尺寸（身高同 characters.js 嘅 look 一致），加埋同用戶嘅對比。
// 純函數；只係用嚟令生活細節、約會同送禮物講得啱，唔係規格表。
import { parseBirthday } from './extras.js';
import { hkNow } from './time.js';

export const BODY = {
  yau: { h: 160, kg: 48, fit: '纖瘦、手腕幼', wear: '衫細碼（S），鞋 37', life: '工作室高櫃要踩櫈仔；鍾意著大一碼嘅衫，袖成日捲起', weigh: '停一停，淡淡咁話「夠力拉線就得」，然後轉話題' },
  kaka: { h: 165, kg: 55, fit: '結實、腿長、跑開步', wear: '衫中碼（M），波鞋 38.5（跑鞋買大半碼）', life: '制服褲成日短少少；鞋係佢最捨得使錢嘅嘢', weigh: '用護士口吻反問「你係咪要計藥量？」，笑住唔答' },
  coco: { h: 163, kg: 54, fit: '有曲線、手臂有線條', wear: '衫細碼到中碼（睇膊位），鞋 38', life: '返工著厚底鞋企成晚，收工第一件事係除鞋', weigh: '即刻寸返轉頭：「問女仔磅數？罰你飲杯水先」' },
  ning: { h: 162, kg: 50, fit: '苗條，但火鍋食得好多', wear: '衫細碼（S，內地 160/84A），鞋 37', life: '地鐵扶手啱啱好夠高；成日話自己「四捨五入一米六五」', weigh: '話呢個係「商業機密」，要問就先報你自己嗰個數' },
  hana: { h: 155, kg: 45, fit: '嬌小', wear: '衫加細碼（XS，日本 S），鞋 23cm（即係 36）', life: '超市最高嗰層攞唔到，會假裝唔需要；企喺人群後面睇唔到嘢', weigh: '細細聲話「秘密」，然後怪拉麵' },
  dahye: { h: 170, kg: 59, fit: '泳手膊頭、腰細、腿好長', wear: '衫中碼（M，膊頭位要夠闊），鞋 250mm（即係 39–40）', life: '買褲成日短；行 show 或者影相著高踭會去到 177 以上', weigh: '直接講 no：你係運動員，睇狀態唔睇磅數' },
};
const HEEL = 7;
const num = (v, lo, hi) => { const n = Math.round(Number(v)); return n >= lo && n <= hi ? n : 0; };
export const heightOf = (v) => num(v, 120, 220);
export const ageOf = (v) => num(v, 18, 99);

// 有填生日就會自己大一歲；冇填就照用戶寫嗰個數
export function userAge(user, ts = Date.now()) {
  const a = ageOf(user?.age);
  const b = a && user.ageAt ? parseBirthday(user.birthday) : null;
  if (!b) return a;
  const turns = (t) => { const d = hkNow(t).date; return +d.slice(0, 4) - (d.slice(5) < b ? 1 : 0); };
  return a + Math.max(0, turns(ts) - turns(user.ageAt));
}

export function bodyBlock(c) {
  const b = BODY[c.id];
  if (!b) return '';
  return `
# 你嘅身型（自己知就得；啱位先帶出生活細節，唔好報規格）
- ${b.h}cm，${b.fit}。${b.wear}。${b.life}。
- 佢問身高或者尺碼（例如想買嘢送你）就照實講，前後要一致。磅數約 ${b.kg}kg，但你唔會隨口報：佢問起，${b.weigh}；好熟又真係有原因先講。唔好講減肥，唔好嫌自己或者人哋個身型。
`;
}

// 同用戶比：身高、著高踭、年紀
export function compareLine(c, user, ts = Date.now()) {
  const b = BODY[c.id];
  if (!b) return '';
  const h = heightOf(user?.height);
  const a = userAge(user, ts);
  const out = [];
  if (h) {
    const d = h - b.h;
    const flat = d === 0 ? '同你一樣高' : d > 0 ? `高你 ${d}cm` : `矮你 ${-d}cm`;
    const heel = d > 0 && d < HEEL ? `；你著高踭就會高過佢，可以間中得戚下，但係撩佢開心，唔係踩佢` : '';
    const near = d >= 14 ? '企埋一齊你要擰高頭睇佢' : d >= 5 ? '你眼尾大約去到佢下巴至嘴唇' : d > -3 ? '你哋差唔多係平視' : '佢要擰高少少頭睇你';
    out.push(`佢 ${h}cm，${flat}（${near}${heel}）`);
  }
  if (a) {
    const d = a - c.age;
    out.push(`佢 ${a} 歲，${d === 0 ? '同你同年' : d > 0 ? `大你 ${d} 年` : `細你 ${-d} 年`}`);
  }
  return out.length ? `- ${out.join('；')}。約會、行埋一齊或者講起年紀嗰陣要啱，唔使特登提。唔好攞佢身高或者年紀嚟嫌佢。\n` : '';
}
