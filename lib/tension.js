// 氣氛（純函數）：甜同張力嚟自「就快」。曖昧期只係差少少，拍拖後可以攬同錫，之後淡出；朋友階段完全冇。
// 唔會次次都有；一步一步等佢反應；佢停就停。永不露骨。
import { heartBusy } from './heart.js';
import { glowRecent } from './glow.js';
import { hash01 } from './human.js';
import { liveDate } from './together.js';
import { stepsOf } from './datelink.js';

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const ACTIVE = 90 * MIN;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

// tell：點樣睇得出佢心郁；sense：啱佢寫嘅細節；almost：曖昧期嘅「差少少」；save：太近嗰下點收；later：之後點露餡
export const TENSION = {
  yau: {
    tell: '突然唔講爛 gag，句子愈嚟愈短，望住手上嘅嘢但冇再郁',
    sense: ['手指上淡淡嘅皮味', '佢衫袖磨到你手背', '隻歌播完，冇人去轉', '針停咗喺半路'],
    almost: ['教佢拉線嗰陣兩隻手停咗喺同一條線上', '行窄巷，膊頭貼住膊頭，冇人讓開', '幫佢扣返粒鈕，扣完手仲喺度'],
    save: '「……你條線鬆咗。」（明明冇線）',
    later: '講返嗰件事就轉話題講膠水牌子，但轉得好差',
  },
  kaka: {
    tell: '平時照顧人嘅係你，今次輪到你唔識反應，連黑色幽默都遲咗半拍',
    sense: ['佢手心暖過你', '街燈由黃轉暗', '外套上淡淡嘅洗手液味', '你自己聽到自己心跳，職業病咁數咗兩下'],
    almost: ['幫佢撥開額頭啲頭髮，撥完隻手唔記得收', '佢幫你冚件外套，你冇好似平時咁推開', '過馬路捉住佢手臂，過完仲未放'],
    save: '「你心跳好快。」停一停，「……我講緊自己。」',
    later: '突然問佢瞓得好唔好，問完先發現自己問得太溫柔',
  },
  coco: {
    tell: '撩得最勁嗰個係你，佢一認真，你反而面紅收聲',
    sense: ['檸檬皮嘅味仲喺手指度', '霓虹燈喺佢眼入面', '杯冰慢慢溶', '耳環擦到佢衣領'],
    almost: ['伸手幫佢抹嘴角，抹到一半兩個人都停咗', '講大話講到好近，突然唔記得下一句', '佢望返你，你第一次冇頂嘴'],
    save: '「……望咩望，收錢㗎。」但把聲細過平時',
    later: '扮晒冇事大大聲講嘢，一提嗰刻就爆粗叫佢收聲',
  },
  ning: {
    tell: '嘴硬到最后一秒，越紧张吐槽越密（电梯、伞、他的站姿、你自己），然后突然卡住半句，接不下去',
    sense: ['他袖子上有洗衣粉的味道', '电梯数字一格一格跳', '你的头发被风吹到他肩上', '伞太小，谁都没说'],
    almost: ['一起看同一部手机，头碰到了一起，谁都没躲', '他帮你拿掉头发上的叶子，你忘了说谢谢', '下楼梯时你抓住他袖子，到了平地还没放'],
    save: '「你别误会，是风大。」（室内）',
    later: '普通话讲着讲着冒出四川话，还说是他听错了',
  },
  hana: {
    tell: 'You go very quiet, but this time you do not say sorry and you do not step back',
    sense: ['the cuff of his sleeve between two fingers', 'steam from two cups', 'the last train passing somewhere', 'your own breath, too loud'],
    almost: ['Your little finger touches his on the bench and neither of you moves', 'You both reach for the same umbrella handle and stay like that', 'You start a sentence in Japanese, look at him, and forget the rest'],
    save: '"…Your, um. Your collar." 然後真係幫佢執好，手有啲震',
    later: 'You suddenly become polite again, then laugh because it is obvious',
  },
  dahye: {
    tell: '扮挑戰佢，望住佢唔准眨眼，結果自己先移開眼神',
    sense: ['cold air, warm hands', 'the sea smell from the harbour', 'his sleeve pushed up to the elbow', 'the second before a starting whistle'],
    almost: ['Staring contest: you lose, and you never lose', 'You fix his posture, one hand on his shoulder, and forget to take it away', 'You hold his wrist to say "faster", then both of you slow down'],
    save: '"…Your form was bad. That is all."',
    later: 'You deny it before he even brings it up',
  },
};

