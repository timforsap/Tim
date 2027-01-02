// 瀏覽器版大腦：用 claude.ai 嘅 sample（你自己嘅 Claude 帳戶）即時生成回覆、每日生活、記憶摘要。
import { CHAR_BY_ID } from './lib/characters.js';
import { presence, dayPlan } from './lib/presence.js';
import { retrieve, addMemory, markRecalled, searchArchive, markOutdated, markFollowed, shortId } from './lib/memory.js';
import { STEPS, fitPrompt, SOFT_BYTES, HARD_FALLBACK } from './lib/budget.js';
import { personaBlock, dynamicBlock } from './lib/prompt.js';
import { hkNow } from './lib/time.js';
import { uid8 } from './store.js';
import { tensionNotes, tensionState } from './lib/tension.js';
import { sweetNotes } from './lib/sweet.js';
import { nearNotes } from './lib/nearby.js';
import { stealNotes, stealOn, stealState } from './lib/steal.js';
import { heartNotes } from './lib/heart.js';
import { dropLeak } from './lib/leak.js';
import { crowdNotes } from './lib/crowd.js';
import { glowNotes, glowState } from './lib/glow.js';
import { leaveOnReadAllowed, maxBubbles, advanceLowPoint, occasionNotes } from './lib/extras.js';
import { upcomingFestivals, hairOf, humanNotes, applyHumanOutput, advanceBusy, noteResolvedThread, seasonOf, HUMAN_FORMAT, ensureHuman } from './lib/human.js';
import { liveDate, togetherNotes, applyDateOutput, outfitDate, TOGETHER_FORMAT, ensureTogether } from './lib/together.js';
import { bondNotes, applyBondOutput, capGain, fadeConflict, growthInstruction, applyGrowth, BOND_FORMAT, ensureBond, STAGES as BOND_STAGES } from './lib/bond.js';
import { atLeast } from './lib/unlock.js';
import { nightNotes } from './lib/night.js';
import { seasonDue, seasonPrompt, applySeason, seasonNotes } from './lib/season.js';
import { staleDue, stalePrompt, applyStale, staleNotes, addJoke } from './lib/stale.js';
import { pingNotes, applyPing, pingsAt, PING_FORMAT } from './lib/ping.js';
import { selfieNotes } from './lib/selfie.js';
import { applyArrive, ARRIVE_FORMAT } from './lib/arrive.js';
import { curiousNotes, applyCurious, CURIOUS_FORMAT } from './lib/curious.js';
import { openNotes, applyOpen } from './lib/open.js';
import { gagNotes } from './lib/gag.js';
import { boxNotes, applyBox, fillDue, fillMsgs, fillPrompt, applyFill, BOX_FORMAT } from './lib/box.js';
import { voiceNotes, voiceMode, voiceOf, voiceLine, speakable, markVoice, VOICE_FORMAT } from './lib/say.js';
import { pastCue } from './lib/past.js';
import { newsNotes } from './lib/news.js';
import { playNotes, canonNotes, applyPlayOutput, buildCard, openCard, ensurePlay, PLAY_FORMAT } from './lib/play.js';
import { journalDaysMissing, messagesOn, normalizeJournal, relevantJournals, journalNotes, JOURNAL_FORMAT, applyPeopleUpdates, applyEventUpdates, peopleNotes, PEOPLE_FORMAT, consolidationDue, consolidationInput, applyConsolidation, CONSOLIDATE_FORMAT, ensurePeople } from './lib/journal.js';

const WINDOW = STEPS[0].window;
const SUMMARY_EVERY = 24;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(+n) ? +n : lo));
const rand = (a, b) => a + Math.random() * (b - a);
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));

const WORLD = `天氣、假期：呢個版本冇即時來源 → 唔好講任何實際溫度、天氣數字或者假期日期，最多講感覺。
球賽、賽馬、股市、娛樂新聞：除咗「啱啱睇到嘅真實消息」段落寫明嘅，其他一律冇來源 → 永遠唔好作比分、賠率、賽果、股價或者指數數字；可以講感受同習慣，但要 hedge。唔好俾貼士，唔好鼓勵賭錢或者追數。`;

let samplePromise = null;
export function getSample() {
  samplePromise ||= claude.use('sample');
  return samplePromise;
}

