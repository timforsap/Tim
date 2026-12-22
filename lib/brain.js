// 同 Claude 傾：即時生成回覆、每日生活引擎、記憶摘要
import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { CHAR_BY_ID, VOICE_CATEGORIES } from './characters.js';
import * as db from './store.js';
import { presence } from './presence.js';
import { worldContext } from './world.js';
import { retrieve, addMemory, searchArchive, markOutdated, markFollowed } from './memory.js';
import { capGain } from './bond.js';
import { atLeast } from './unlock.js';
import { personaBlock, dynamicBlock, REPLY_SCHEMA, TICK_SCHEMA, SUMMARY_SCHEMA } from './prompt.js';
import { availableCategories, clipFor, markSent } from './voice.js';
import { buildImagePrompt, generatePhoto, imageGenEnabled, hasRef } from './photos.js';
import { hkNow } from './time.js';
import { leaveOnReadAllowed, maxBubbles, advanceLowPoint, occasionNotes } from './extras.js';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
const REPLY_EFFORT = process.env.REPLY_EFFORT || 'medium';
const WINDOW = 72; // 每個回覆睇到最近 72 個泡泡
const MEMORY_BUDGET = 48;
const SUMMARY_EVERY = 24;

const client = new Anthropic();

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : lo));
const rand = (a, b) => a + Math.random() * (b - a);

async function callJSON({ system, messages, schema, effort, maxTokens = 16000 }) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages,
    output_config: { effort, format: { type: 'json_schema', schema } },
  });
  if (res.stop_reason === 'refusal') return null;
  if (res.stop_reason === 'max_tokens') throw new Error('response truncated (max_tokens)');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text);
}

// ── 對話歷史轉做 API messages ─────────────────────────────
function describeCharBubble(m) {
  if (m.type === 'photo') return `[你 send 咗張相：${m.photo?.scene || ''}]${m.text ? ` ${m.text}` : ''}`;
  if (m.type === 'voice') return `[你 send 咗段語音（${m.voiceCategory}）：「${m.text}」]`;
  if (m.type === 'sticker') return `[貼圖 ${m.text}]`;
  return m.text;
}

function toApiMessages(msgs, imageBudget = 3) {
  const out = [];
  const photoIdx = msgs.map((m, i) => (m.role === 'user' && m.type === 'photo' ? i : -1)).filter((i) => i >= 0).slice(-imageBudget);
  const byId = Object.fromEntries(msgs.map((m) => [m.id, m]));
  msgs.forEach((m, i) => {
    const role = m.role === 'user' ? 'user' : 'assistant';
    const blocks = [];
    const quote = m.quoteId && byId[m.quoteId] ? `[引用「${(byId[m.quoteId].text || '相片').slice(0, 40)}」] ` : '';
    if (m.role === 'user' && m.type === 'photo') {
      if (photoIdx.includes(i) && m.file) {
        try {
          const data = fs.readFileSync(path.join(db.UPLOAD_DIR, m.file)).toString('base64');
          blocks.push({ type: 'image', source: { type: 'base64', media_type: m.mime || 'image/jpeg', data } });
        } catch {
          /* 檔案唔見咗就用描述 */
        }
      }
      blocks.push({ type: 'text', text: `${quote}[用戶 send 咗張相${m.photoDesc ? `：${m.photoDesc}` : ''}]${m.text ? ` ${m.text}` : ''}` });
    } else {
      const t = m.role === 'user' ? m.text : describeCharBubble(m);
      if (!t) return;
      blocks.push({ type: 'text', text: quote + t });
    }
    if (m.reactions?.length) blocks.push({ type: 'text', text: `[reaction: ${m.reactions.map((r) => `${r.by === 'user' ? '用戶' : '你'}${r.emoji}`).join(' ')}]` });
    const last = out[out.length - 1];
    if (last && last.role === role) last.content.push(...blocks);
    else out.push({ role, content: blocks });
  });
  if (!out.length || out[0].role !== 'user') out.unshift({ role: 'user', content: [{ type: 'text', text: '（對話開始）' }] });
  return out;
}