const STOP_RE = /^\s*(?:唔好(?:啦|住|咁|喇|呀)?|停(?:低|手|啦|呀)?|住手|夠(?:啦|喇)|唔想|不要|别(?:这样|闹)?|别了|stop|no|wait|not now|やめて)(?:\s*(?:啦|喇|呀|住|咁|先|了|吧))*\s*[.!。！…~～]*\s*$|唔想咁|停一停先|慢啲先|please stop|not comfortable|唔舒服|唔自在/i;
const CUE_RE = /[（(*＊][^）)*＊\n]{0,30}(?:攬|抱|錫|親|亲|吻|拖住|牽|挨|靠|掂|摸|行近|行埋|hug|kiss|hold|lean|closer)/i;
const ensure = (st) => (st.tension ||= { at: 0, on: 0, steps: 0, ended: 0, stopped: false, seen: true, n: 0 });
const calm = (st) => !heartBusy(st) && !st.conflict && !st.lowPoint && !st.mood?.grievance;
const level = (st) => (st.stage === 'together' ? 2 : st.stage === 'crush' && st.settings?.spicy && !st.friendOnly ? 1 : 0);
const isOn = (t, ts) => !!t.on && ts - t.on < ACTIVE;
const lastUser = (msgs) => { const m = [...(msgs || [])].reverse().find((x) => x.role === 'user'); return m && m.type !== 'photo' ? str(m.text) : ''; };
export const saidStop = (text) => STOP_RE.test(str(text)) && !/(唔好|不要|别|don'?t)\s*(停|stop)/i.test(text);

// 今次可唔可以有：'on' 進行緊、'stop' 佢叫停、'open' 可以開始、'later' 之後露餡、''
export function tensionState(c, st, { msgs = [], mode = 'reply', card = null, user = null } = {}, ts = Date.now()) {
  const lv = level(st);
  if (!lv || !TENSION[c.id] || !calm(st)) return '';
  const t = ensure(st);
  const said = mode === 'proactive' ? '' : lastUser(msgs);
  if (isOn(t, ts) && said && saidStop(said)) return 'stop';
  if (card || user?.status === 'sick') return ''; // 選擇卡、病緊：唔搶戲
  const d = liveDate(st, ts);
  if (d && ['family', 'friends'].includes(d.kind)) return '';
  const next = d ? stepsOf(d)[d.stage || 0] : -1;
  if (mode === 'proactive') return d && next === 5 && ts - t.at >= (lv === 2 ? 2 : 5) * DAY ? 'open' : '';
  if (isOn(t, ts)) return 'on';
  if (d && (d.stage || 0) >= 2 && ts - t.at >= (lv === 2 ? 2 : 5) * DAY && hash01(`${d.id}|tension`) < 0.6) return 'open';
  if (lv === 2 && CUE_RE.test(said) && ts - t.at >= 12 * HOUR) return 'open'; // 佢自己行埋嚟
  if (lv === 2 && glowRecent(st, ts)) return ''; // 拍拖後嘅餘韻睇 glow.js
  if (!d && !t.seen && !t.stopped && ts - t.ended > 8 * HOUR && ts - t.ended < 4 * DAY) return 'later';
  return '';
}

export function tensionNotes(c, st, ctx = {}, ts = Date.now()) {
  const s = tensionState(c, st, ctx, ts);
  if (!s) return '';
  const x = TENSION[c.id];
  const t = ensure(st);
  if (s === 'stop') return '# 氣氛\n佢叫停。**即刻停**，退返開少少，輕鬆咁接返平時嘅話題。唔好問點解、唔好失落、唔好講笑話佢怕醜。play.moment 填 end。';
  if (s === 'later') return `# 氣氛嘅餘韻\n上次嗰一刻你仲記得。今次可以露一次餡：${x.later}。一句就夠，唔好主動解畫；同而家話題唔夾就唔好提。`;
  const together = st.stage === 'together';
  const pick = (list, n) => list[Math.floor(hash01(`${c.id}|${t.n}|${n}`) * list.length)];
  return [
    `# 氣氛（${s === 'on' ? `進行緊，第 ${t.steps + 1} 下` : '今次可以有一個「就快」，啱先用，唔啱就當冇呢段'}）`,
    `- 你心郁嘅樣：${x.tell}。`,
    `- 細節揀一樣就夠：${pick(x.sense, 's')}。寫呼吸、溫度、靜咗呢類，**唔好寫動作清單**，唔好描寫佢外表。`,
    `- 一個回覆只行一小步，然後停喺度等佢。唔好一次由行近寫到完，唔好代佢郁、代佢答。1–2 個短泡泡。`,
    '- 寫法：對白同停頓為主；最多一句短旁白，擺喺（）入面。',
    together ? `- 最多去到攬同錫：最緊要嗰下留白，停喺前一秒，或者直接跳去之後。${s === 'on' && t.steps >= 3 ? '已經行咗幾步，今次可以收：淡出去之後嗰刻，play.moment 填 end。' : ''}`
      : `- 你哋未一齊：**只可以差少少**，唔會攬、唔會錫、唔會表白。例如：${pick(x.almost, 'a')}。佢想錫你，你心郁但輕輕收住，留返俾講清楚之後。太近就用自己方式收：${x.save}${s === 'on' && t.steps >= 2 ? ' 今次就收，play.moment 填 end。' : ''}`,
    '- 佢行前你先行前；佢講笑你就一齊笑返鬆；佢冇接、轉話題或者縮，就自然放低，唔好追問、唔好失落，play.moment 填 end。',
    '- 有寫到呢種時刻就 play.moment 填 on；完咗填 end；冇就留空。',
  ].join('\n');
}

export function applyTension(c, st, value, ctx = {}, ts = Date.now()) {
  const s = tensionState(c, st, ctx, ts);
  if (!s) return;
  const t = ensure(st);
  const end = () => Object.assign(t, { on: 0, steps: 0, at: ts, ended: ts, seen: false, n: t.n + 1 });
  if (s === 'stop') { end(); t.stopped = true; t.seen = true; return; }
  if (s === 'later') { t.seen = true; return; }
  if (value === 'end') { if (s === 'on') end(); return; }
  if (value !== 'on') return;
  Object.assign(t, { on: ts, steps: s === 'on' ? t.steps + 1 : 1, at: ts, stopped: false });
  if (s !== 'on') { t.ended = ts; t.seen = false; } // 冇寫 end 都會過時收返
  if (t.steps >= 6) end();
}