const fmt = (ts) => new Date(ts).toLocaleString('zh-HK', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Hong_Kong' });

function describe(m, name, byId) {
  const who = m.role === 'user' ? '用戶' : name;
  const q = m.quoteId && byId[m.quoteId] ? `［引用「${str(byId[m.quoteId].text || '相片').slice(0, 40)}」］` : '';
  let body;
  if (m.type === 'photo' && m.role === 'user') body = `［send 咗張相${m.photoDesc ? `：${m.photoDesc}` : ''}］${m.text ? ' ' + m.text : ''}`;
  else if (m.type === 'photo') body = `［send 咗張相：${m.photo?.scene || ''}］${m.text ? ' ' + m.text : ''}`;
  else if (m.type === 'voice') body = voiceLine(m);
  else if (m.type === 'video') body = `［send 咗條片，片入面：${m.text}］`;
  else if (m.type === 'sticker') body = `［貼圖 ${m.text}］`;
  else if (m.type === 'letter') body = `［時間膠囊信：${str(m.text).slice(0, 200)}］`;
  else if (m.type === 'card') { const k = m.card || {}; const o = k.options?.find((x) => x.id === k.picked)?.label || k.own; body = `［等佢揀：${m.text}（${(k.options || []).map((x) => x.label).join('／')}）${o ? `→ 用戶揀咗「${o}」${k.answer ? (k.picked === k.answer ? '，啱' : '，錯') : ''}` : '→ 未揀'}］`; }
  else body = m.role === 'char' ? dropLeak(m.text) || '…' : m.text; // 唔好俾佢睇返自己講過嗰句，越講越慣
  const r = m.reactions?.length ? ` ［reaction：${m.reactions.map((x) => (x.by === 'user' ? '用戶' : name) + x.emoji).join(' ')}］` : '';
  return `[${fmt(m.ts)}] ${who}：${q}${body}${r}`;
}

const TOGETHER = TOGETHER_FORMAT + '\n  ' + HUMAN_FORMAT;
const REPLY_FORMAT = `淨係回覆一個 JSON object，冇其他文字。格式：
{
  "left_on_read": false（只有動態段落寫咗「已讀不回（今次可選）」先可以 true，true 時 bubbles 要係 []）,
  "followup_minutes": 0（left_on_read 時填 60–480）,
  "left_on_read_reason": "",
  "read_delay_seconds": 整數 2–90（睇到之後幾耐先開始打字）,
  "reaction": "對用戶最後一個訊息加嘅 emoji，大部分時候留空字串",
  "bubbles": [
    {"kind": "text|photo|sticker|voice", "text": "訊息；photo 就係 caption；sticker 係一兩個 emoji；voice（「語音」段落寫明可以先用）就係你開口講嘅說話",
     "quote_last_user": false, "photo_scene": "photo 先填：相入面有咩", "photo_shows_face": false, "photo_flirty": false, "photo_couple": false（拍緊拖先可以）, "photo_by_user": false（只有約會時「用戶幫你影嘅相」先 true）,
     ${VOICE_FORMAT}}
  ],
  ${TOGETHER}
  ${PEOPLE_FORMAT}
  ${BOND_FORMAT}
  ${PLAY_FORMAT}
  ${PING_FORMAT}
  ${BOX_FORMAT}
  "mood": {"label": "心情", "intensity": 0–10, "cause": "原因", "grievance": "對用戶嘅心結，冇就空字串"},
  "affinity_delta": -3 至 3,
  "new_memories": [{"text": "...", "category": "user_fact|preference|event|promise|us|inside_joke|my_life", "importance": 1–5, "keywords": "關鍵字 同義詞", "cues": "講到咩應該諗起", "feeling": "當時感受或者空", "source": "said|guess|", "core": false, "replaces": "取代嘅舊記憶 #編號或者空", "follow_up_date": "YYYY-MM-DD 或者空"}],
  "recalled_ids": ["今次你真係講起咗嘅記憶 #編號"],
  "outdated_memory_ids": ["已經唔再啱嘅舊記憶 #編號"],
  "followed_up_ids": ["今次跟進咗嘅記憶 #編號"],
  "thread_notes": [{"thread_title": "故事線名", "note": "新發展", "user_advice": "用戶俾嘅意見，冇就空"}],
  "revealed_secret_index": -1（今次講咗，或者對話紀錄見到你其實已經講過嗰個未填嘅秘密，就填編號）,
  "opened_up": "你今次講咗自己咩小心事，一句；冇就空",
  ${CURIOUS_FORMAT}
  ${ARRIVE_FORMAT}
  "inside_joke": "",
  "user_photo_description": "如果用戶最新訊息係相，客觀描述相入面有咩；否則空"
}`;

export async function generateReply(store, charId, mode, images, extra = {}) {
  const sample = await getSample();
  if (!sample) throw { code: 'not_granted' };
  const c = CHAR_BY_ID[charId];
  const st = store.chars[charId];
  const all = store.msgs[charId];
  const byId = Object.fromEntries(all.map((m) => [m.id, m]));
  const pres = presence(c, st);
  const lastUser = [...all].reverse().find((m) => m.role === 'user');
  const lastAny = all[all.length - 1];
  const prev = all.length > 1 ? all[all.length - 2] : null;
  const gapMs = mode === 'proactive' ? Date.now() - (lastAny?.ts || Date.now()) : prev ? Date.now() - prev.ts : null;
  const recentFull = all.slice(-WINDOW);
  const allowLeave = !pingsAt(st).length && leaveOnReadAllowed(c, st, store.user, mode, recentFull);
  fadeConflict(ensureBond(st), store.user);
  const today = hkNow().date;
  const userQuery = recentFull.filter((m) => m.role === 'user').slice(-3).map((m) => m.text || '').join(' ');
  const journals = relevantJournals(store.journalsFor(charId), userQuery, today);
  const bs = BOND_STAGES[st.stage] || BOND_STAGES.new;
  const stageOverride = { label: bs.label, rank: bs.rank, guide: '詳細睇下面「你哋嘅關係」' };
  const card = openCard(ensurePlay(st), all);
  const usedNote = st.choiceNote;
  const limits = await Promise.resolve(sample.limits?.()).catch(() => null);
  const hard = Math.max(64 * 1024, (limits?.maxPromptBytes || HARD_FALLBACK) - 12 * 1024);
  const soft = Math.min(SOFT_BYTES, hard);

  let used = null;
  const fit = fitPrompt((step) => {
    const msgs = all.slice(-step.window);
    const memories = retrieve(st, msgs.slice(-12).map((m) => m.text || m.photoDesc || '').join(' '), step.memories, { focus: msgs.filter((m) => m.role === 'user').slice(-2).map((m) => m.text || m.photoDesc || '').join(' ') });
    const archive = mode === 'proactive' ? [] : searchArchive(store.archiveFor(charId), msgs.filter((m) => m.role === 'user').slice(-2).map((m) => m.text || '').join(' '), { window: step.window });
    used = { msgs, memories, archive };
    return [
      { key: 'intro', label: '開場', text: '你而家扮演以下角色，同用戶喺手機 messaging app 傾偈。全程保持角色。' },
      { key: 'persona', label: '性格', text: personaBlock(c, { voice: 'live', stages: false }) },
      { key: 'dynamic', label: '而家、今日、摘要、記憶', text: dynamicBlock({ c, st, user: store.user, pres, world: WORLD, memories, voiceAvailable: [], mode, gapMs, voice: false, recent: msgs, seed: extra.seed, allowLeave, archive, stageOverride }) },
      { key: 'bond', label: '關係', text: bondNotes(c, ensureBond(st), store.user, mode), cap: true },
      { key: 'play', label: '章節、遊戲、拍拖', text: playNotes(c, st, card, mode, store.user) },
      { key: 'tension', label: '氣氛', text: stealOn(st) ? '' : tensionNotes(c, st, { msgs, mode, card, user: store.user }) },
      { key: 'heart', label: '底線、認真傾', text: heartNotes(c, st, store.user, mode) },
      { key: 'near', label: '喺埋一齊', text: stealOn(st) ? '' : nearNotes(st, pres, mode) },
      { key: 'steal', label: '偷閒一分鐘', text: stealNotes(c, st, mode) },
      { key: 'glow', label: '餘韻', text: glowNotes(c, st, { msgs, mode, card, user: store.user }) },
      { key: 'sweet', label: '撒嬌同情話', text: sweetNotes(c, st, { msgs, mode, card: card || extra.ask, seed: extra.seed || usedNote, user: store.user, busy: !!stealState(st) || !!tensionState(c, st, { msgs, mode, card, user: store.user }) || !!glowState(c, st, { msgs, mode, card, user: store.user }) }) },
      { key: 'open', label: '心事', text: openNotes(c, st, mode) },
      { key: 'curious', label: '想知你多啲', text: curiousNotes(c, st, store.user, { mode, busy: !!card || !!extra.ask || !!extra.seed || !!usedNote }) },
      { key: 'pastcue', label: '以前嘅事', text: mode === 'proactive' ? '' : pastCue(c, st, msgs) },
      { key: 'together', label: '約會同地方', text: togetherNotes(c, ensureTogether(st), store.user), cap: true },
      { key: 'box', label: '盒仔', text: boxNotes(c, st, { mode: liveDate(st) || stealOn(st) ? 'live' : mode, msgs }) },
      { key: 'human', label: '節日、忙碌、膠囊', text: humanNotes(c, ensureHuman(st), mode), cap: true },
      { key: 'people', label: '佢生活入面嘅人', text: peopleNotes(ensurePeople(st), userQuery, today), cap: true },
      { key: 'journal', label: '日誌', text: journalNotes(journals, today), cap: true },
      { key: 'night', label: '半夜', text: mode === 'proactive' ? '' : nightNotes(st), cap: true },
      { key: 'stale', label: '講得太密', text: staleNotes(st, all) },
      { key: 'gag', label: '搞笑方式', text: gagNotes(c, all) },
      { key: 'ping', label: '應承幾點搵你', text: pingNotes(c, st, mode) },
      { key: 'news', label: '最新消息', text: newsNotes(st), cap: true },
      { key: 'selfie', label: '自拍', text: extra.photoCapped ? '' : selfieNotes(c, st, all) },
      { key: 'photocap', label: '相片額度', text: extra.photoCapped ? '# 相片\n今日相片額度已經用晒：今日唔好 send photo。用戶叫你 send 相，就用你性格講今日影夠喇、聽日先（唔好講額度、系統）。' : '' },
      { key: 'voice', label: '語音', text: voiceNotes(c, st, store.user, { ...extra.voice, mode, msgs }) },
      { key: 'chat', label: `對話（${msgs.length} 個泡泡）`, text: `# 對話紀錄（最近 ${msgs.length} 個泡泡，舊到新）\n${msgs.map((m) => describe(m, c.name, byId)).join('\n')}` },
      { key: 'image', label: '相', text: !images?.length ? '' : images.length === 1 ? '（用戶最新嗰張相附喺呢個訊息，你睇得到。）' : `（用戶最新嗰 ${images.length} 張相依次附喺呢個訊息，你全部睇得到；user_photo_description 每張都寫埋。）` },
      { key: 'video', label: '片', text: msgs.slice(-12).some((m) => m.type === 'video') ? '「send 咗條片」= 佢真係 send 咗，你亦由頭睇到尾。對片入面具體嘅嘢有反應（笑、寸、讚、追問一個細節），可以自然補少少睇片嘅感覺，但唔好作佢冇寫嘅大事。**唔准**話開唔到、睇唔到、得文字、叫佢再 send 或者懷疑真假。如果係你或者挑戰要佢交嘅，即當交咗，唔好再追。' : '' },
      { key: 'caption', label: '相嘅說明', text: images?.length ? '用戶喺相隔籬寫嘅字，就係佢話你知張相係咩：以佢講嘅為準（邊個、邊度、點解影），你自己睇到嘅只係補充細節。user_photo_description 要包埋佢講嘅重點。佢冇寫，而你又唔肯定係咩，就用你性格自然咁問一句，唔好亂估當真。' : '' },
      { key: 'task', label: '任務', text: mode === 'proactive' ? '而家冇新訊息，輪到你主動 send。' : mode === 'followup' ? '你之前已讀未覆，而家返嚟講。' : '而家覆用戶。' },
      { key: 'format', label: '回覆格式', text: REPLY_FORMAT },
    ];
  }, { soft, hard });
  if (fit.overHard) throw { code: 'prompt_too_long', message: '提示太長' };

  const dbg = {
    id: uid8(), at: Date.now(), mode, seed: extra.seed ? str(extra.seed).slice(0, 300) : '',
    budget: { bytes: fit.bytes, soft, hard, step: fit.step, stepInfo: fit.stepInfo, sections: fit.sections },
    memories: used.memories.map((m) => ({ id: shortId(m), text: str(m.text).slice(0, 90), pinned: !!m.pinned })),
    journals: journals.map((j) => j.date), archive: used.archive.length,
    before: snapshot(st),
  };
  store.lastBudget[charId] = dbg.budget;
  store.lastPrompt[charId] = { id: dbg.id, text: fit.text };

  const start = Date.now();
  const ask = async () => {
    const o = await sample.json(fit.text, { cache: false, modelTier: 'default', ...(images?.length ? { images } : {}) });
    if (!o || typeof o !== 'object' || !Array.isArray(o.bubbles)) throw { code: 'invalid_json' };
    return o;
  };
  let out = await ask();
  let newCard = buildCard(extra.ask, out.play?.ask);
  if (extra.ask && !extra.ask.free && !extra.ask.optional && !newCard) { // 要出選擇卡但格式唔啱：再試一次
    out = await ask();
    newCard = buildCard(extra.ask, out.play?.ask);
  }
  const debugOn = !!store.user.debug;
  const count = applyReply(store, c, st, out, { mode, lastUser, start, allowLeave, msgs: used.msgs, voice: voiceMode(c, st, store.user, { ...extra.voice, mode, msgs: used.msgs }), photoGen: !!extra.photoGen, photoIds: extra.photoIds || [], sentAt: extra.sentAt, card, newCard, freeGame: !!extra.ask?.free, usedNote, dbgId: debugOn ? dbg.id : null });
  dbg.after = snapshot(st);
  dbg.out = summarizeOut(out);
  dbg.raw = JSON.stringify(out).slice(0, 6000);
  dbg.bubbles = count;
  if (debugOn) store.saveDebug(charId, dbg);
  return { count, asked: !!newCard && count > 0, out };
}

const snapshot = (st) => ({ affinity: st.affinity, trust: st.bond?.trust, know: st.bond?.know, rely: st.bond?.rely, stage: st.stage, mood: st.mood?.label, conflict: st.conflict?.topic || '' });

// 回覆入面「佢記低／改咗咩」（唔包括泡泡內容）
function summarizeOut(out) {
  const arr = (v) => (Array.isArray(v) ? v : []);
  const nonEmpty = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '' && v != null && v !== 0 && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.values(v).some((x) => x !== '' && x != null && x !== 0 && x !== 'none'))));
  return {
    left_on_read: !!out.left_on_read, reason: str(out.left_on_read_reason),
    affinity_delta: out.affinity_delta || 0, mood: out.mood || null,
    new_memories: arr(out.new_memories).map((m) => `${str(m?.text)}（${str(m?.category)}｜${m?.importance || ''}${m?.source === 'guess' ? '｜估' : ''}${m?.feeling ? `｜感受：${m.feeling}` : ''}${m?.cues ? `｜聯想：${m.cues}` : ''}${m?.replaces ? `｜取代 ${m.replaces}` : ''}${m?.follow_up_date ? `｜跟進 ${m.follow_up_date}` : ''}）`),
    outdated: arr(out.outdated_memory_ids).map(str), followed: arr(out.followed_up_ids).map(str),
    people: arr(out.people_updates).map((p) => `${str(p?.name)}${p?.relation ? `（${str(p.relation)}）` : ''}：${str(p?.note)}`),
    events: arr(out.event_updates).map((e) => `${str(e?.title)}｜${str(e?.status)}｜${str(e?.note)}`),
    bond: nonEmpty(out.bond), play: nonEmpty(out.play), life_extras: nonEmpty(out.life_extras), date_plan: out.date_plan?.action && out.date_plan.action !== 'none' ? out.date_plan : null,
    threads: arr(out.thread_notes).map((t) => `${str(t?.thread_title)}：${str(t?.note)}`),
    inside_joke: str(out.inside_joke), secret: out.revealed_secret_index >= 0 ? out.revealed_secret_index : null,
  };
}

