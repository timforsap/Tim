import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { CHARACTERS, CHAR_BY_ID, stageFor } from './lib/characters.js';
import { atLeast, unlockCfg } from './lib/unlock.js';
import * as db from './lib/store.js';
import { presence, STATUS_LABEL } from './lib/presence.js';
import { generateReply, lifeTick, maybeSummarize } from './lib/brain.js';
import { VOICE_DIR } from './lib/voice.js';
import { imageGenEnabled, hasRef, generateRefCandidates, listRefCandidates, pickRef, REF_DIR } from './lib/photos.js';
import { hkNow } from './lib/time.js';
import { dueSpecial, markSpecialDone, ritualSummary, expireStatus, detectStatusHint, FEEDBACK_REASONS } from './lib/extras.js';

unlockCfg.byStage = false;

db.load();
const app = express();
app.use(express.json({ limit: '60mb' }));
app.use(express.static('public'));
app.use('/media/photos', express.static(db.PHOTO_DIR));
app.use('/media/uploads', express.static(db.UPLOAD_DIR));
app.use('/media/voice', express.static(VOICE_DIR));
app.use('/media/refs', express.static(REF_DIR));

const rand = (a, b) => a + Math.random() * (b - a);
let lastError = null;

function charOr404(req, res) {
  const c = CHAR_BY_ID[req.params.id];
  if (!c) res.status(404).json({ error: 'no such character' });
  return c;
}

function unreadCount(st) {
  const now = Date.now();
  return st.messages.filter((m) => m.role === 'char' && m.deliverAt <= now && m.deliverAt > st.lastSeenAt).length;
}

function typingState(st) {
  const now = Date.now();
  const m = st.messages.find((x) => x.role === 'char' && x.typingFrom && x.typingFrom <= now && x.deliverAt > now);
  return m ? m.typingKind : null;
}

function publicMessage(m) {
  const { typingFrom, typingKind, ...rest } = m;
  if (rest.photo) rest.photo = { ...rest.photo, prompt: undefined };
  return rest;
}

// ── 狀態 ────────────────────────────────────────────
app.get('/api/state', (req, res) => {
  const s = db.get();
  if (expireStatus(s.user)) db.save();
  res.json({
    now: Date.now(),
    user: s.user,
    activeChar: s.activeChar,
    imageGen: imageGenEnabled(),
    refsEnabled: !!process.env.WAVESPEED_API_KEY,
    lastError,
    characters: CHARACTERS.map((c) => {
      const st = s.characters[c.id];
      const p = presence(c, st);
      const last = [...st.messages].reverse().find((m) => m.deliverAt <= Date.now());
      return {
        id: c.id,
        name: c.name,
        fullName: c.fullName,
        age: c.age,
        color: c.color,
        tagline: c.tagline,
        langLabel: c.langLabel,
        hasVoice: !!c.voice,
        settings: st.settings,
        presence: { status: p.status, label: STATUS_LABEL[p.status], activity: p.activity },
        unread: unreadCount(st),
        typing: typingState(st),
        affinity: st.affinity,
        stage: stageFor(st.affinity).label,
        mood: st.mood.label,
        lastPreview: last ? (last.type === 'photo' ? '📷 相片' : last.type === 'voice' ? '🎤 語音' : last.text?.slice(0, 30)) : '',
        lastTs: last?.deliverAt || 0,
      };
    }),
  });
});

app.get('/api/chat/:id', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const s = db.get();
  const st = s.characters[c.id];
  const since = Number(req.query.since || 0);
  const now = Date.now();
  const msgs = st.messages.filter((m) => m.deliverAt <= now && Math.max(m.deliverAt, Math.min(m.u || 0, now)) > since);
  // 延遲生效嘅已讀／reaction：u 喺將來就未俾 client 睇到
  const visible = msgs.map((m) => {
    const pm = publicMessage(m);
    if (pm.readAt && pm.readAt > now) delete pm.readAt;
    if (pm.reactions && m.role === 'user' && (m.u || 0) > now) pm.reactions = pm.reactions.filter((r) => r.by !== 'char');
    return pm;
  });
  const limit = since ? visible : visible.slice(-200);
  const p = presence(c, st);
  // 搵下一個仲未生效嘅更新時間，等 client 知幾時再拎
  res.json({ now, messages: limit, typing: typingState(st), presence: { status: p.status, label: STATUS_LABEL[p.status], activity: p.activity } });
});

app.get('/api/chat/:id/history', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const st = db.get().characters[c.id];
  const before = Number(req.query.before || Infinity);
  const msgs = st.messages.filter((m) => m.deliverAt <= Date.now() && m.deliverAt < before).slice(-100).map(publicMessage);
  res.json({ messages: msgs });
});

