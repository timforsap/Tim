// 單一 JSON 檔儲存。每個角色完全獨立：對話、記憶、心情、親密度、相簿、設定、生活狀態。
// 升級規則：只做 additive migration，唔改舊欄位含意，唔 reset 數據。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CHARACTERS } from './characters.js';
import { toPortable, parsePortable } from './backup.js';

export const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const FILE = path.join(DATA_DIR, 'store.json');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const PHOTO_DIR = path.join(DATA_DIR, 'photos');

const SCHEMA_VERSION = 1;

export const id = () => crypto.randomBytes(8).toString('hex');

function freshCharacter(c) {
  const now = Date.now();
  return {
    messages: [
      {
        id: id(),
        role: 'char',
        type: 'text',
        text: c.opener,
        ts: now,
        deliverAt: now,
        reactions: [],
      },
    ],
    memories: [],
    summary: {
      aboutUser: '',
      us: '',
      promises: '',
      recentLife: '',
      myself: '',
      photoMemories: '',
    },
    summarizedUpTo: 0, // 已摘要到第幾個訊息（index）
    affinity: 25,
    mood: { label: '平常', intensity: 4, cause: '', grievance: '', updated: now },
    life: {
      circle: c.circle.map((p) => ({ ...p })),
      threads: c.threads.map((t) => ({ id: id(), title: t.title, status: 'active', progress: 0, tension: 5, log: [t.setup], userAdvice: [] })),
      resolved: [],
      today: null, // { date, plan, energy, events[], outfit }
      diary: [], // { date, text }
      lastTick: 0,
    },
    revealedSecrets: [],
    insideJokes: [],
    voiceLastSent: {}, // category -> ts
    lastVoiceAt: 0,
    pending: null, // { dueAt, reason }
    generating: false,
    lastProactiveAt: now,
    lastSeenAt: now,
    metAt: now, // 開始傾偈嘅日子（紀念日用）
    rituals: {}, // 儀式 id -> { count, lastKey, lastAt }
    occasions: {}, // 生日／紀念日已做過
    lowPoint: null, // 低潮故事線
    lastLowPointEnd: null,
    leftOnRead: null,
    feedback: [], // 用戶標咗「唔似佢」
    userHint: null, // 用戶喺呢個角色度講過自己狀態 // 最近一次已讀不回
    settings: {
      displayName: c.name,
      callUser: '',
      traits: { clingy: 3, sass: 3, initiative: 3, openness: 3 },
      realism: true,
      voice: !!c.voice,
      spicy: false, // 曖昧玩笑（預設熄）
    },
  };
}

function freshStore() {
  return {
    schema: SCHEMA_VERSION,
    createdAt: Date.now(),
    user: {
      name: 'Hung',
      job: '喺中國銀行（香港）做 IT：有 OT、系統維護夜同 on-call',
      birthday: '',
      status: 'normal', // normal | ot | oncall | off | sick
      statusSince: Date.now(),
    },
    activeChar: CHARACTERS[0].id,
    characters: Object.fromEntries(CHARACTERS.map((c) => [c.id, freshCharacter(c)])),
  };
}

// additive：補返新角色／新欄位，舊數據原封不動
function migrate(s) {
  const tmpl = freshStore();
  s.user = { ...tmpl.user, ...s.user };
  for (const c of CHARACTERS) {
    if (!s.characters[c.id]) {
      s.characters[c.id] = freshCharacter(c);
      continue;
    }
    const cur = s.characters[c.id];
    const base = freshCharacter(c);
    if (cur.metAt === undefined) cur.metAt = cur.messages?.[0]?.ts || Date.now();
    for (const k of Object.keys(base)) if (cur[k] === undefined) cur[k] = base[k];
    cur.settings = { ...base.settings, ...cur.settings, traits: { ...base.settings.traits, ...(cur.settings?.traits || {}) } };
    cur.summary = { ...base.summary, ...cur.summary };
    cur.life = { ...base.life, ...cur.life };
    cur.generating = false; // 重新啟動時清走卡住嘅狀態
  }
  s.schema = SCHEMA_VERSION;
  return s;
}

let store;
export function load() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  if (fs.existsSync(FILE)) {
    store = migrate(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } else {
    store = freshStore();
  }
  saveNow();
  return store;
}

export function get() {
  return store;
}

export function saveNow() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store));
  fs.renameSync(tmp, FILE);
}

let timer = null;
export function save() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    saveNow();
  }, 300);
}

// ── 匯出／匯入 ─────────────────────────────────────────
export function exportPortable() {
  const characters = {};
  for (const [id, st] of Object.entries(store.characters)) {
    const { messages, generating, ...state } = st;
    characters[id] = { state, messages };
  }
  return toPortable({ user: store.user, characters, source: 'server' });
}

// 匯入前會將而家個檔備份做 store.json.bak-<時間>
export function importPortable(raw) {
  const data = parsePortable(raw);
  if (fs.existsSync(FILE)) fs.copyFileSync(FILE, `${FILE}.bak-${Date.now()}`);
  if (data.user) store.user = { ...store.user, ...data.user };
  delete store.user.activeChar;
  for (const [id, x] of Object.entries(data.characters)) {
    store.characters[id] = { ...x.state, messages: x.messages.map((m) => ({ ...m, id: m.id || crypto.randomBytes(8).toString('hex'), u: Date.now() })), pending: null };
  }
  store = migrate(store);
  saveNow();
  return Object.keys(data.characters).length;
}
