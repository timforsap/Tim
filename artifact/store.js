// 儲存：claude.ai artifact 嘅 db，放喺 data/users/<你嘅 id>/（連 artifact 擁有人都睇唔到）。
// 每個角色一份狀態 doc；訊息每 120 個一份 chunk doc（doc 有 256 KiB 上限）。
// 冇 db（例如未登入）就用記憶體，並顯示提示。
import { CHARACTERS } from './lib/characters.js';
import { hkNow } from './lib/time.js';
import { pruneMemories } from './lib/memory.js';
import { DEFAULT_CAP, staleClips } from './lib/say.js';
import { toPortable, parsePortable } from './lib/backup.js';

export const CHUNK = 120;
// 記憶：最新 150 條同狀態一份，舊啲嘅分 16 份（mem.<id>.<0–15>），唔會逼爆一份 doc
export const HOT = 150;
const BUCKETS = 16;
const bucketOf = (id) => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % BUCKETS; };
const sigOf = (items) => JSON.stringify(items, (k, v) => (k === 'uses' ? undefined : v)); // 淨係「提過幾多次」變咗唔使重寫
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
    feedback: [], // 用戶標咗「唔似佢」
    userHint: null, // 用戶喺呢個角色度講過自己狀態
    dates: [], // 約會（lib/together.js）
    places: [], // 我哋嘅地方
    objects: [], // 佢擺住嘅嘢（例如約會紀念品）
    photoPrefs: [], // 用戶對佢啲相嘅反應
    people: [], // 你生活入面嘅人（lib/journal.js）
    events: [], // 你生活入面進行中嘅事
    lastConsolidated: 0, // 上次每週整理記憶
    msgCount: 0,
    persona: c.persona || '', // 角色版本：同 characters.js 唔同 = 呢個角色換咗人
    settings: { displayName: c.name, callUser: '', traits: { clingy: 3, sass: 3, initiative: 3, openness: 3 }, realism: true, voice: false, spicy: false },
  };
}

export function freshUser() {
  return { name: 'Hung', job: '喺中國銀行（香港）做 IT：有 OT、系統維護夜同 on-call', birthday: '', age: 0, ageAt: 0, height: 0, status: 'normal', statusSince: Date.now(), activeChar: CHARACTERS[0].id, photoGen: true, photoCap: 0, photoStats: null, mishaps: true, fuzzyMemory: true, webNews: true, news: null, conflicts: 'mild', debug: false, lastBackupAt: 0, backupSnooze: 0 };
}

