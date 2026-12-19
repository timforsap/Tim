// 儲存：claude.ai artifact 嘅 db，放喺 data/users/<你嘅 id>/（連 artifact 擁有人都睇唔到）。
// 每個角色一份狀態 doc；訊息每 120 個一份 chunk doc（doc 有 256 KiB 上限）。
// 冇 db（例如未登入）就用記憶體，並顯示提示。
import { CHARACTERS } from './lib/characters.js';

export const CHUNK = 120;
export const uid8 = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function freshCharacter(c) {
  const now = Date.now();
  return {
    affinity: 25,
    mood: { label: '平常', intensity: 4, cause: '', grievance: '', updated: now },
    memories: [],
    summary: { aboutUser: '', us: '', promises: '', recentLife: '', myself: '', photoMemories: '' },
    summarizedUpTo: 0,
    life: {
      circle: c.circle.map((p) => ({ ...p })),
      threads: c.threads.map((t) => ({ id: uid8(), title: t.title, status: 'active', progress: 0, tension: 5, log: [t.setup], userAdvice: [] })),
      resolved: [],
      today: null,
      diary: [],
      lastTick: 0,
    },
    revealedSecrets: [],
    insideJokes: [],
    voiceLastSent: {},
    lastVoiceAt: 0,
    pending: null,
    lastProactiveAt: now,
    lastSeenAt: now,
    metAt: now,
    rituals: {},
    occasions: {},
    lowPoint: null,
    lastLowPointEnd: null,
    leftOnRead: null,
    msgCount: 0,
    settings: { displayName: c.name, callUser: '', traits: { clingy: 3, sass: 3, initiative: 3, openness: 3 }, realism: true, voice: false },
  };
}

export function freshUser() {
  return { name: 'Hung', job: '喺中國銀行（香港）做 IT：有 OT、系統維護夜同 on-call', birthday: '', status: 'normal', statusSince: Date.now(), activeChar: CHARACTERS[0].id };
}

// additive：補返新欄位，唔改舊數據
function migrateChar(c, cur) {
  const base = freshCharacter(c);
  const out = { ...base, ...cur };
  out.settings = { ...base.settings, ...cur.settings, traits: { ...base.settings.traits, ...(cur.settings?.traits || {}) } };
  out.summary = { ...base.summary, ...cur.summary };
  out.life = { ...base.life, ...cur.life };
  return out;
}

const clone = (o) => JSON.parse(JSON.stringify(o));

export class Store {
  constructor() {
    this.db = null;
    this.uid = null;
    this.persistent = false;
    this.user = freshUser();
    this.chars = {};
    this.msgs = {}; // charId -> messages（已載入嘅 chunk）
    this.firstChunk = {}; // charId -> 已載入嘅最早 chunk index
    this.queues = new Map();
  }

  async init() {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]).catch(() => [null, null]);
    if (db && user) {
      const id = await user.id().catch(() => null);
      if (id) {
        this.db = db;
        this.uid = id;
      }
    }
    if (this.db) {
      try {
        await this.loadAll();
        this.persistent = true;
        return;
      } catch (e) {
        console.error('[store]', e);
        this.db = null;
      }
    }
    // 記憶體 fallback
    for (const c of CHARACTERS) this.startFresh(c);
  }

  col() {
    return this.db.collection('data/users/' + this.uid);
  }

  async loadAll() {
    const snap = await this.col().get();
    const docs = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
    if (docs.profile) this.user = { ...freshUser(), ...clone(docs.profile) };
    for (const c of CHARACTERS) {
      const st = docs['char.' + c.id];
      if (!st) {
        this.startFresh(c, true);
        continue;
      }
      this.chars[c.id] = migrateChar(c, clone(st));
      if (st.metAt === undefined) this.chars[c.id].metAt = docs[`msgs.${c.id}.0`]?.items?.[0]?.ts || Date.now(); // 舊數據：用第一個訊息做開始日
      const count = this.chars[c.id].msgCount || 0;
      const last = Math.max(0, Math.floor((count - 1) / CHUNK));
      const first = Math.max(0, last - 1);
      const list = [];
      for (let i = first; i <= last; i++) {
        const ch = docs[`msgs.${c.id}.${i}`];
        if (ch?.items) list.push(...clone(ch.items));
      }
      this.msgs[c.id] = list;
      this.firstChunk[c.id] = first;
    }
  }

  startFresh(c, save = false) {
    const st = freshCharacter(c);
    const now = Date.now();
    this.chars[c.id] = st;
    this.msgs[c.id] = [];
    this.firstChunk[c.id] = 0;
    this.pushMessage(c.id, { role: 'char', type: 'text', text: c.opener, ts: now, deliverAt: now, reactions: [] });
    st.lastSeenAt = now - 1; // 開場白當未讀：六個人都搵咗你
    if (save) {
      this.saveChar(c.id);
      this.saveMessages(c.id, [this.msgs[c.id][0]]);
    }
  }

  // 每條訊息有序號 n，用嚟決定入邊個 chunk
  pushMessage(charId, m) {
    const st = this.chars[charId];
    const msg = { id: uid8(), ...m, n: st.msgCount };
    st.msgCount += 1;
    this.msgs[charId].push(msg);
    return msg;
  }

  // ── 寫入：每份 doc 一次一個寫，合併連續更新 ──
  write(docId, makeBody) {
    if (!this.db) return Promise.resolve();
    let q = this.queues.get(docId);
    if (!q) {
      q = { running: false, dirty: false, make: null };
      this.queues.set(docId, q);
    }
    q.make = makeBody;
    q.dirty = true;
    if (q.running) return Promise.resolve();
    const run = async () => {
      q.running = true;
      while (q.dirty) {
        q.dirty = false;
        try {
          await this.col().doc(docId).set(q.make());
        } catch (e) {
          console.error('[save]', docId, e);
          this.onError?.(e);
          if (e?.code === 'unavailable') {
            await new Promise((r) => setTimeout(r, 800 + Math.random() * 1200));
            q.dirty = true;
          }
          if (e?.code === 'quota_exceeded' || e?.code === 'revoked') break;
        }
      }
      q.running = false;
    };
    return run();
  }

  saveUser() {
    return this.write('profile', () => clone(this.user));
  }

  saveChar(charId) {
    return this.write('char.' + charId, () => {
      const st = clone(this.chars[charId]);
      st.life.diary = st.life.diary.slice(-30);
      st.life.resolved = st.life.resolved.slice(-20);
      st.insideJokes = st.insideJokes.slice(-40);
      st.memories = st.memories.slice(-400);
      return st;
    });
  }

  saveMessages(charId, changed) {
    const chunks = new Set(changed.map((m) => Math.floor(m.n / CHUNK)));
    for (const i of chunks) {
      this.write(`msgs.${charId}.${i}`, () => ({ items: this.msgs[charId].filter((m) => Math.floor(m.n / CHUNK) === i) }));
    }
  }

  async loadOlder(charId) {
    const first = this.firstChunk[charId];
    if (!this.db || first <= 0) return 0;
    const snap = await this.col().doc(`msgs.${charId}.${first - 1}`).get();
    const items = snap.exists ? clone(snap.data().items || []) : [];
    this.msgs[charId] = items.concat(this.msgs[charId]);
    this.firstChunk[charId] = first - 1;
    return items.length;
  }

  async uploadPhoto(blob) {
    const assets = await claude.use('assets');
    if (!assets) return null;
    const a = await assets.upload(blob);
    return { assetId: a.id, url: a.url || '/_blob/' + a.id };
  }
}
