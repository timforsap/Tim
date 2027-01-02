// 內部指示寫咗好多「唔好追」，佢就會將「我唔追」當對白講出嚟。呢度剔走成句淨係宣布自己唔追問嘅說話。
const CUT = /([，,。.!！?？…~～\n]+)/;
const LEAK = [
  /^(咁|噉|好|好啦|okay|ok|放心)?(我|我哋)?(今次|今日|而家|都|就|亦|真係)*(唔會|唔|不會|不会|不)(再)?(追問|追问|追)(住|落去|下去|到底)?(你|妳)?(喇|啦|㗎|架|嘅|嘞|囉|的|了|啊|呀|哦|吖|住)*$/,
  /^((ok(ay)?|fine),? )?(i'?m not|i am not|i won'?t|not) (going to |gonna )?(chas(e|ing)|press(ing)?|push(ing)?)( you| it)?( for (it|an answer|that))?$/i,
];
const isLeak = (s) => LEAK.some((r) => r.test(s.trim().replace(/[\s「」"“”（）()]+$/g, '')));

// 整句都係就返回 ''；夾喺中間就淨係剪走嗰截
export function dropLeak(text) {
  const t = typeof text === 'string' ? text : '';
  if (!/追|chas|press|push/i.test(t)) return t;
  const parts = t.split(CUT);
  const out = [];
  let cut = false;
  for (let i = 0; i < parts.length; i += 2) {
    if (parts[i].trim() && isLeak(parts[i])) { cut = true; continue; }
    out.push(parts[i], parts[i + 1] || '');
  }
  if (!cut) return t;
  return out.join('').replace(/^[，,。.!！?？…~～\s]+/, '').replace(/[，,\s]+$/, '');
}

export const LEAK_RULE = '- **做就得，唔好宣布**：指引入面「唔好追」「唔好逼」「唔好再提」「俾佢空間」係教你點做，唔係對白。佢唔想講、冇答，你就自然轉話題或者講你自己嘅嘢。唔准講「我唔追」「我唔追問」「我唔逼你」「你唔使答」呢類交代自己幾識做嘅說話，亦唔好計較佢冇追問你、冇追你。你最近講過都唔好再講。';