// ── 回覆 ─────────────────────────────────────────────
export async function generateReply(charId, mode, extra = {}) {
  const c = CHAR_BY_ID[charId];
  const s = db.get();
  const st = s.characters[charId];
  const pres = presence(c, st);
  const msgs = st.messages.slice(-WINDOW);
  const lastUser = [...st.messages].reverse().find((m) => m.role === 'user');
  const prevTs = st.messages.length > 1 ? st.messages[st.messages.length - 2].ts : null;
  const gapMs = mode === 'proactive' ? Date.now() - st.messages[st.messages.length - 1].ts : prevTs ? Date.now() - prevTs : null;
  const recentText = msgs.slice(-12).map((m) => m.text || m.photoDesc || '').join(' ');
  const memories = retrieve(st, recentText, MEMORY_BUDGET, { focus: msgs.filter((m) => m.role === 'user').slice(-2).map((m) => m.text || '').join(' ') });
  let voiceAvailable = availableCategories(c, st);
  const askedVoice = mode !== 'proactive' && lastUser && /語音|语音|voice|錄音|录音|把聲|聲音|声音|음성|ボイス/i.test(lastUser.text || '');
  if (askedVoice && c.voice && st.settings.voice && !voiceAvailable.length) voiceAvailable = [...VOICE_CATEGORIES];

  const allowLeave = leaveOnReadAllowed(c, st, s.user, mode, msgs);
  const archive = mode === 'proactive' ? [] : searchArchive(st.messages, msgs.filter((m) => m.role === 'user').slice(-2).map((m) => m.text || '').join(' '), { window: WINDOW });
  const system = [
    { type: 'text', text: personaBlock(c), cache_control: { type: 'ephemeral' } },
    { type: 'text', text: dynamicBlock({ c, st, user: s.user, pres, world: await worldContext(), memories, voiceAvailable, mode, gapMs, recent: msgs, seed: extra.seed, allowLeave, archive }) },
  ];
  const messages = toApiMessages(msgs);
  if (messages[messages.length - 1].role !== 'user') {
    messages.push({ role: 'user', content: [{ type: 'text', text: mode === 'followup' ? '（系統提示，唔係用戶講嘅：你之前已讀未覆，而家返嚟講。）' : '（系統提示，唔係用戶講嘅：而家冇新訊息，輪到你主動。）' }] });
  }

  const start = Date.now();
  const out = await callJSON({ system, messages, schema: REPLY_SCHEMA, effort: REPLY_EFFORT });
  if (!out) return { bubbles: 0 };
  return applyReply(c, st, out, { mode, lastUser, voiceAvailable, start, allowLeave, msgs });
}