function applyReply(store, c, st, out, { mode, lastUser, start, allowLeave, msgs, voice = '', photoGen, photoIds = [], sentAt = 0, card, newCard, freeGame, usedNote, dbgId }) {
  const now = Date.now();
  const leave = allowLeave && out.left_on_read === true;
  const all = store.msgs[c.id];
  const changed = [];
  const readAt = mode === 'proactive' ? now : Math.max(now, start + clamp(out.read_delay_seconds, 1, 90) * 1000);

  if (mode !== 'proactive') {
    for (const m of all) if (m.role === 'user' && !m.readAt && m.ts <= start) { m.readAt = readAt; changed.push(m); }
  }
  if (lastUser && mode !== 'proactive') {
    const emoji = str(out.reaction).slice(0, 4);
    if (emoji) {
      lastUser.reactions = [...(lastUser.reactions || []).filter((r) => r.by !== 'char'), { by: 'char', emoji, at: readAt }];
      if (!changed.includes(lastUser)) changed.push(lastUser);
    }
    // 佢真係睇到嗰（幾）張相先記描述，之後先至記得係咩相
    const desc = str(out.user_photo_description);
    for (const m of desc ? all : []) {
      if (!photoIds.includes(m.id) || m.photoDesc) continue;
      m.photoDesc = desc;
      if (!changed.includes(m)) changed.push(m);
    }
  }

  let t = sentAt && mode === 'proactive' ? sentAt : readAt; // 半夜嗰句：時間係嗰晚
  let count = 0;
  let spoke = false; // 每次最多一段語音
  // 佢講「我唔追」：剔走；佢自己先提到「追」，或者成個回覆得呢句，就留返
  const saidChase = mode !== 'proactive' && /追|chas/i.test(lastUser?.text || '');
  const clean = (b) => (saidChase || b?.kind === 'photo' ? str(b?.text) : dropLeak(str(b?.text))).trim();
  const anyLeft = out.bubbles.some((b) => b?.kind === 'photo' || clean(b));
  for (const b of leave ? [] : out.bubbles.slice(0, maxBubbles(msgs, mode, c))) {
    const text = anyLeft ? clean(b) : str(b?.text).trim();
    let kind = ['text', 'photo', 'sticker'].includes(b?.kind) ? b.kind : 'text';
    const m = { role: 'char', type: 'text', text, reactions: [] };
    if (dbgId) m.dbg = dbgId;
    let typing;
    if (kind === 'photo') {
      if (b.photo_flirty && !atLeast(st, c.photoStyle.flirtyMinAffinity)) continue; // 未到門檻：封鎖
      m.type = 'photo';
      m.photo = { scene: str(b.photo_scene), showsFace: !!b.photo_shows_face, flirty: !!b.photo_flirty };
      if (b.photo_by_user) m.photo.byUser = true;
      if (b.photo_couple && st.stage === 'together') Object.assign(m.photo, { couple: true, showsFace: false, byUser: false, flirty: false }); // 情侶相：兩個都唔見樣
      const ld = outfitDate(st);
      if (ld && (m.photo.showsFace || m.photo.byUser)) m.photo.outfit = ld.outfit.chosen || ld.outfit.options[0] || '';
      m.photo.season = seasonOf(hkNow().date);
      if (hairOf(c, st) && (m.photo.showsFace || m.photo.byUser)) m.photo.hair = hairOf(c, st);
      if (photoGen) m.photo.status = 'generating'; // app.js 會經 WaveSpeed 連接器生成
      typing = { kind: 'photo', ms: photoGen ? rand(30000, 75000) : rand(12000, 30000) };
    } else if (b?.kind === 'voice' && voice && !spoke && (m.voice = voiceOf(c, b, voice))) {
      m.type = 'voice';
      m.text = speakable(text);
      spoke = true;
      typing = { kind: 'voice', ms: rand(6000, 12000) };
    } else if (kind === 'sticker') {
      if (!text) continue;
      m.type = 'sticker';
      typing = { kind: 'typing', ms: rand(800, 2000) };
    } else {
      if (!text) continue;
      delete m.voice;
      typing = { kind: 'typing', ms: clamp((text.length / rand(4, 9)) * 1000, 900, 12000) };
    }
    if (b.quote_last_user && lastUser && mode !== 'proactive') m.quoteId = lastUser.id;
    const gap = count === 0 ? 0 : rand(500, 3500);
    m.typingFrom = t + gap;
    m.typingKind = typing.kind;
    m.deliverAt = t + gap + typing.ms;
    m.ts = m.deliverAt;
    if (mode === 'proactive') m.proactive = true;
    t = m.deliverAt;
    changed.push(store.pushMessage(c.id, m));
    count++;
  }

  if (newCard && count) {
    const at = t + 1200;
    changed.push(store.pushMessage(c.id, { role: 'char', type: 'card', text: newCard.text, card: newCard.card, reactions: [], typingFrom: t + 400, typingKind: 'typing', deliverAt: at, ts: at, ...(mode === 'proactive' ? { proactive: true } : {}), ...(dbgId ? { dbg: dbgId } : {}) }));
  }
  if ((freeGame || newCard?.card.kind === 'game') && count) st.gameAsked = [...st.gameAsked, str(out.play?.story || newCard?.text).slice(0, 60)].filter(Boolean).slice(-20);
  if (freeGame && count) st.game = { free: true, at: now };
  if (mode !== 'proactive' && st.choiceNote === usedNote) st.choiceNote = ''; // 生成期間先揀嘅留返下次
  const played = applyPlayOutput(c, st, out, { card, lastUser, mode, user: store.user, said: all.filter((m) => m.role === 'user' && m.type !== 'photo' && m.text && m.readAt === readAt).slice(-8).map((m) => m.text) });
  for (const mm of played.mem) addMemory(st, mm, uid8);
  if (played.answered && !changed.includes(played.answered)) changed.push(played.answered);

  const mood = out.mood || {};
  st.mood = { label: str(mood.label) || st.mood.label, intensity: clamp(mood.intensity, 0, 10), cause: str(mood.cause), grievance: str(mood.grievance), updated: now };
  st.affinity = clamp(st.affinity + capGain(st, 'aff', clamp(out.affinity_delta, -3, 3)), 0, 100);
  for (const mm of Array.isArray(out.new_memories) ? out.new_memories : []) {
    if (mm?.text) addMemory(st, { text: str(mm.text), category: str(mm.category) || 'fact', importance: clamp(mm.importance, 1, 5), keywords: str(mm.keywords), cues: str(mm.cues), feeling: str(mm.feeling), source: str(mm.source), core: mm.core === true, replaces: str(mm.replaces), follow_up_date: str(mm.follow_up_date) }, uid8);
  }
  if (spoke) markVoice(st, now);
  if (count) applyPing(st, out, now);
  for (const mm of applyDateOutput(st, out, store.user)) addMemory(st, mm, uid8);
  for (const mm of applyHumanOutput(st, out, store.user)) addMemory(st, mm, uid8);
  for (const mm of applyBondOutput(c, st, out, store.user, { msgs: all.slice(-80) })) addMemory(st, mm, uid8);
  applyPeopleUpdates(st, out.people_updates, hkNow().date);
  applyEventUpdates(st, out.event_updates, hkNow().date);
  markRecalled(st, (Array.isArray(out.recalled_ids) ? out.recalled_ids : []).map(str));
  markOutdated(st, (Array.isArray(out.outdated_memory_ids) ? out.outdated_memory_ids : []).map(str));
  markFollowed(st, (Array.isArray(out.followed_up_ids) ? out.followed_up_ids : []).map(str));
  for (const n of Array.isArray(out.thread_notes) ? out.thread_notes : []) {
    const title = str(n?.thread_title);
    const th = st.life.threads.find((x) => x.status === 'active' && title && (x.title === title || title.includes(x.title) || x.title.includes(title)));
    if (!th) continue;
    if (n.note) th.log.push(str(n.note));
    if (n.user_advice) th.userAdvice.push(str(n.user_advice));
  }
  const told = st.revealedSecrets.length;
  const si = Number(out.revealed_secret_index);
  if (Number.isInteger(si) && si >= 0 && si < c.inner.secrets.length && !st.revealedSecrets.includes(si) && atLeast(st, c.inner.secrets[si].minAffinity)) st.revealedSecrets.push(si);
  if (count) applyArrive(c, st, out.arrived, { mode, said: all.filter((m) => m.role === 'user' && m.type === 'text' && m.readAt === readAt).map((m) => m.text) });
  if (count) applyCurious(c, st, out, store.user, { mode, busy: !!card || !!newCard || !!usedNote });
  applyOpen(c, st, out, { secretBefore: told, mode });
  applyBox(c, st, out, all, { mode });
  if (out.inside_joke) st.insideJokes = addJoke(st.insideJokes, out.inside_joke);
  if (mode === 'proactive') st.lastProactiveAt = now;
  if (leave) {
    // 已讀不回：隔一陣先返嚟講
    st.leftOnRead = { at: readAt, reason: str(out.left_on_read_reason), resolved: false };
    if (!st.pending) st.pending = { mode: 'followup', dueAt: readAt + clamp(out.followup_minutes, 45, 480) * 60000 };
  } else if (count && st.leftOnRead && !st.leftOnRead.resolved) st.leftOnRead.resolved = true;

  store.saveChar(c.id);
  store.saveMessages(c.id, changed);
  return count;
}

