// 匯出／匯入：兩個版本用同一個格式，可以互相搬。
// { app: 'pengyou', version: 1, exportedAt, source, user, characters: { id: { state, messages } } }
import { CHARACTERS } from './characters.js';

export function toPortable({ user, characters, source }) {
  return { app: 'pengyou', version: 1, exportedAt: new Date().toISOString(), source, user, characters };
}

// 接受匯出檔，或者 server 版嘅 data/store.json
export function parsePortable(data) {
  if (typeof data === 'string') data = JSON.parse(data);
  if (!data || typeof data !== 'object') throw new Error('唔係有效嘅備份檔');
  let chars;
  if (data.app === 'pengyou') chars = data.characters;
  else if (data.characters && data.schema) {
    chars = Object.fromEntries(Object.entries(data.characters).map(([id, st]) => {
      const { messages = [], ...state } = st;
      return [id, { state, messages }];
    }));
  } else throw new Error('唔係朋友 App 嘅備份檔');
  const out = {};
  for (const c of CHARACTERS) {
    const x = chars?.[c.id];
    if (!x || typeof x.state !== 'object' || !Array.isArray(x.messages)) continue;
    const messages = x.messages
      .filter((m) => m && (m.role === 'user' || m.role === 'char') && Number.isFinite(m.ts))
      .map((m) => ({ ...m, deliverAt: m.deliverAt || m.ts, reactions: Array.isArray(m.reactions) ? m.reactions : [] }));
    out[c.id] = { state: x.state, messages, ...(x.journals && typeof x.journals === 'object' ? { journals: x.journals } : {}) };
  }
  if (!Object.keys(out).length) throw new Error('備份檔入面冇角色資料');
  return { user: data.user && typeof data.user === 'object' ? data.user : null, characters: out };
}