// ── 送訊息 ───────────────────────────────────────────
app.post('/api/chat/:id/send', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const s = db.get();
  const st = s.characters[c.id];
  const now = Date.now();
  const { text = '', quoteId = null, image = null } = req.body || {};
  if (!String(text).trim() && !image) return res.status(400).json({ error: 'empty' });
  const msg = { id: db.id(), role: 'user', type: 'text', text: String(text).slice(0, 4000), ts: now, deliverAt: now, u: now, reactions: [] };
  if (quoteId) msg.quoteId = quoteId;
  if (image) {
    const m = /^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/.exec(image);
    if (!m) return res.status(400).json({ error: 'bad image' });
    const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
    const file = `${c.id}-${msg.id}.${ext}`;
    fs.writeFileSync(path.join(db.UPLOAD_DIR, file), Buffer.from(m[3], 'base64'));
    Object.assign(msg, { type: 'photo', file, mime: m[1], url: `/media/uploads/${file}` });
  }
  st.messages.push(msg);
  const hint = detectStatusHint(msg.text, now);
  if (hint) st.userHint = hint; // 只有呢個角色知道
  schedulePending(c, st, now);
  db.save();
  res.json({ message: msg });
});

function schedulePending(c, st, now) {
  const p = presence(c, st);
  let next;
  if (p.status === 'online') next = { mode: 'reply', dueAt: now + rand(1500, 5000) };
  else if (p.status === 'busy') {
    next = Math.random() < (c.busyReplyChance ?? 0.25) ? { mode: 'reply', dueAt: now + rand(20000, 180000) } : { mode: 'wake', dueAt: now + rand(8, 40) * 60000 };
  } else next = { mode: 'wake', dueAt: null }; // 瞓醒先睇
  if (!st.pending || st.pending.mode === 'followup') st.pending = { ...next, attempts: 0 }; // 用戶再 send：已讀不回嘅跟進改為正常覆
  else if (st.pending.dueAt == null || (next.dueAt != null && next.dueAt < st.pending.dueAt)) st.pending = { ...st.pending, ...next };
}

app.post('/api/chat/:id/seen', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const s = db.get();
  s.characters[c.id].lastSeenAt = Date.now();
  s.activeChar = c.id;
  db.save();
  res.json({ ok: true });
});

app.post('/api/chat/:id/react', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const st = db.get().characters[c.id];
  const m = st.messages.find((x) => x.id === req.body.messageId);
  if (!m) return res.status(404).json({ error: 'no message' });
  const emoji = String(req.body.emoji || '').slice(0, 4);
  m.reactions = (m.reactions || []).filter((r) => r.by !== 'user');
  if (emoji) m.reactions.push({ by: 'user', emoji });
  m.u = Date.now();
  db.save();
  res.json({ ok: true });
});

// ── 記憶頁 ───────────────────────────────────────────
app.get('/api/chat/:id/memory', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const st = db.get().characters[c.id];
  res.json({ summary: st.summary, memories: [...st.memories].sort((a, b) => (b.updated || b.ts) - (a.updated || a.ts)), insideJokes: st.insideJokes });
});

app.put('/api/chat/:id/summary', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const st = db.get().characters[c.id];
  for (const k of Object.keys(st.summary)) if (typeof req.body[k] === 'string') st.summary[k] = req.body[k].slice(0, 2000);
  db.save();
  res.json({ ok: true });
});

app.put('/api/chat/:id/memories/:mid', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const m = db.get().characters[c.id].memories.find((x) => x.id === req.params.mid);
  if (!m) return res.status(404).json({ error: 'no memory' });
  if (typeof req.body.text === 'string') m.text = req.body.text.slice(0, 500);
  if (Number.isInteger(req.body.importance)) m.importance = Math.max(1, Math.min(5, req.body.importance));
  if (typeof req.body.pinned === 'boolean') m.pinned = req.body.pinned;
  if (typeof req.body.outdated === 'boolean') m.outdated = req.body.outdated;
  m.updated = Date.now();
  db.save();
  res.json({ ok: true });
});

app.delete('/api/chat/:id/memories/:mid', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const st = db.get().characters[c.id];
  st.memories = st.memories.filter((x) => x.id !== req.params.mid);
  db.save();
  res.json({ ok: true });
});