// ── 每日生活引擎 ──
export async function lifeTick(store, charId) {
  const sample = await getSample();
  if (!sample) return;
  const c = CHAR_BY_ID[charId];
  const st = store.chars[charId];
  const hk = hkNow();
  const active = st.life.threads.filter((t) => t.status === 'active');
  const recent = store.msgs[charId].slice(-30).map((m) => `[${hkNow(m.ts).date.slice(5)} ${hkNow(m.ts).time}] ${m.role === 'user' ? '用戶' : c.name}：${m.text || m.photoDesc || ''}`).join('\n');
  const low = advanceLowPoint(c, st, hk);
  if (low?.ended) addMemory(st, { text: `我早排「${low.ended.title}」，而家好返`, category: 'my_life', importance: 3 }, uid8);
  if (low?.started) addMemory(st, { text: `我開始「${low.started.title}」：${low.started.desc}`, category: 'my_life', importance: 3 }, uid8);
  const occ = occasionNotes(c, st, store.user, hk);
  const busy = advanceBusy(c, ensureHuman(st), hk);
  if (busy?.started) addMemory(st, { text: `我開始「${busy.started.title}」：${busy.started.desc}`, category: 'my_life', importance: 3 }, uid8);
  if (busy?.ended) addMemory(st, { text: `我忙完「${busy.ended.title}」`, category: 'my_life', importance: 3 }, uid8);
  const busyText = st.busy ? `你呢排好忙：「${st.busy.title}」${st.busy.desc}（第 ${st.busy.day}/${st.busy.days} 日）→ 計劃同 overrides 要反映（夜晚都要做嘢）。` : busy?.ended ? `你今日終於忙完「${busy.ended.title}」，鬆咗一口氣。` : '';
  const prompt = `你係以下角色。真實時間過咗，你嘅生活繼續行。
${personaBlock(c, { voice: 'live', stages: false })}

而家係 ${hk.date}（星期${'日一二三四五六'[hk.dow]}）${hk.time}。上次更新：${st.life.lastTick ? new Date(st.life.lastTick).toISOString().slice(0, 10) : '開始'}。
你今日原本嘅作息：${dayPlan(c)}。計劃、小事、日記都要夾呢個表（返邊更就係邊更）；overrides 淨係寫真係唔同嘅安排，唔好將返工時間寫成瞓覺，夜更後要瞓返；activity 會直接顯示俾佢睇，唔好出現「用戶」兩個字，同佢見面唔使寫入 overrides。聽日作息：${dayPlan(c, Date.now() + 86400000)}。
睇清楚對話嘅時間：已經發生咗、踢完、食咗嘅事唔好寫成今日計劃；計劃入面有鐘數就寫明係今日定聽日凌晨。
請生成：今日計劃、精力、2–3 件今日小事（可以涉及圈子嘅人）、會影響你得唔得閒嘅安排、每條故事線嘅推進（小步、合理；用戶俾過嘅建議要影響結果；張力高先可能完結）、如有完結就開一條新嘅（保持 3 條）、今日心情、一篇私人日記（第一身，80–160 字，有傾過就會提到用戶）。

故事線：
${active.map((t) => `- 「${t.title}」進度 ${t.progress}/10 張力 ${t.tension}/10：${t.log.slice(-4).join(' → ')}${t.userAdvice.length ? `｜用戶建議：${t.userAdvice.slice(-3).join('；')}` : ''}`).join('\n')}
${canonNotes(ensurePlay(st))}
${crowdNotes(c, st)}
${seasonNotes(st)}
${st.canon.length || st.chapter ? '今日計劃、小事同故事線唔可以同上面打交：已經有結果嘅事唔好重開，進行中嘅大事唔好另外開一條故事線、唔好寫到有結果。如果你返工地方或者做嘅嘢變咗，用 overrides 寫返今日真實行程（例如喺自己新舖開工）。' : ''}
上次心情：${st.mood.label}（${st.mood.cause}）
${low ? `你嘅狀態：${low.text}\n` : ''}${busyText ? `${busyText}\n` : ''}${occ ? `${occ}\n` : ''}最近同用戶傾過（節錄）：
${recent || '（冇）'}

淨係回覆一個 JSON object：
{"plan": "...", "energy": 0–10, "events": ["..."], "overrides": [{"from": 19, "to": 22, "status": "online|busy|asleep", "activity": "..."}],
 "threads": [{"title": "原本故事線名", "progress": 0–10, "tension": 0–10, "status": "active|resolved", "update": "...", "outcome": "resolved 先填"}],
 "new_thread": {"title": "", "setup": ""}, "diary": "...", "mood_label": "...", "mood_intensity": 0–10, "mood_cause": "..."}`;

  const out = await sample.json(prompt, { cache: false, modelTier: 'default' });
  if (!out || typeof out !== 'object') return;
  st.life.today = {
    date: hk.date,
    plan: str(out.plan),
    energy: clamp(out.energy, 0, 10),
    events: (Array.isArray(out.events) ? out.events : []).map(str).slice(0, 4),
    overrides: (Array.isArray(out.overrides) ? out.overrides : [])
      .filter((o) => Number.isFinite(+o?.from) && Number.isFinite(+o?.to) && +o.to > +o.from && ['online', 'busy', 'asleep'].includes(o.status))
      .map((o) => ({ from: +o.from, to: +o.to, status: o.status, activity: str(o.activity) }))
      .slice(0, 3),
  };
  for (const u of Array.isArray(out.threads) ? out.threads : []) {
    const title = str(u?.title);
    const th = active.find((t) => title && (t.title === title || title.includes(t.title) || t.title.includes(title)));
    if (!th) continue;
    th.progress = clamp(u.progress, 0, 10);
    th.tension = clamp(u.tension, 0, 10);
    if (u.update) th.log.push(str(u.update));
    th.log = th.log.slice(-12);
    if (u.status === 'resolved') {
      th.status = 'resolved';
      th.outcome = str(u.outcome || u.update);
      st.life.resolved.push({ title: th.title, outcome: th.outcome, date: hk.date, advice: th.userAdvice.slice(-1)[0] || '' });
      noteResolvedThread(st, th, hk.date);
      addMemory(st, { text: `我嘅「${th.title}」完結咗：${th.outcome}`, category: 'my_life', importance: 4 }, uid8);
    }
  }
  if (out.new_thread?.title && st.life.threads.filter((t) => t.status === 'active').length < 3) {
    st.life.threads.push({ id: uid8(), title: str(out.new_thread.title), status: 'active', progress: 0, tension: 4, log: [str(out.new_thread.setup)], userAdvice: [] });
  }
  st.life.threads = st.life.threads.filter((t) => t.status === 'active').concat(st.life.threads.filter((t) => t.status !== 'active').slice(-6));
  if (out.diary) st.life.diary.push({ date: hk.date, text: str(out.diary) });
  st.mood = { ...st.mood, label: str(out.mood_label) || st.mood.label, intensity: clamp(out.mood_intensity, 0, 10), cause: str(out.mood_cause), updated: Date.now() };
  st.life.lastTick = Date.now();
  store.saveChar(charId);
}