function applyReply(c, st, out, { mode, lastUser, voiceAvailable, start, allowLeave, msgs }) {
  const now = Date.now();
  const leave = allowLeave && out.left_on_read === true;
  // 生成時間當係「諗緊」嘅一部分：已讀時間 = 開始 + 延遲，但唔早過而家
  const readAt = mode === 'proactive' ? now : Math.max(now, start + clamp(out.read_delay_seconds, 1, 120) * 1000);
  const readDelay = readAt - now;

  // 已讀回條
  if (mode !== 'proactive') {
    for (const m of st.messages) if (m.role === 'user' && !m.readAt) { m.readAt = now + readDelay; m.u = now + readDelay; }
  }
  if (lastUser && out.reaction && mode !== 'proactive') {
    lastUser.reactions = [...(lastUser.reactions || []).filter((r) => r.by !== 'char'), { by: 'char', emoji: out.reaction.slice(0, 4) }];
    lastUser.u = now + readDelay;
  }
  if (lastUser && out.user_photo_description && lastUser.type === 'photo' && !lastUser.photoDesc) lastUser.photoDesc = out.user_photo_description;

  // 泡泡時間：打字速度不一、間隔唔規律
  let t = now + readDelay;
  let count = 0;
  const photoJobs = [];
  for (const b of leave ? [] : out.bubbles.slice(0, maxBubbles(msgs, mode, c))) {
    const text = String(b.text || '').trim();
    let kind = b.kind;
    let typing;
    const msg = { id: db.id(), role: 'char', type: 'text', text, reactions: [] };
    if (kind === 'photo') {
      if (b.photo_flirty && !atLeast(st, c.photoStyle.flirtyMinAffinity)) continue; // server-side 封鎖
      msg.type = 'photo';
      msg.photo = { scene: b.photo_scene, showsFace: !!b.photo_shows_face, flirty: !!b.photo_flirty, url: null, status: imageGenEnabled() ? 'generating' : 'described' };
      typing = { kind: 'photo', ms: imageGenEnabled() ? rand(30000, 75000) : rand(15000, 45000) }; // 扮影緊（真生圖要大約半分鐘至一分鐘）
      photoJobs.push(msg);
    } else if (kind === 'voice') {
      const cat = b.voice_category;
      if (!c.voice || !st.settings.voice || !voiceAvailable.includes(cat)) {
        if (!text) continue;
        kind = 'text'; // 冷卻中：當文字
        typing = { kind: 'typing', ms: typingMs(text) };
      } else {
        const clip = clipFor(c.id, cat);
        msg.type = 'voice';
        msg.voiceCategory = cat;
        msg.text = clip?.text || c.voice.lines[cat];
        msg.voice = { url: clip?.url || null, duration: clip?.duration || null };
        markSent(st, cat, now);
        voiceAvailable = voiceAvailable.filter((x) => x !== cat);
        typing = { kind: 'voice', ms: rand(6000, 12000) }; // 錄緊音
      }
    } else if (kind === 'sticker') {
      msg.type = 'sticker';
      typing = { kind: 'typing', ms: rand(800, 2000) };
    } else {
      if (!text) continue;
      typing = { kind: 'typing', ms: typingMs(text) };
    }
    if (b.quote_last_user && lastUser && mode !== 'proactive') msg.quoteId = lastUser.id;
    const gap = count === 0 ? 0 : rand(500, 4000);
    msg.typingFrom = t + gap;
    msg.typingKind = typing.kind;
    msg.deliverAt = t + gap + typing.ms;
    msg.ts = msg.deliverAt;
    msg.u = msg.deliverAt;
    t = msg.deliverAt;
    st.messages.push(msg);
    count++;
  }

  // 心情、親密度、記憶、故事線
  st.mood = { label: out.mood.label || st.mood.label, intensity: clamp(out.mood.intensity, 0, 10), cause: out.mood.cause || '', grievance: out.mood.grievance || '', updated: now };
  st.affinity = clamp(st.affinity + capGain(st, 'aff', clamp(out.affinity_delta, -3, 3)), 0, 100);
  for (const m of out.new_memories || []) addMemory(st, { ...m, importance: clamp(m.importance, 1, 5) }, db.id);
  markOutdated(st, out.outdated_memory_ids || []);
  markFollowed(st, out.followed_up_ids || []);
  for (const n of out.thread_notes || []) {
    const th = st.life.threads.find((x) => x.status === 'active' && (x.title === n.thread_title || n.thread_title.includes(x.title) || x.title.includes(n.thread_title)));
    if (!th) continue;
    if (n.note) th.log.push(n.note);
    if (n.user_advice) th.userAdvice.push(n.user_advice);
  }
  const si = out.revealed_secret_index;
  if (Number.isInteger(si) && si >= 0 && si < c.inner.secrets.length && !st.revealedSecrets.includes(si) && atLeast(st, c.inner.secrets[si].minAffinity)) {
    st.revealedSecrets.push(si);
  }
  if (out.inside_joke) st.insideJokes.push(out.inside_joke);
  if (mode === 'proactive') st.lastProactiveAt = now;
  if (leave) {
    // 已讀不回：隔一陣先返嚟講
    st.leftOnRead = { at: now + readDelay, reason: String(out.left_on_read_reason || ''), resolved: false };
    st.pending = { mode: 'followup', dueAt: now + readDelay + clamp(out.followup_minutes, 45, 480) * 60000, attempts: 0 };
  } else if (count && st.leftOnRead && !st.leftOnRead.resolved) st.leftOnRead.resolved = true;
  db.save();

  // 相片喺背景生成（佢「影緊」期間）
  for (const msg of photoJobs) {
    const photo = { scene: msg.photo.scene, showsFace: msg.photo.showsFace, flirty: msg.photo.flirty };
    msg.photo.prompt = buildImagePrompt(c, photo, { withRef: hasRef(c.id) && photo.showsFace }).prompt;
    if (!imageGenEnabled()) continue;
    generatePhoto(c, photo, msg.id)
      .then((url) => {
        msg.photo.url = url;
        msg.photo.status = 'ready';
      })
      .catch((e) => {
        console.error('[photo]', e.message);
        msg.photo.status = 'described';
      })
      .finally(() => {
        msg.u = Math.max(Date.now(), msg.deliverAt);
        db.save();
      });
  }
  return { bubbles: count };
}

function typingMs(text) {
  const cps = rand(4, 9); // 每秒字數
  return clamp((text.length / cps) * 1000, 900, 14000);
}