// additive：補返新欄位，唔改舊數據
function migrateChar(c, cur) {
  const base = freshCharacter(c);
  const out = { ...base, ...cur };
  out.settings = { ...base.settings, ...cur.settings, traits: { ...base.settings.traits, ...(cur.settings?.traits || {}) } };
  out.summary = { ...base.summary, ...cur.summary };
  out.life = { ...base.life, ...cur.life };
  out.persona = cur.persona || ''; // 唔好用新角色版本蓋過：要靠佢偵測換咗人
  out.unlockFloor ??= out.affinity; // 轉用階段解鎖：已經開咗嘅照保留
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
    this.archive = {}; // charId -> 更舊嘅訊息（俾記憶翻查同匯出用）
    this.queues = new Map();
    this.refs = {}; // charId -> 定妝照 { assetId, url, at }（獨立 doc：ref.<id>；相本身喺 assets）
    this.refCands = {}; // charId -> 今次生成嘅候選（唔存）
    this.debug = {}; // charId -> 最近回覆嘅除錯紀錄（除錯模式先存：debug.<id>）
    this.lastBudget = {}; // charId -> 上次回覆嘅提示大小（唔存）
    this.lastPrompt = {}; // charId -> 上次完整提示（只喺呢個分頁）
    this.personaStale = {}; // charId -> true：角色換咗人，舊數據等用戶備份同確認先清
    this.cold = {}; // charId -> { ids: 已經搬去 mem.* 嘅記憶（搬咗唔會搬返）, saved／items: 每份上次成功寫入嘅內容 }
    this.journals = {}; // charId -> { 'YYYY-MM-DD': 日誌 }（每月一份 doc：journal.<id>.<YYYY-MM>）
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
    for (const [k, v] of Object.entries(docs)) if (k.startsWith('ref.') && v?.assetId) this.refs[k.slice(4)] = clone(v);
    for (const [k, v] of Object.entries(docs)) if (k.startsWith('debug.') && Array.isArray(v?.items)) this.debug[k.slice(6)] = clone(v.items);
    for (const [k, v] of Object.entries(docs)) {
      const m = /^journal\.([^.]+)\.\d{4}-\d{2}$/.exec(k);
      if (m && v?.items) Object.assign((this.journals[m[1]] ||= {}), clone(v.items));
    }
    for (const c of CHARACTERS) {
      const st = docs['char.' + c.id];
      if (!st) {
        this.startFresh(c, true);
        continue;
      }
      this.chars[c.id] = migrateChar(c, clone(st));
      this.loadCold(c.id, docs);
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
      const older = [];
      for (let i = 0; i < first; i++) if (docs[`msgs.${c.id}.${i}`]?.items) older.push(...clone(docs[`msgs.${c.id}.${i}`].items));
      this.archive[c.id] = older;
    }
    await this.checkPersona();
  }

  // 角色換咗人：未傾過就靜靜重新開始；傾過就等用戶備份同確認
  async checkPersona() {
    for (const c of CHARACTERS) {
      const st = this.chars[c.id];
      if (!c.persona || !st || st.persona === c.persona) { delete this.personaStale[c.id]; continue; }
      const talked = this.archiveFor(c.id).some((m) => m.role === 'user');
      if (talked) this.personaStale[c.id] = true;
      else await this.resetChar(c.id);
    }
  }

  // 清走一個角色嘅數據，重新開始。keep = true：保留設定（顯示名、性格底座、曖昧開關等）同定妝照
  async resetChar(charId, { keep = false } = {}) {
    const c = CHARACTERS.find((x) => x.id === charId);
    const mine = (k) => k === 'char.' + charId || (!keep && k === 'ref.' + charId) || k === 'debug.' + charId || k.startsWith(`msgs.${charId}.`) || k.startsWith(`mem.${charId}.`) || k.startsWith(`journal.${charId}.`);
    // 寫緊嘅等佢寫完先刪，唔係舊數據會補返落去
    const running = [];
    for (const [k, q] of [...this.queues]) if (mine(k)) { q.dirty = false; if (q.running) running.push(q.done); }
    await Promise.all(running);
    for (const k of [...this.queues.keys()]) if (mine(k)) this.queues.delete(k);
    if (this.db) {
      const docs = (await this.col().get()).docs.filter((d) => mine(d.id)).map((d) => ({ id: d.id, data: clone(d.data()) }));
      const gone = [];
      try {
        for (const d of docs) { gone.push(d); await this.col().doc(d.id).delete(); }
      } catch (e) {
        // 刪到一半失敗：放返晒，寧願冇清都唔好得返一半
        for (const d of gone) await this.col().doc(d.id).set(d.data).catch((x) => console.error('[restore]', d.id, x));
        throw e;
      }
    }
    if (this.db) for (const x of this.chars[charId]?.voiceClips || []) this.clips().doc(x).delete().catch((e) => console.warn('[clip]', e));
    const settings = keep ? clone(this.chars[charId].settings) : null;
    if (!keep) delete this.refs[charId];
    delete this.refCands[charId];
    delete this.journals[charId];
    delete this.cold[charId];
    delete this.debug[charId];
    delete this.lastBudget[charId];
    delete this.lastPrompt[charId];
    delete this.personaStale[charId];
    this.archive[charId] = [];
    this.startFresh(c, !!this.db, settings);
  }

  startFresh(c, save = false, settings = null) {
    const st = freshCharacter(c);
    if (settings) st.settings = settings;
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
  write(docId, makeBody, onSaved = null) {
    if (!this.db) return Promise.resolve();
    let q = this.queues.get(docId);
    if (!q) {
      q = { running: false, dirty: false, make: null };
      this.queues.set(docId, q);
    }
    q.make = makeBody;
    q.onSaved = onSaved;
    q.dirty = true;
    if (q.running) return Promise.resolve();
    const run = async () => {
      q.running = true;
      while (q.dirty) {
        q.dirty = false;
        try {
          const body = q.make();
          await this.col().doc(docId).set(body);
          q.onSaved?.(body);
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
    return (q.done = run());
  }

  journalsFor(charId) {
    return (this.journals[charId] ||= {});
  }

  saveJournal(charId, entry) {
    const j = this.journalsFor(charId);
    j[entry.date] = entry;
    const month = entry.date.slice(0, 7);
    return this.write(`journal.${charId}.${month}`, () => ({ items: Object.fromEntries(Object.entries(j).filter(([d]) => d.startsWith(month))) }));
  }

  debugFor(charId) {
    return (this.debug[charId] ||= []);
  }

  saveDebug(charId, entry) {
    const list = this.debugFor(charId);
    list.push(entry);
    if (list.length > 15) list.splice(0, list.length - 15);
    return this.write('debug.' + charId, () => {
      // doc 上限 256 KiB：太大就由最舊開始掉
      let items = clone(this.debugFor(charId));
      while (items.length > 1 && JSON.stringify(items).length > 180000) items.shift();
      return { items };
    });
  }

  async clearDebug() {
    for (const id of Object.keys(this.debug)) {
      this.debug[id] = [];
      this.queues.delete('debug.' + id);
      if (this.db) await this.col().doc('debug.' + id).delete().catch(() => {});
    }
  }

  setRef(charId, ref) {
    this.refs[charId] = ref;
    return this.write('ref.' + charId, () => clone(this.refs[charId]));
  }

  async clearRef(charId) {
    delete this.refs[charId];
    this.queues.delete('ref.' + charId);
    if (this.db) await this.col().doc('ref.' + charId).delete().catch((e) => console.warn('[ref]', e));
  }

  // 相片開支（估計）：今個月、今日
  photoStats() {
    const d = hkNow().date;
    let s = this.user.photoStats;
    if (!s || s.month !== d.slice(0, 7)) s = { month: d.slice(0, 7), count: 0, usd: 0, refs: 0, day: d, dayCount: 0 };
    if (s.day !== d) Object.assign(s, { day: d, dayCount: 0 });
    return (this.user.photoStats = s);
  }

  addPhotoCost(usd, { ref = false } = {}) {
    const s = this.photoStats();
    s.usd = Math.round((s.usd + usd) * 10000) / 10000;
    if (ref) s.refs += 1;
    else {
      s.count += 1;
      s.dayCount += 1;
    }
    this.saveUser();
  }

  photoCapReached() {
    const cap = Number(this.user.photoCap) || 0;
    return cap > 0 && this.photoStats().dayCount >= cap;
  }

  // ── 語音 ──
  voiceStats() {
    const d = hkNow().date;
    let s = this.user.voiceStats;
    if (!s || s.month !== d.slice(0, 7)) s = { month: d.slice(0, 7), count: 0, usd: 0, day: d, dayCount: 0 };
    if (s.day !== d) Object.assign(s, { day: d, dayCount: 0 });
    return (this.user.voiceStats = s);
  }

  addVoiceCost(usd) {
    const s = this.voiceStats();
    s.usd = Math.round((s.usd + usd) * 100000) / 100000;
    s.count += 1;
    s.dayCount += 1;
    this.saveUser();
  }

  voiceCapReached() {
    const cap = Number(this.user.voiceCap ?? DEFAULT_CAP) || 0;
    return cap > 0 && this.voiceStats().dayCount >= cap;
  }

  // 聲檔放另一個清單，開 app 唔會一次過載入
  clips() {
    return this.db.collection('data/users/' + this.uid + '/lists/voice');
  }

  async saveClip(charId, id, b64, keep) {
    if (!this.db) return false;
    await this.clips().doc(id).set({ char: charId, at: Date.now(), b64 });
    const st = this.chars[charId];
    st.voiceClips = [...(st.voiceClips || []).filter((x) => x !== id), id];
    const old = staleClips(st.voiceClips, st.voiceKeep, keep);
    st.voiceClips = st.voiceClips.filter((x) => !old.includes(x));
    for (const x of old) this.clips().doc(x).delete().catch((e) => console.warn('[clip]', e));
    this.saveChar(charId);
    return true;
  }

  async getClip(id) {
    if (!this.db) return '';
    const d = await this.clips().doc(id).get();
    return d.exists ? d.data().b64 || '' : '';
  }

  saveUser() {
    return this.write('profile', () => clone(this.user));
  }

  saveChar(charId) {
    const cold = this.shiftCold(charId);
    for (let b = 0; b < BUCKETS; b++) {
      if (sigOf(this.bucket(charId, b)) === (cold.saved[b] ?? '[]')) continue;
      this.write(`mem.${charId}.${b}`, () => ({ items: clone(this.bucket(charId, b)) }), (body) => {
        cold.saved[b] = sigOf(body.items);
        cold.items[b] = new Map(body.items.map((m) => [m.id, sigOf(m)]));
        if (cold.again && this.cold[charId] === cold) this.writeChar(charId); // 搬妥咗，狀態嗰份先放手
      });
    }
    return this.writeChar(charId);
  }

  // ── 舊記憶分開放 ──
  coldOf(charId) {
    return (this.cold[charId] ||= { ids: new Set(), saved: {}, items: {}, again: false });
  }

  bucket(charId, b) {
    const { ids } = this.coldOf(charId);
    return (this.chars[charId]?.memories || []).filter((m) => ids.has(m.id) && bucketOf(m.id) === b);
  }

  shiftCold(charId) {
    const st = this.chars[charId];
    const cold = this.coldOf(charId);
    st.memories = pruneMemories(st.memories);
    const hot = st.memories.filter((m) => !cold.ids.has(m.id));
    for (const m of hot.slice(0, Math.max(0, hot.length - HOT))) cold.ids.add(m.id);
    return cold;
  }

  loadCold(charId, docs) {
    const cold = this.coldOf(charId);
    const st = this.chars[charId];
    const byId = new Map(st.memories.map((m) => [m.id, m]));
    let any = false;
    for (let b = 0; b < BUCKETS; b++) {
      const items = clone(docs[`mem.${charId}.${b}`]?.items || []);
      if (!items.length) continue;
      any = true;
      cold.saved[b] = sigOf(items);
      cold.items[b] = new Map(items.map((m) => [m.id, sigOf(m)]));
      for (const m of items) {
        cold.ids.add(m.id);
        const now = byId.get(m.id); // 兩邊都有（搬到一半熄咗）：攞新嗰個
        if (!now || (m.updated || 0) > (now.updated || 0)) byId.set(m.id, m);
      }
    }
    if (any) st.memories = [...byId.values()].sort((a, b) => (a.ts || 0) - (b.ts || 0));
  }

  // 已經搬走但未確認寫妥（或者改過未寫）嘅記憶
  unsaved(charId) {
    const { ids, items } = this.coldOf(charId);
    return this.chars[charId].memories.filter((m) => ids.has(m.id) && items[bucketOf(m.id)]?.get(m.id) !== sigOf(m));
  }

  writeChar(charId) {
    const cold = this.coldOf(charId);
    // 一次過搬好多（舊資料升級、還原備份）：等記憶寫妥大半先寫狀態，唔好逼爆一份 doc
    if (this.db && this.unsaved(charId).length > HOT) { cold.again = true; return Promise.resolve(); }
    return this.write('char.' + charId, () => {
      // 未確認寫妥嗰啲照留喺度，唔會漏
      const left = new Set(this.unsaved(charId).map((m) => m.id));
      cold.again = left.size > 0;
      const st = clone({ ...this.chars[charId], memories: this.chars[charId].memories.filter((m) => !cold.ids.has(m.id) || left.has(m.id)) });
      st.life.diary = st.life.diary.slice(-30);
      st.life.resolved = st.life.resolved.slice(-20);
      st.insideJokes = st.insideJokes.slice(-40);
      return st;
    });
  }

  saveMessages(charId, changed) {
    const chunks = new Set(changed.map((m) => Math.floor(m.n / CHUNK)));
    for (const i of chunks) {
      if (i < (this.firstChunk[charId] || 0)) continue; // 未載入嗰份唔准寫，否則會冚走舊對話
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

  // 全部訊息（舊到新）
  archiveFor(charId) {
    const msgs = this.msgs[charId] || [];
    const firstN = msgs[0]?.n ?? Infinity;
    return (this.archive[charId] || []).filter((m) => m.n < firstN).concat(msgs);
  }

  exportAll() {
    const characters = {};
    for (const c of CHARACTERS) characters[c.id] = { state: clone(this.chars[c.id]), messages: clone(this.archiveFor(c.id)), journals: clone(this.journalsFor(c.id)) };
    return toPortable({ user: clone(this.user), characters, source: 'claude.ai' });
  }

  // 用備份取代而家嘅數據（冇喺備份入面嘅角色維持原狀）
  async importAll(raw) {
    const data = parsePortable(raw);
    if (data.user) {
      this.user = { ...freshUser(), ...data.user, activeChar: this.user.activeChar };
      this.saveUser();
    }
    for (const c of CHARACTERS) {
      const x = data.characters[c.id];
      if (!x) continue;
      const st = migrateChar(c, x.state);
      st.pending = null;
      // 聲檔唔喺備份入面：而家存緊嗰啲照計，唔好變咗冇人理
      const cur = this.chars[c.id];
      st.voiceClips = [...new Set([...(st.voiceClips || []), ...(cur?.voiceClips || [])])];
      st.voiceKeep = [...new Set([...(st.voiceKeep || []), ...(cur?.voiceKeep || [])])];
      const msgs = x.messages.map((m, i) => ({ ...m, id: m.id || uid8(), n: i }));
      st.msgCount = msgs.length;
      this.chars[c.id] = st;
      this.coldOf(c.id).ids = new Set();
      this.msgs[c.id] = msgs;
      this.archive[c.id] = [];
      this.firstChunk[c.id] = 0;
      this.saveChar(c.id);
      const chunks = Math.ceil(msgs.length / CHUNK);
      for (let i = 0; i < chunks; i++) this.write(`msgs.${c.id}.${i}`, () => ({ items: msgs.slice(i * CHUNK, (i + 1) * CHUNK) }));
      for (const e of Object.values(x.journals || {})) if (e?.date && e.text) this.saveJournal(c.id, e);
    }
    await this.checkPersona();
    return Object.keys(data.characters).length;
  }

  async uploadPhoto(blob) {
    const assets = await claude.use('assets');
    if (!assets) return null;
    const a = await assets.upload(blob);
    return { assetId: a.id, url: a.url || '/_blob/' + a.id };
  }
}
