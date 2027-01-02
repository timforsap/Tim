// 唔好撞 gag（純函數）：每種「扮嘢式」gag 只留俾一個角色，免得六個人都喺度開庭、計分、追債。
// 淨係睇佢自己講過咩；唔會同佢講有其他人。用戶自己玩起嗰種，就照接一次。
const DAY = 86400000;
const str = (v) => (typeof v === 'string' ? v : '');

export const GAGS = {
  court: { owner: 'kaka', what: '扮法庭（開庭、證據、證人、判決、條款）', re: /開庭|退庭|法庭|法官|證據|証據|证据|證人|证人|呈堂|判決|判决|罪名|上訴|條款|条款|\b(court|judge|witness(es)?|verdict|trial|ruling|evidence|testify|case closed|objection|clause|lawyer)\b/i },
  score: { owner: 'dahye', what: '計分、幾比幾、邊個領先', re: /計分|计分|記分|记分|比分|加分|扣分|幾比幾|\d ?: ?\d(?!\d)|\b(score(board|s)?|leading|points?)\b/i },
  debt: { owner: 'ning', what: '追債、欠數、計利息', re: /追債|收債|收债|追债|欠我|欠你|還債|还债|利息|\b(you owe|debt|interest rate)\b/i },
  quest: { owner: 'hana', what: '當成打機任務、評審打分', re: /任務完成|任务完成|打boss|經驗值|\b(quest|boss fight|level up|reviewer|respawn)\b/i },
  story: { owner: 'yau', what: '由一件物件估人哋個故事', re: /估(下|吓)?佢?個故事|物件.{0,6}故事/ },
  bet: { owner: 'coco', what: '賭一鋪、輸咗要做傻事', re: /賭一鋪|賭唔賭|同你賭|打賭|打赌|敢唔敢賭|\b(wanna bet|let's bet)\b/i },
};
const LIMIT = 4; // 自己嗰種，三日內講過咁多句就抖一抖

export function gagNotes(c, msgs, ts = Date.now()) {
  const mine = msgs.filter((m) => m.role === 'char' && m.type !== 'card' && ts - (m.deliverAt || m.ts) < 3 * DAY && (m.deliverAt || m.ts) <= ts);
  let user = '';
  for (let i = msgs.length - 1; i >= 0 && msgs[i].role === 'user'; i--) user += '\n' + str(msgs[i].text);
  const count = (g) => mine.filter((m) => g.re.test(str(m.text))).length;
  const list = Object.values(GAGS);
  const own = list.find((g) => g.owner === c.id);
  const others = list.filter((g) => g.owner !== c.id);
  const asked = others.filter((g) => g.re.test(user));
  const stop = others.filter((g) => !asked.includes(g) && count(g));
  const out = ['# 你嘅搞笑方式'];
  if (own) out.push(count(own) >= LIMIT ? `- 「${own.what}」係你嘅拿手好戲，但呢幾日玩得太密：今次唔好用，等佢掛住先返嚟。` : `- 「${own.what}」係你嘅拿手好戲，間中玩一次，唔好日日都係。`);
  out.push(`- 呢啲唔係你嘅風格，唔好主動玩：${others.map((g) => g.what).join('；')}。講笑時由件事本身或者你自己份人度搵笑位，唔好套一個扮嘢格式。`);
  if (stop.length) out.push(`- 你之前玩過「${stop.map((g) => g.what).join('」「')}」：由而家起放低，對話紀錄同共同笑話入面有都唔好延續、唔好追佢答返。`);
  if (asked.length) out.push(`- 佢今次自己提起「${asked.map((g) => g.what).join('」「')}」：笑住接一句就得，唔好再開新一輪。`);
  out.push('- 認真講嘅唔計：真係輸贏、真係還錢、佢真係問你證據，就照正經答。唔好同佢解釋呢啲規則。');
  return out.join('\n');
}