// ── 每日生活引擎：當日狀態、故事線推進、日記 ─────────────────
export async function lifeTick(charId) {
  const c = CHAR_BY_ID[charId];
  const s = db.get();
  const st = s.characters[charId];
  const hk = hkNow();
  const active = st.life.threads.filter((t) => t.status === 'active');
  const recent = st.messages.slice(-30).map((m) => `${m.role === 'user' ? '用戶' : c.name}：${m.text || m.photoDesc || ''}`).join('\n');
  const low = advanceLowPoint(c, st, hk);
  if (low?.ended) addMemory(st, { text: `我早排「${low.ended.title}」，而家好返`, category: 'my_life', importance: 3 }, db.id);
  if (low?.started) addMemory(st, { text: `我開始「${low.started.title}」：${low.started.desc}`, category: 'my_life', importance: 3 }, db.id);
  const occ = occasionNotes(c, st, s.user, hk);
  const prompt = `今日係 ${hk.date}（星期${'日一二三四五六'[hk.dow]}）。由上次（${st.life.lastTick ? new Date(st.life.lastTick).toISOString().slice(0, 10) : '開始'}）到而家，真實時間過咗，你嘅生活繼續行。
請生成：今日計劃、精力、2–3 件今日小事（可以涉及你圈子嘅人）、會影響你得唔得閒嘅安排、每條故事線嘅推進（小步、合理；用戶俾過嘅建議要影響結果；張力高嘅線先可能完結）、如有完結就開一條新嘅（保持 3 條）、今日心情、同埋一篇私人日記（第一身，會提到用戶如果你哋有傾過）。

故事線：
${active.map((t) => `- 「${t.title}」進度 ${t.progress}/10 張力 ${t.tension}/10：${t.log.slice(-4).join(' → ')}${t.userAdvice.length ? `｜用戶建議：${t.userAdvice.slice(-3).join('；')}` : ''}`).join('\n')}

上次心情：${st.mood.label}（${st.mood.cause}）
${low ? `\n你嘅狀態：${low.text}\n` : ''}${occ ? `\n${occ}\n` : ''}
你同用戶最近傾過（節錄）：
${recent || '（冇）'}`;

  const out = await callJSON({
    system: [{ type: 'text', text: personaBlock(c), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: prompt }],
    schema: TICK_SCHEMA,
    effort: 'low',
  });
  if (!out) return;
  st.life.today = {
    date: hk.date,
    plan: out.plan,
    energy: clamp(out.energy, 0, 10),
    events: out.events.slice(0, 4),
    overrides: out.overrides.filter((o) => o.to > o.from).slice(0, 3),
  };
  for (const u of out.threads) {
    const th = active.find((t) => t.title === u.title || u.title.includes(t.title) || t.title.includes(u.title));
    if (!th) continue;
    th.progress = clamp(u.progress, 0, 10);
    th.tension = clamp(u.tension, 0, 10);
    if (u.update) th.log.push(u.update);
    if (u.status === 'resolved') {
      th.status = 'resolved';
      th.outcome = u.outcome || u.update;
      st.life.resolved.push({ title: th.title, outcome: th.outcome, date: hk.date });
      addMemory(st, { text: `我嘅「${th.title}」完結咗：${th.outcome}`, category: 'my_life', importance: 4 }, db.id);
    }
  }
  if (out.new_thread?.title && st.life.threads.filter((t) => t.status === 'active').length < 3) {
    st.life.threads.push({ id: db.id(), title: out.new_thread.title, status: 'active', progress: 0, tension: 4, log: [out.new_thread.setup], userAdvice: [] });
  }
  st.life.threads = st.life.threads.filter((t) => t.status === 'active').concat(st.life.threads.filter((t) => t.status !== 'active').slice(-6));
  if (out.diary) st.life.diary.push({ date: hk.date, text: out.diary });
  st.mood = { ...st.mood, label: out.mood_label || st.mood.label, intensity: clamp(out.mood_intensity, 0, 10), cause: out.mood_cause || '', updated: Date.now() };
  st.life.lastTick = Date.now();
  db.save();
}

// ── 六格結構化摘要：增量 merge ─────────────────────────────
export async function maybeSummarize(charId) {
  const c = CHAR_BY_ID[charId];
  const st = db.get().characters[charId];
  const delivered = st.messages.filter((m) => (m.deliverAt || m.ts) <= Date.now());
  if (delivered.length - st.summarizedUpTo < SUMMARY_EVERY) return;
  const chunk = delivered.slice(st.summarizedUpTo).map((m) => `${m.role === 'user' ? '用戶' : c.name}：${m.role === 'user' ? (m.text || '') + (m.photoDesc ? `[相：${m.photoDesc}]` : '') : describeCharBubble(m)}`).join('\n');
  const prompt = `以下係你（${c.name}）同用戶之前嘅摘要，同埋之後新嘅對話。請將新內容 merge 入六格摘要：保留舊嘅重要嘢、更新改變咗嘅、刪走過時嘅（例如已完成嘅承諾），每格最多 600 字，用第一身（「我」= ${c.name}，「佢」= 用戶）。
六格：aboutUser（關於佢）、us（我哋之間）、promises（承諾同計劃）、recentLife（最近生活）、myself（我自己嘅事）、photoMemories（相片回憶：雙方 send 過咩相）。

舊摘要：
${JSON.stringify(st.summary, null, 1)}

新對話：
${chunk}`;
  const upTo = delivered.length;
  const out = await callJSON({
    system: [{ type: 'text', text: personaBlock(c), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: prompt }],
    schema: SUMMARY_SCHEMA,
    effort: 'low',
  });
  if (!out) return;
  st.summary = out;
  st.summarizedUpTo = upTo;
  db.save();
}