// ── 相簿＋佢嘅生活 ────────────────────────────────────
app.get('/api/chat/:id/album', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const st = db.get().characters[c.id];
  const now = Date.now();
  const photos = st.messages.filter((m) => m.type === 'photo' && m.deliverAt <= now).map(publicMessage).reverse();
  const diaryUnlocked = atLeast(st, 60);
  res.json({
    photos,
    life: {
      circle: st.life.circle,
      threads: st.life.threads,
      resolved: st.life.resolved.slice(-10).reverse(),
      today: st.life.today,
      diaryUnlocked,
      diary: diaryUnlocked ? st.life.diary.slice(-14).reverse() : [],
      revealedSecrets: st.revealedSecrets.map((i) => c.inner.secrets[i]?.text).filter(Boolean),
      insideJokes: st.insideJokes.slice(-10),
      rituals: ritualSummary(c, st, st.messages.slice(-200)),
      lowPoint: st.lowPoint,
    },
  });
});

// ── 「唔似佢」反饋 ─────────────────────────────────────
app.post('/api/chat/:id/feedback', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const st = db.get().characters[c.id];
  const m = st.messages.find((x) => x.id === req.body.messageId && x.role === 'char');
  if (!m) return res.status(404).json({ error: 'no message' });
  st.feedback ||= [];
  st.feedback = st.feedback.filter((f) => f.messageId !== m.id);
  if (req.body.reason && FEEDBACK_REASONS[req.body.reason]) {
    st.feedback.push({ messageId: m.id, text: m.text || m.photo?.scene || '', reason: req.body.reason, note: String(req.body.note || '').slice(0, 120), ts: Date.now() });
    st.feedback = st.feedback.slice(-30);
    m.fb = req.body.reason;
  } else delete m.fb;
  m.u = Date.now();
  db.save();
  res.json({ ok: true });
});

// ── 定妝照 ───────────────────────────────────────────
app.get('/api/chat/:id/refs', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  res.json({ current: hasRef(c.id) ? `/media/refs/${c.id}.jpg?t=${Date.now()}` : null, candidates: listRefCandidates(c.id).map((f) => ({ file: f, url: `/media/refs/candidates/${f}` })) });
});