// ── 六格摘要 ──
export async function maybeSummarize(store, charId) {
  const st = store.chars[charId];
  const delivered = store.msgs[charId].filter((m) => (m.deliverAt || m.ts) <= Date.now());
  const lastN = delivered.length ? delivered[delivered.length - 1].n + 1 : 0;
  if (lastN - st.summarizedUpTo < SUMMARY_EVERY) return;
  const sample = await getSample();
  if (!sample) return;
  const c = CHAR_BY_ID[charId];
  const byId = Object.fromEntries(delivered.map((m) => [m.id, m]));
  const chunk = delivered.filter((m) => m.n >= st.summarizedUpTo).map((m) => describe(m, c.name, byId)).join('\n');
  const prompt = `你係「${c.name}」（${c.fullName}）。以下係你同用戶之前嘅六格摘要，同埋之後嘅新對話。請將新內容 merge 入摘要：保留舊嘅重要嘢、更新改變咗嘅、刪走過時嘅（例如已完成嘅承諾），每格最多 600 字，第一身（「我」= ${c.name}，「佢」= 用戶）。

舊摘要：
${JSON.stringify(st.summary, null, 1)}

新對話：
${chunk}

淨係回覆一個 JSON object：{"aboutUser": "關於佢", "us": "我哋之間", "promises": "承諾同計劃", "recentLife": "最近生活", "myself": "我自己嘅事", "photoMemories": "雙方 send 過咩相"}`;
  const out = await sample.json(prompt, { cache: false, modelTier: 'default' });
  if (!out || typeof out !== 'object') return;
  for (const k of Object.keys(st.summary)) if (typeof out[k] === 'string') st.summary[k] = out[k].slice(0, 2000);
  st.summarizedUpTo = lastN;
  store.saveChar(charId);
}

