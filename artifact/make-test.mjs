// 由正版 artifact 檔案整一份「測試版」：node artifact/make-test.mjs <正版資料夾> <輸出資料夾>
// 測試版係另一個 artifact，數據完全分開；呢度淨係標明係測試版，同預設唔用生圖額度。
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error('用法：node artifact/make-test.mjs <from> <to>');
cpSync(from, to, { recursive: true });
const patch = (file, pairs) => {
  let s = readFileSync(join(to, file), 'utf8');
  for (const [a, b] of pairs) {
    if (s.split(a).length !== 2) throw new Error(`${file}：搵唔到（或者多過一個）「${a.slice(0, 60)}」`);
    s = s.replace(a, () => b);
  }
  writeFileSync(join(to, file), s);
};

patch('index.html', [
  ['<title>朋友 App</title>', '<title>朋友 App（測試版）</title>'],
  ['content="A private companion chat app', 'content="TEST COPY for trying out replies, separate data from the main app. A private companion chat app'],
  ['</head>', '<style>.teststrip{position:relative;z-index:4;flex:none;padding:6px 10px;padding-top:max(6px,env(safe-area-inset-top));background:repeating-linear-gradient(135deg,#ffc83d 0 14px,#f5b400 14px 28px);color:#1b1400;font-size:13px;font-weight:700;text-align:center}.teststrip+.top{padding-top:10px}</style>\n</head>'],
  ['<div id="app">', '<div id="app">\n  <div class="teststrip" role="note">🧪 測試版 · 呢度講嘅嘢唔會影響正版</div>'],
]);
patch('app.js', [
  ['`pengyou-backup-', '`pengyou-TEST-測試版-'], // 免得將測試檔匯入返正版
  ['if (!store.persistent) return \'\';\n    const u = store.user;', 'return \'\'; // 測試版唔使提備份\n    const u = store.user;'],
]);
patch('store.js', [
  ['photoGen: true, photoCap', 'photoGen: false, photoCap'],
  ['...data.user, activeChar: this.user.activeChar }', '...data.user, activeChar: this.user.activeChar, photoGen: false }'],
  ["const msgs = x.messages.map((m, i) => ({ ...m, id: m.id || uid8(), n: i }));", "const msgs = x.messages.map((m, i) => ({ ...m, ...(m.photo?.status === 'generating' ? { photo: { ...m.photo, status: 'failed' } } : {}), id: m.id || uid8(), n: i }));"],
]);