app.post('/api/chat/:id/refs/generate', async (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  try {
    const files = await generateRefCandidates(c, Math.max(1, Math.min(4, Number(req.body?.n) || 1)));
    res.json({ files });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/chat/:id/refs/pick', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  try {
    pickRef(c.id, String(req.body?.file || ''));
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ── 備份 ─────────────────────────────────────────────
app.get('/api/export', (req, res) => {
  const name = `pengyou-backup-${hkNow().date}.json`;
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.json(db.exportPortable());
});

app.post('/api/import', (req, res) => {
  try {
    const n = db.importPortable(req.body);
    res.json({ ok: true, characters: n });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ── 設定 ─────────────────────────────────────────────
app.put('/api/chat/:id/settings', (req, res) => {
  const c = charOr404(req, res);
  if (!c) return;
  const st = db.get().characters[c.id];
  const b = req.body || {};
  if (typeof b.displayName === 'string' && b.displayName.trim()) st.settings.displayName = b.displayName.trim().slice(0, 20);
  if (typeof b.callUser === 'string') st.settings.callUser = b.callUser.trim().slice(0, 20);
  if (typeof b.realism === 'boolean') st.settings.realism = b.realism;
  if (typeof b.spicy === 'boolean') st.settings.spicy = b.spicy;
  if (typeof b.voice === 'boolean' && c.voice) st.settings.voice = b.voice;
  if (b.traits) for (const k of Object.keys(st.settings.traits)) if (Number.isInteger(b.traits[k])) st.settings.traits[k] = Math.max(1, Math.min(5, b.traits[k]));
  db.save();
  res.json({ settings: st.settings });
});

app.put('/api/user', (req, res) => {
  const s = db.get();
  const b = req.body || {};
  if (typeof b.name === 'string' && b.name.trim()) s.user.name = b.name.trim().slice(0, 30);
  if (typeof b.job === 'string') s.user.job = b.job.slice(0, 200);
  if (typeof b.birthday === 'string') s.user.birthday = b.birthday.slice(0, 20);
  if (['normal', 'meeting', 'ot', 'oncall', 'off', 'sick'].includes(b.status)) {
    s.user.status = b.status;
    s.user.statusSince = Date.now();
  }
  db.save();
  res.json({ user: s.user });
});

// ── 背景 worker：處理待覆、瞓醒、主動訊息、每日生活 ─────────────
const inflight = new Set();

async function run(key, fn) {
  if (inflight.has(key)) return;
  inflight.add(key);
  try {
    await fn();
    lastError = null;
  } catch (e) {
    console.error(`[${key}]`, e);
    lastError = e instanceof Anthropic.AuthenticationError ? '未設定或者無效嘅 Anthropic API key（ANTHROPIC_API_KEY）' : e.message;
    throw e;
  } finally {
    inflight.delete(key);
  }
}

function proactiveDue(c, st, p, now) {
  if (p.status === 'asleep') return false;
  if (p.status === 'busy' && Math.random() > 0.15) return false;
  const last = st.messages[st.messages.length - 1];
  if (!last || now - Math.max(last.ts, last.deliverAt || 0) < 90 * 60000) return false; // 啱啱先傾過
  const initiative = st.settings.traits.initiative || 3;
  const minGap = (7 - initiative) * 3600000 * 0.9; // 主動度 3 ≈ 3.6 小時
  if (now - st.lastProactiveAt < minGap) return false;
  const today = hkNow().date;
  const todayCount = st.messages.filter((m) => m.proactive && hkNow(m.ts).date === today).length;
  if (todayCount >= 4) return false;
  // 一個角色唔會連住 send 兩次無回應嘅主動訊息
  const lastUser = [...st.messages].reverse().find((m) => m.role === 'user');
  const lastProactive = [...st.messages].reverse().find((m) => m.proactive);
  if (lastProactive && (!lastUser || lastUser.ts < lastProactive.ts) && now - lastProactive.ts < 20 * 3600000) return false;
  return Math.random() < 1 / 25; // 每分鐘檢查一次，合資格之後平均 ~25 分鐘內出現
}

// 儀式、生日、紀念日：喺時段內優先過一般主動訊息
function specialDue(c, st, p, now, user) {
  if (p.status === 'asleep' || p.status === 'busy') return null;
  const last = st.messages[st.messages.length - 1];
  if (last && now - Math.max(last.ts, last.deliverAt || 0) < 20 * 60000) return null;
  const lastUser = [...st.messages].reverse().find((m) => m.role === 'user');
  const lastProactive = [...st.messages].reverse().find((m) => m.proactive);
  if (lastProactive && (!lastUser || lastUser.ts < lastProactive.ts) && now - lastProactive.ts < 6 * 3600000) return null;
  return dueSpecial(c, st, user, st.messages.slice(-120), now);
}

let tickCount = 0;
const tickFailedAt = {};
async function worker() {
  tickCount++;
  const s = db.get();
  if (expireStatus(s.user)) db.save();
  const now = Date.now();
  for (const c of CHARACTERS) {
    const st = s.characters[c.id];
    const p = presence(c, st);
    const key = `reply:${c.id}`;

    // 每日生活引擎（佢醒咗先開始新一日）
    if (p.status !== 'asleep' && st.life.today?.date !== hkNow().date && now - (tickFailedAt[c.id] || 0) > 10 * 60000) {
      run(`tick:${c.id}`, () => lifeTick(c.id)).catch(() => (tickFailedAt[c.id] = Date.now()));
    }

    if (inflight.has(key)) continue;

    if (st.pending) {
      const pend = st.pending;
      const ready = p.status !== 'asleep' && (pend.dueAt == null ? true : pend.dueAt <= now);
      if (!ready) continue;
      const mode = pend.mode;
      st.pending = null;
      const before = st.messages.length;
      run(key, () => generateReply(c.id, mode))
        .then(() => {
          for (const m of st.messages.slice(before)) if (m.role === 'char') m.proactive = false;
          return run(`sum:${c.id}`, () => maybeSummarize(c.id));
        })
        .catch(() => {
          // 失敗：一分鐘後再試，最多三次
          const attempts = (pend.attempts || 0) + 1;
          if (attempts < 3 && !st.pending) st.pending = { mode, dueAt: Date.now() + 60000, attempts };
        })
        .finally(() => db.save());
      continue;
    }

    const special = tickCount % 20 === 0 ? specialDue(c, st, p, now, s.user) : null;
    if (special || (tickCount % 20 === 0 && proactiveDue(c, st, p, now))) {
      const before = st.messages.length;
      st.lastProactiveAt = now;
      run(key, () => generateReply(c.id, 'proactive', { seed: special?.seed }))
        .then(() => markSpecialDone(st, special))
        .then(() => {
          for (const m of st.messages.slice(before)) if (m.role === 'char') m.proactive = true;
          db.save();
        })
        .catch(() => {});
    }
  }
}

setInterval(() => worker().catch((e) => console.error('[worker]', e)), 3000);

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`朋友 App 開咗：http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) console.log('提示：未見 ANTHROPIC_API_KEY；如果用 `ant auth login` 登入咗都得。');
  if (process.env.WAVESPEED_API_KEY) console.log('相片：用 WaveSpeed 生成（喺每個角色設定揀定妝照，張臉先會穩定）。');
  else if (!process.env.IMAGE_GEN_URL) console.log('提示：未設定 WAVESPEED_API_KEY 或者 IMAGE_GEN_URL，角色嘅相會以「相片描述卡」顯示。');
});