// ── 每日日誌：補寫之前日子（今日唔寫，等聽日） ──
export async function maybeJournal(store, charId) {
  const st = ensurePeople(store.chars[charId]);
  const all = store.archiveFor(charId);
  const days = journalDaysMissing(all, store.journalsFor(charId), hkNow().date);
  if (!days.length) return 0;
  const sample = await getSample();
  if (!sample) return 0;
  const c = CHAR_BY_ID[charId];
  const byId = Object.fromEntries(all.map((m) => [m.id, m]));
  let n = 0;
  for (const date of days) {
    const lines = messagesOn(all, date).map((m) => describe(m, c.name, byId)).join('\n').slice(-14000);
    const prev = Object.values(store.journalsFor(charId)).filter((j) => j.date < date).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-2);
    const prompt = `你係「${c.name}」（${c.fullName}）。每晚瞓前你會喺手機寫幾句日誌，記低今日同用戶傾過咩。用你自己把聲（${c.langLabel}），第一身：「我」= ${c.name}，「佢」= 用戶。只寫對話入面真係有嘅嘢，唔好作。

${prev.length ? `之前幾篇：\n${prev.map((j) => `- ${j.date}：${j.text}`).join('\n')}\n\n` : ''}佢生活入面已知嘅人：${st.people.map((p) => p.name + (p.relation ? `（${p.relation}）` : '')).join('、') || '（未有）'}

${date} 嘅對話：
${lines}

淨係回覆一個 JSON object：
${JOURNAL_FORMAT}`;
    const out = await sample.json(prompt, { cache: false, modelTier: 'default' });
    const entry = normalizeJournal(out, date);
    if (!entry) continue;
    store.saveJournal(charId, entry);
    applyPeopleUpdates(st, out.people, date);
    applyEventUpdates(st, out.events, date);
    n++;
  }
  if (n) store.saveChar(charId);
  return n;
}

// ── 每週整理記憶：合併重複、標走過時（📌 唔郁） ──
export async function maybeConsolidate(store, charId) {
  const st = ensurePeople(store.chars[charId]);
  if (!consolidationDue(st)) return null;
  const sample = await getSample();
  if (!sample) return null;
  const c = CHAR_BY_ID[charId];
  const today = hkNow().date;
  const recentJ = Object.values(store.journalsFor(charId)).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-7);
  const prompt = `你係「${c.name}」。每個禮拜你會靜靜地整理一次腦入面關於用戶同你自己嘅記憶，好似人瞓覺時整理記憶咁。今日係 ${today}。

要做：
1. 將講緊同一件事、重複或者零碎嘅記憶合併做一句（例如三句講佢老闆嘅 → 一句）。合併後要保留所有具體細節（名、日子、地方、數字），唔好加新嘢。
2. 標出已經唔再啱嘅（例如佢轉咗工、已經完成咗嘅承諾、搬咗屋之前嘅地址）。唔肯定就唔好標。
3. 整理佢生活入面嘅人同進行中嘅事。
冇嘢要改就俾空 list。唔好合併唔同事、唔同主角（佢／佢媽媽／同事）、或者前後唔同咗嘅記憶。
4. 標咗 ◇ 嘅記憶未有聯想詞：喺 recall 逐條補 cues（例如「對花生敏感」→「沙嗲 零食 餐廳 醬」）；敏感、長期病、至親大事、生日、底線先 core = true。

記憶（#編號 [類別｜重要性｜日子] 內容）：
${consolidationInput(st)}

而家人物表：
${st.people.map((p) => `- ${p.name}（${p.relation || '?'}）：${p.notes.map((n) => n.text).join('；')}`).join('\n') || '（冇）'}
進行中：
${st.events.filter((e) => e.status !== 'done').map((e) => `- ${e.title}（${e.status}${e.when ? ' ' + e.when : ''}）：${e.note}`).join('\n') || '（冇）'}
${recentJ.length ? `\n呢個禮拜嘅日誌：\n${recentJ.map((j) => `- ${j.date}：${j.text}`).join('\n')}\n` : ''}
${growthInstruction(c, ensureBond(st))}
淨係回覆一個 JSON object：
${CONSOLIDATE_FORMAT}${growthInstruction(c, st) ? '\n（另加 "growth": ""）' : ''}`;
  const out = await sample.json(prompt, { cache: false, modelTier: 'default' });
  if (!out || typeof out !== 'object') return null;
  const res = applyConsolidation(st, out, uid8, today);
  const g = applyGrowth(st, out.growth);
  if (g) addMemory(st, { text: g.text, category: 'my_life', importance: 4 }, uid8);
  store.saveChar(charId);
  return res;
}

// ── 每月新一季：按你哋真係傾過嘅嘢寫（lib/season.js） ──
export async function maybeSeason(store, charId) {
  const st = ensurePlay(ensureBond(store.chars[charId]));
  const all = store.archiveFor(charId);
  if (!seasonDue(CHAR_BY_ID[charId], st, all)) return null;
  const sample = await getSample();
  if (!sample) return null;
  const c = CHAR_BY_ID[charId];
  const today = hkNow();
  const days = Object.values(store.journalsFor(charId)).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-14);
  const fest = upcomingFestivals(c, today, 28).map((x) => `${x.day} ${x.f.name}`);
  const dates = (ensureTogether(st).dates || []).filter((d) => d.status === 'planned').map((d) => `${d.day} ${d.time} ${d.place}`);
  const promises = st.userPromises.filter((p) => p.status === 'open').slice(-8).map((p) => p.text + (p.due ? `（${p.due}）` : ''));
  const mems = (st.memories || []).filter((m) => !m.outdated && (m.importance || 0) >= 3).slice(-40).map((m) => str(m.text).slice(0, 100));
  const list = (t, l) => (l.length ? `\n# ${t}\n${l.map((x) => `- ${x}`).join('\n')}\n` : '');
  const ctx = `${personaBlock(c, { voice: 'live', stages: false })}

# 你哋而家
關係：${BOND_STAGES[st.stage]?.label || ''}
我哋之間：${st.summary.us || '—'}
關於用戶：${st.summary.aboutUser || '—'}
最近生活：${st.summary.recentLife || '—'}
${list('你哋嘅笑話', st.insideJokes.slice(-12))}${list('重要記憶', mems)}${list('最近日誌', days.map((j) => `${j.date}：${str(j.text).slice(0, 200)}`))}${list('進行中嘅故事線（唔好寫到有結果）', st.life.threads.filter((t) => t.status !== 'resolved').map((t) => `${t.title}：${str(t.log.at(-1))}`))}${list('未發生嘅約會同承諾（唔好寫成已經發生）', [...dates, ...promises])}${list('就嚟到嘅日子', fest)}
${canonNotes(st)}
${crowdNotes(c, st)}
${seasonNotes(st)}`;
  let out = null;
  try { out = await sample.json(seasonPrompt(c, st, ctx), { cache: false, modelTier: 'default' }); } catch (e) { st.seasonTry = Date.now(); store.saveChar(charId); throw e; }
  const s = applySeason(c, st, out);
  store.saveChar(charId);
  return s;
}

// ── 口頭禪防悶：隔幾日睇返自己講得最密嘅嘢（lib/stale.js） ──
export async function maybeBox(store, charId) {
  const st = store.chars[charId];
  const c = CHAR_BY_ID[charId];
  const all = store.archiveFor(charId);
  if (!fillDue(c, st, all)) return null;
  const sample = await getSample();
  if (!sample) return null;
  const list = fillMsgs(all);
  let out = null;
  try { out = await sample.json(fillPrompt(c, st, list), { cache: false, modelTier: 'default' }); } catch (e) { applyFill(c, st, null, list); store.saveChar(charId); throw e; }
  const r = applyFill(c, st, out, list);
  store.saveChar(charId);
  return r;
}

export async function maybeStale(store, charId) {
  const st = store.chars[charId];
  const all = store.archiveFor(charId);
  if (!staleDue(st, all)) return null;
  const sample = await getSample();
  if (!sample) return null;
  const c = CHAR_BY_ID[charId];
  let out = null;
  try { out = await sample.json(stalePrompt(c, st, all), { cache: false, modelTier: 'default' }); } catch (e) { applyStale(c, st, null, all, store.user); store.saveChar(charId); throw e; }
  const r = applyStale(c, st, out, all, store.user);
  store.saveChar(charId);
  return r;
}
