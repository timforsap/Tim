// 朋友 App（claude.ai 版）：喺 claude.ai 入面行，用你自己嘅 Claude 帳戶，數據存喺你私人嘅 artifact db。
import { CHARACTERS, CHAR_BY_ID } from './lib/characters.js';
import { presence, STATUS_LABEL } from './lib/presence.js';
import { hkNow } from './lib/time.js';
import { Store, uid8 } from './store.js';
import { nightDue, markNight, stayAwake } from './lib/night.js';
import { pingDue, pingsAt, pingLive, markPing, tryPing, wakeForPing, openPings, cancelPing } from './lib/ping.js';
import { lookup, ownTopic, newsCount, DAILY_CAP } from './lib/news.js';
import { userAge, ageOf, heightOf } from './lib/body.js';
import { generateReply, lifeTick, maybeSummarize, maybeJournal, maybeConsolidate, maybeSeason, maybeStale, maybeBox, getSample } from './brain.js';
import { nearOn, nearInput, endNear } from './lib/nearby.js';
import { arriveInput, arriveOffer, clearArrive } from './lib/arrive.js';
import { stealOn } from './lib/steal.js';
import { crowdNow } from './lib/crowd.js';
import { heartBusy, heartDue, hurtList, dropHurt } from './lib/heart.js';
import { generateVoice, loadClip, cachedClip } from './voicegen.js';
import { youText, fromYou } from './lib/you.js';
import { PER_DAY, DEFAULT_CAP, KEEP, STARS } from './lib/say.js';
import { photoGenStatus, photoBalance, generateCharPhoto, resumeCharPhoto, generateRefCandidates, pickRef, errText } from './photogen.js';
import { dueHumanSpecial, markHumanDone, occasionExtra, ensureHuman, TEACH } from './lib/human.js';
import { budgetLabel } from './lib/budget.js';
import { ensureBond, dueBondSpecial, markBondDone, bondExtra, STAGES, PROJECT_IDEAS, PROJECT_KINDS, CONFLICT_MODES, startProject, checkTheory, settleUserPromise, tidyPromises } from './lib/bond.js';
import { makeZip } from './zip.js';
import { duePlay, markPlayDone, applyChoice, cardOpen, ensurePlay, gameStart, endTogether, GAMES } from './lib/play.js';
import { atLeast } from './lib/unlock.js';
import { addMemory, isCore, MEMORY_MAX } from './lib/memory.js';
import { applyPast } from './lib/past.js';
import { dateIdeas, KIND_LABEL } from './lib/couple.js';
import { herLabel, petLabel } from './lib/petname.js';
import { ticketLines } from './lib/datefun.js';
import { openDebts, payDebts } from './lib/datelink.js';
import { liveDate, startDateNow, continueDate, dateStep, dateOver, dueDateSpecial, markDateSpecialDone, dueThrowback, addPhotoPref, PHOTO_REACTIONS, ensureTogether, upcomingDate, mdLabel } from './lib/together.js';
import { ensureBox, dropObject } from './lib/box.js';
import { sortMemories, memStamp } from './lib/memview.js';
import { dueSpecial, markSpecialDone, ritualSummary, expireStatus, detectStatusHint, inMeeting, FEEDBACK_REASONS } from './lib/extras.js';

{
  const $ = (s) => document.querySelector(s);
  // esc：角色／系統寫嘅嘢（「用戶」變「你」）；escRaw：你打嘅字、對話原文、除錯
  const escRaw = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const esc = (s) => escRaw(youText(s));
  const rand = (a, b) => a + Math.random() * (b - a);
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Hong_Kong' });
  const fmtDay = (ts) => new Date(ts).toLocaleDateString('zh-HK', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'Asia/Hong_Kong' });
  const REACTS = ['❤️', '😂', '😮', '🥺', '😡', '👍'];
  const TRAITS = [['clingy', '黐身度'], ['sass', '寸嘴度'], ['initiative', '主動度'], ['openness', '情緒外露']];

  const store = new Store();
  const S = { active: null, quote: null, busy: new Set(), images: {}, timers: {}, sig: '', opened: new Set(), error: null, gen: new Set(), refBusy: new Set(), resetting: new Set() };

  // ── 狀態計算 ──
  const visible = (id) => {
    const now = Date.now();
    return store.msgs[id].filter((m) => m.deliverAt <= now);
  };
  const typingOf = (id) => {
    const now = Date.now();
    const m = store.msgs[id].find((x) => x.role === 'char' && x.typingFrom && x.typingFrom <= now && x.deliverAt > now);
    if (m) return m.typingKind;
    // 生成緊而且已讀咗：顯示輸入中
    if (S.busy.has(id) && presence(CHAR_BY_ID[id], store.chars[id]).status !== 'asleep' && store.msgs[id].some((x) => x.role === 'user' && x.readAt && x.readAt <= now)) return 'typing';
    return null;
  };
  const unread = (id) => {
    const st = store.chars[id];
    return visible(id).filter((m) => m.role === 'char' && m.deliverAt > st.lastSeenAt).length;
  };

  function charView(c) {
    const st = store.chars[c.id];
    return { ...c, st, pres: presence(c, st) };
  }

  function avatarHTML(c, pres, size) {
    const name = store.chars[c.id].settings.displayName || c.name;
    const ref = store.refs[c.id];
    const face = ref ? `<img class="face" src="${esc(ref.url)}" alt="">` : esc([...name][0]); // 有定妝照就用佢做頭像
    return `<div class="avatar" style="background:linear-gradient(140deg, ${c.color}, #2a2f35);width:${size}px;height:${size}px">${face}<span class="dot ${pres.status}"></span></div>`;
  }

  // ── 畫面 ──
  function renderSwitcher() {
    $('#switcher').innerHTML = CHARACTERS.map((c) => {
      const v = charView(c);
      const n = c.id === S.active ? 0 : unread(c.id);
      return `<button class="sw ${c.id === S.active ? 'active' : ''}" data-id="${c.id}" role="tab" style="--char:${c.color}">
        <div style="position:relative">${avatarHTML(c, v.pres, 46)}${n ? `<span class="badge">${n}</span>` : ''}</div>
        <span class="nm">${esc(v.st.settings.displayName)}</span></button>`;
    }).join('');
  }

  function renderStatus() {
    const el = $('#userStatus');
    el.value = store.user.status;
    $('#statusIcon').textContent = [...(el.selectedOptions[0]?.textContent || '😌')][0];
    $('#myStatusBox').classList.toggle('on', store.user.status !== 'normal');
  }

  function renderHead() {
    const c = CHAR_BY_ID[S.active];
    const v = charView(c);
    document.documentElement.style.setProperty('--char', c.color);
    $('#app').dataset.char = c.id;
    $('#headAvatar').innerHTML = avatarHTML(c, v.pres, 38);
    $('#headName').textContent = v.st.settings.displayName;
    const t = typingOf(c.id);
    const sub = $('#headSub');
    sub.className = t ? 'sub typing' : 'sub';
    sub.textContent = t === 'photo' ? '揀緊相…' : t === 'voice' ? '錄緊音…' : t ? '輸入中…' : v.pres.status === 'online' ? (['夜晚', '週日', '週末', '屋企'].includes(v.pres.activity) ? '在線' : youText(v.pres.activity) || '在線') : v.pres.status === 'busy' ? `忙緊 · ${youText(v.pres.activity)}` : '瞓咗';
    const m = $('#meters');
    m.hidden = v.st.settings.realism;
    if (!v.st.settings.realism) m.innerHTML = `<div class="heart">♥ ${v.st.affinity}</div><div>${esc((STAGES[ensureBond(v.st).stage] || STAGES.new).label)} · ${esc(v.st.mood.label)}</div>`;
    if (S.chipsFor !== c.id) { S.chipsOpen = !v.st.settings.realism; S.chipsFor = c.id; renderChips(); }
    $('#input').placeholder = v.pres.status === 'asleep' ? '佢瞓咗，醒咗先會睇…' : '打字…';
  }

  // 快捷句：💬 掣開／收；開咗「曖昧玩笑」就會有曖昧句
  const NORMAL_LINES = ['你今日點呀？', 'send 張相嚟睇吓', '影張 selfie 嚟', '我今晚 on-call 😩', '收工啦！', '你而家做緊咩？', '早啲瞓啦'];
  const FLIRT_LINES = ['掛住你呀', '想見你喎', '你今日係咪特別靚？', 'send 張靚相嚟獎勵我吖', '如果你喺我隔籬就好啦', '你係咪偷偷鍾意我 😏', '今晚發夢記得夢見我', '你笑起上嚟真係犯規', '咁夜仲唔瞓，係咪等緊我？', '想聽你講晚安先瞓', '你咁樣撩我，我會當真㗎', '下次見面你想做咩？'];
  const pick = (arr, n) => arr.slice().sort(() => Math.random() - 0.5).slice(0, n);
  function renderChips() {
    const chips = $('#chips');
    const st = store.chars[S.active];
    chips.hidden = !S.chipsOpen;
    $('#chipBtn')?.classList.toggle('on', !!S.chipsOpen);
    if (!S.chipsOpen) return;
    const spicy = st.settings.spicy;
    let html = (spicy ? pick(FLIRT_LINES, 4).map((x) => `<button type="button" class="flirt">💗 ${esc(x)}</button>`) : []).concat(pick(NORMAL_LINES, spicy ? 3 : 5).map((x) => `<button type="button">${esc(x)}</button>`)).join('');
    html = '<button type="button" data-video="1">🎬 send 條片</button>' + html;
    if (st.stage === 'together' && !nearOn(st) && !liveDate(ensureTogether(st))) html = '<button type="button" data-near="1">🏠 我嚟咗搵你</button>' + html;
    html += `<button type="button" data-game="1">🎮 ${esc(GAMES[S.active].title)}</button><button type="button" class="more" data-more="1">🔄</button>`;
    if (!spicy) html += `<span class="chipnote">想有曖昧句：⚙️ 設定開「曖昧玩笑」</span>`;
    chips.innerHTML = html;
  }

  function renderBanner() {
    const b = $('#banner');
    const notes = [];
    if (S.error) notes.push(S.error);
    if (!store.persistent) notes.push('而家冇連到 claude.ai 嘅儲存，對話只會留喺呢個分頁（閂咗就冇）。');
    const staleIds = CHARACTERS.filter((c) => store.personaStale[c.id]).map((c) => c.id);
    for (const sid of staleIds) notes.push(`${CHAR_BY_ID[sid].name} 係新角色：要先處理舊嘅對話。`);
    const remind = backupDue();
    S.bkShown = !!remind;
    b.hidden = !notes.length && !remind;
    b.innerHTML = notes.map(esc).join('<br>') + (S.retry ? ' <button class="btn" id="retryBtn" type="button">再試</button>' : '')
      + (remind ? `${notes.length ? '<br>' : ''}💾 ${esc(remind)} <button class="btn" id="bkNow" type="button">下載備份</button> <button class="btn ghost" id="bkLater" type="button">遲啲提我</button><span id="bkMsg"></span>` : '');
    const bn = $('#bkNow');
    if (bn) bn.onclick = async () => { const r = await doBackup(); if (r.ok) renderBanner(); else $('#bkMsg').textContent = ' ' + r.msg; };
    const bl = $('#bkLater');
    if (bl) bl.onclick = () => { store.user.backupSnooze = Date.now() + 7 * 86400000; store.saveUser(); renderBanner(); };
    if (staleIds.length) b.innerHTML += ` <button class="btn" id="personaBtn" type="button">處理</button>`;
    const pb = $('#personaBtn');
    if (pb) pb.onclick = () => openPersonaSheet(staleIds[0]);
    const rb = $('#retryBtn');
    if (rb) rb.onclick = () => { const id = S.retry; S.retry = null; S.error = null; renderBanner(); process(id, {}); };
  }

  // ── 備份 ──
  function backupDue() {
    if (!store.persistent) return '';
    const u = store.user;
    const now = Date.now();
    if (now < (u.backupSnooze || 0)) return '';
    const userMsgs = CHARACTERS.reduce((n, c) => n + store.msgs[c.id].filter((m) => m.role === 'user').length, 0);
    if (userMsgs < 20) return '';
    const since = u.lastBackupAt || Math.min(...CHARACTERS.map((c) => store.chars[c.id].metAt || now));
    const days = Math.floor((now - since) / 86400000);
    if (days < 30) return '';
    return u.lastBackupAt ? `${days} 日冇備份喇。` : '你未備份過。對話、記憶同關係都只係存喺 claude.ai，建議下載一份備份。';
  }

  async function doBackup() {
    const dl = await claude.use('downloads');
    if (!dl) return { ok: false, msg: '呢個畫面唔支援下載（試吓用電腦瀏覽器開）。' };
    try {
      await dl.save({ filename: `pengyou-backup-${hkNow().date}.json`, data: JSON.stringify(store.exportAll()) });
      store.user.lastBackupAt = Date.now();
      store.user.backupSnooze = 0;
      store.saveUser();
      return { ok: true, msg: '已下載 ✓' };
    } catch (err) {
      return { ok: false, msg: err?.code === 'declined' ? '取消咗。' : err?.code === 'host_unavailable' ? '呢個 app 唔可以存檔，請用瀏覽器或者電腦開。' : '下載唔到：' + (err?.message || err?.code || '') };
    }
  }

  // ── 下載相（備份檔唔包相，所以分開） ──
  async function photoBytes(url) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) {
      const img = new Image();
      img.src = url;
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      cv.getContext('2d').drawImage(img, 0, 0);
      const b = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.95));
      return new Uint8Array(await b.arrayBuffer());
    }
  }
  const extOf = (d) => (d[0] === 0x89 ? 'png' : d[0] === 0x52 && d[8] === 0x57 ? 'webp' : 'jpg');
  function photoList(ids) {
    const list = [];
    for (const id of ids) {
      const who = (store.chars[id].settings.displayName || CHAR_BY_ID[id].name).replace(/[\\/:*?"<>|]/g, '_');
      const ref = store.refs[id];
      if (ref?.assetId) list.push({ url: ref.url || '/_blob/' + ref.assetId, base: `${who}/定妝照`, at: ref.at });
      for (const m of store.archiveFor(id)) {
        if (m.role !== 'char' || m.type !== 'photo' || m.photo?.throwback || m.deliverAt > Date.now()) continue;
        const url = m.photo?.url || (m.photo?.assetId && '/_blob/' + m.photo.assetId);
        if (url) list.push({ url, base: `${who}/${hkNow(m.deliverAt).date}_${fmtTime(m.deliverAt).replace(/\D/g, '')}`, at: m.deliverAt });
      }
    }
    return list;
  }
  async function savePhotos(ids, say) {
    const dl = await claude.use('downloads');
    if (!dl) return say('呢個畫面唔支援下載（試吓用電腦瀏覽器開）。');
    const list = photoList(ids);
    if (!list.length) return say('仲未有相。');
    const files = [], used = {};
    let bad = 0, done = 0;
    for (let i = 0; i < list.length; i += 4) {
      await Promise.all(list.slice(i, i + 4).map(async (p) => {
        try { p.data = await photoBytes(p.url); } catch (e) { bad++; console.warn('[photo dl]', e); }
        say(`準備緊 ${++done}/${list.length} 張…`);
      }));
    }
    for (const p of list) {
      if (!p.data) continue;
      const n = (used[p.base] = (used[p.base] || 0) + 1);
      files.push({ name: `${p.base}${n > 1 ? '_' + n : ''}.${extOf(p.data)}`, data: p.data, at: p.at });
    }
    if (!files.length) return say('啲相讀唔到，遲啲再試。');
    const base = `pengyou-photos-${ids.length > 1 ? 'all' : ids[0]}-${hkNow().date}`;
    const ok = `已下載 ${files.length} 張 ✓${bad ? `（有 ${bad} 張讀唔到）` : ''}`;
    try {
      await dl.save({ filename: base + '.zip', data: makeZip(files) });
      say(ok);
    } catch (err) {
      if (err?.code === 'declined') return say('取消咗。');
      if (err?.code === 'host_unavailable') return say('呢個 app 唔可以存檔，請用瀏覽器或者電腦開。');
      // 唔收 zip 嘅畫面：改用一個網頁檔，啲相全部喺入面
      console.warn('[photo zip]', err);
      try {
        const b64 = (d) => { let t = ''; for (let i = 0; i < d.length; i += 8190) t += btoa(String.fromCharCode(...d.subarray(i, i + 8190))); return t; };
        const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
        const html = `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${base}</title><style>body{background:#14181d;color:#eee;font:16px sans-serif}img{max-width:100%;display:block;margin:0 0 24px}</style>${files.map((f) => `<p>${esc(f.name)}</p><img src="data:${type[f.name.split('.').pop()]};base64,${b64(f.data)}">`).join('')}`;
        await dl.save({ filename: base + '.html', data: html });
        say(ok + '（呢度唔收 zip，改咗做網頁檔）');
      } catch (e2) {
        say(e2?.code === 'declined' ? '取消咗。' : '下載唔到：' + (e2?.message || e2?.code || ''));
      }
    }
  }

  const isRead = (m) => !!(m.readAt && m.readAt <= Date.now());
  // 同一分鐘連續幾句：淨係最尾嗰句顯示時間
  const sameBeat = (m, next) => !!next && next.role === m.role && !m.fb && fmtTime(next.deliverAt) === fmtTime(m.deliverAt) && next.deliverAt - m.deliverAt < 60000 && isRead(m) === isRead(next);
  function msgHTML(m, prev, byId, next) {
    const now = Date.now();
    const me = m.role === 'user';
    const gap = !prev || prev.role !== m.role || m.deliverAt - prev.deliverAt > 5 * 60000;
    const quoted = m.quoteId ? byId[m.quoteId] : null;
    let inner = quoted ? `<div class="quote">${escRaw(quoted.type === 'photo' ? '📷 ' + (quoted.text || '相片') : (quoted.type === 'video' ? '🎬 ' : quoted.type === 'voice' ? '🎙️ ' : '') + quoted.text)}</div>` : '';
    let cls = 'bubble';
    if (m.type === 'photo' && me) inner += `<div class="photo"><img src="${escRaw(m.url)}" alt="你 send 嘅相"></div>${m.text ? `<div class="caption">${escRaw(m.text)}</div>` : ''}`;
    else if (m.type === 'photo') inner += `${charPhotoHTML(m)}${m.text ? `<div class="caption">${escRaw(m.text)}</div>` : ''}`;
    else if (m.type === 'video') inner += `<div class="clip" aria-label="影片">▶</div><div class="caption">${escRaw(m.text)}</div>`;
    else if (m.type === 'voice') inner += voiceHTML(m);
    else if (m.type === 'sticker') { cls += ' sticker'; inner += escRaw(m.text); }
    else if (m.type === 'letter') { cls += ' letter'; inner += `<div class="lettertitle">💌 時間膠囊 · ${escRaw(fmtDay(m.letterAt || m.ts))} 寫</div><div class="lettertext">${escRaw(m.text)}</div>`; }
    else if (m.type === 'card') { cls += ' choice'; inner += cardHTML(m); }
    else inner += escRaw(m.text);
    const reacts = (m.reactions || []).filter((r) => !r.at || r.at <= now).map((r) => `<span>${esc(r.emoji)}</span>`).join('');
    const src = (m.src || []).filter((x) => /^https?:\/\//.test(x.url)).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.site)}</a>`).join(' · ');
    const read = isRead(m);
    return `<div class="row ${me ? 'me' : 'her'} ${gap ? 'gap' : ''} ${m.id === S.picked ? 'picked' : ''}" data-id="${m.id}"><div class="${cls}">${inner}</div>${reacts ? `<div class="reactions">${reacts}</div>` : ''}${src ? `<div class="src">🔎 ${src}</div>` : ''}${sameBeat(m, next) ? '' : `<div class="meta">${fmtTime(m.deliverAt)}${me ? ` <span class="ticks ${read ? 'read' : ''}">${read ? '✓✓' : '✓'}</span>` : ''}${m.fb ? '<span class="fbmark" title="你標咗唔似佢">👎</span>' : ''}</div>`}</div>`;
  }

  // 選擇卡：撳一個，或者自己打字答
  const CARD_TAG = { chapter: '📖 佢想聽你意見', date: '📍 跟住點好？', game: '🎮 你估', past: '🎞️ 佢想問你', line: '💬 佢認真問你', episode: '🎲 你話點好？', beat: '💭 佢想知你點諗', confess: '💗' };
  const FUN_TAG = { game: '🎮 即場鬥一局', route: '🔀 臨時改路線', mission: '🤫 秘密任務', meet: '👀 撞到人', trouble: '🌧️ 你話點算？' };
  function cardHTML(m) {
    const k = m.card || {};
    const st = store.chars[S.active];
    const open = cardOpen(st, m);
    const end = (k.kind === 'game' || (k.fun === 'mission' && k.picked !== 'own')) && k.picked;
    const opts = (k.options || []).map((o) => {
      const cls = end && o.id === k.answer ? 'right' : o.id === k.picked ? (end ? 'wrong' : 'on') : '';
      return `<button type="button" data-pick="${o.id}" class="${cls}" ${open ? '' : 'disabled'}>${end && o.id === k.answer ? '✓ ' : cls === 'wrong' ? '✗ ' : ''}${esc(o.label)}</button>`;
    }).join('');
    const foot = k.own ? `你答：${esc(k.own)}` : open ? (k.kind === 'game' ? '' : '或者自己打字答佢') : k.picked ? '' : '過咗喇';
    return `<div class="cardtag">${FUN_TAG[k.fun] || CARD_TAG[k.kind] || ''}</div><div class="cardq">${escRaw(m.text)}</div><div class="opts">${opts}</div>${foot ? `<div class="cardfoot">${foot}</div>` : ''}`;
  }
  function pickCard(mid, opt) {
    const id = S.active;
    if (store.personaStale[id]) return openPersonaSheet(id);
    const st = store.chars[id];
    const m = store.msgs[id].find((x) => x.id === mid);
    const res = m && applyChoice(CHAR_BY_ID[id], st, m, opt);
    if (!res) return;
    for (const mm of res.mem) addMemory(st, mm, uid8);
    st.choiceNote = res.note;
    store.saveMessages(id, [m]);
    send(res.label);
  }

  // 角色嘅相：生成咗就顯示相；生成緊／出唔到就顯示相片描述卡
  function charPhotoHTML(m, { album = false } = {}) {
    const p = m.photo || {};
    if (p.url) return `<div class="photo"><img src="${esc(p.url)}" alt="${esc(p.scene)}" loading="lazy"></div>${album ? '' : p.redo ? '<div class="genfail">🖐 重畫緊…出到先換走呢張</div>' : p.redoError ? `<div class="genfail">重畫唔到，舊相留返（${esc(p.redoError)}）</div>` : ''}`;
    if (p.status === 'generating') return `<div class="photocard pending"><div class="gen">📷 相傳送緊…</div><div class="scene">${esc(p.scene)}</div></div>`;
    const fail = p.status === 'failed' && !album ? `<div class="genfail">相出唔到${p.error ? '：' + esc(p.error) : ''} <button type="button" data-regen="${m.id}">重試</button></div>` : '';
    return `<div class="photocard"><div class="gen">相片</div><div class="scene">${esc(p.scene)}</div></div>${fail}`;
  }

  // 生成角色 send 嘅相（新相、或者重新載入之後接返）
  function startPhotos(id) {
    const c = CHAR_BY_ID[id];
    for (const m of store.msgs[id]) {
      if (m.role !== 'char' || m.type !== 'photo' || !(m.photo?.status === 'generating' || m.photo?.redo) || S.gen.has(m.id)) continue;
      const redo = m.photo.redo; // 重畫：舊相留到新相出到先換
      const age = Date.now() - (m.photo.pred?.at || redo || m.typingFrom || m.ts || 0);
      S.gen.add(m.id);
      const job = m.photo.pred && age < 15 * 60000 ? resumeCharPhoto(store, c, m) : age < 10 * 60000 ? generateCharPhoto(store, c, m) : Promise.reject(new Error('上次未生成完就熄咗頁面'));
      job
        .catch((e) => {
          console.warn('[photo]', e);
          if (redo) {
            delete m.photo.redo;
            m.photo.redoError = errText(e);
          } else {
            m.photo.status = 'failed';
            m.photo.error = errText(e);
          }
          delete m.photo.pred;
          store.saveMessages(id, [m]);
        })
        .finally(() => {
          S.gen.delete(m.id);
          if (S.active === id) renderMessages(true);
        });
    }
  }

  // ── 語音 ── 撳先播，一次一段；下面一定有文字
  const vState = { id: '', loading: '', note: {} };
  const player = new Audio();
  player.preload = 'auto';
  const durText = (n) => `0:${String(Math.round(n || 0)).padStart(2, '0')}`;
  function voiceHTML(m) {
    const v = m.voice || {};
    const on = vState.id === m.id;
    const seed = [...m.id].reduce((a, ch) => (a * 33 + ch.charCodeAt(0)) >>> 0, 7);
    const bars = Array.from({ length: 22 }, (_, i) => `<i style="height:${20 + ((seed >>> (i % 13)) * (i + 3)) % 75}%"></i>`).join('');
    const wait = v.status === 'generating';
    const label = wait ? '傳送緊' : on ? '停' : v.status === 'failed' ? '再錄' : '播放語音';
    const row = `<div class="voice${wait ? ' pending' : ''}"><button type="button" class="play" data-voice="${m.id}" aria-label="${label}" ${wait ? 'disabled' : ''}>${wait || vState.loading === m.id ? '…' : on ? '❚❚' : v.status === 'failed' ? '↻' : '▶'}</button><div class="wave" aria-hidden="true">${bars}</div><span class="dur">${v.dur ? durText(v.dur) : '🎙️'}</span></div>`;
    const note = vState.note[m.id] || (v.status === 'failed' ? `錄唔到${v.error ? '：' + v.error : ''}，撳 ↻ 再試` : '');
    return `${row}<div class="transcript">${escRaw(m.text)}${v.zh ? `<div class="zh">${esc(v.zh)}</div>` : ''}</div>${note ? `<div class="genfail">${esc(note)}</div>` : ''}`;
  }
  // 對話同「佢嘅聲」分頁一齊更新
  function paintVoice() {
    renderMessages(true);
    const box = $('#voiceTab');
    if (box && !$('#sheet').hidden) box.innerHTML = voiceTabHTML();
  }
  function stopVoice() { player.pause(); if (vState.id) { vState.id = ''; paintVoice(); } }
  player.onended = player.onerror = stopVoice;
  player.ontimeupdate = () => {
    const bars = document.querySelectorAll(`[data-voice="${vState.id}"] ~ .wave i`);
    const k = player.duration ? player.currentTime / player.duration : 0;
    bars.forEach((b, i) => b.classList.toggle('on', i / bars.length < k));
  };
  function startVoices(id) {
    const c = CHAR_BY_ID[id];
    for (const m of store.msgs[id]) {
      if (m.type !== 'voice' || m.voice?.status !== 'generating' || S.gen.has(m.id)) continue;
      S.gen.add(m.id);
      const age = Date.now() - (m.voice.retry || m.typingFrom || m.ts || 0);
      (age < 10 * 60000 ? generateVoice(store, c, m) : Promise.reject(new Error('上次未錄完就熄咗頁面')))
        .catch((e) => {
          console.warn('[voice]', e);
          m.voice.status = 'failed';
          m.voice.error = e?.code === 'response_too_large' ? '段聲太長' : errText(e).replace(/^全部模型都失敗.*/, '服務繁忙');
          store.saveMessages(id, [m]);
        })
        .finally(() => { S.gen.delete(m.id); if (S.active === id) paintVoice(); });
    }
  }
  function redoVoice(m) {
    m.voice.status = 'generating';
    m.voice.retry = Date.now();
    delete m.voice.error;
    delete vState.note[m.id];
    store.saveMessages(S.active, [m]);
    startVoices(S.active);
    paintVoice();
  }
  async function playVoice(mid) {
    let m = store.msgs[S.active].find((x) => x.id === mid) || store.archiveFor(S.active).find((x) => x.id === mid);
    if (!m || vState.loading === mid) return;
    if (vState.id === mid) return stopVoice();
    if (m.voice?.status === 'failed') {
      const id = S.active;
      m = await ensureLoaded(id, mid); // 好舊嗰段：載返對話先改得
      return m && S.active === id ? redoVoice(m) : null;
    }
    player.pause();
    vState.id = '';
    delete vState.note[mid];
    try {
      let url = cachedClip(mid);
      if (!url) {
        vState.loading = mid;
        paintVoice();
        url = await loadClip(store, m).finally(() => { vState.loading = ''; });
        if (!url) { // 太舊已經清走，或者未存到：當冇錄到，等佢自己決定再唔再錄
          m.voice.status = 'failed';
          m.voice.error = '段聲已經唔喺度';
          store.saveMessages(S.active, [m]);
          return paintVoice();
        }
      }
      player.src = url;
      vState.id = mid;
      paintVoice();
      await player.play();
    } catch (e) {
      if (vState.id !== mid && vState.id) return; // 已經轉咗播第二段
      vState.id = '';
      if (e?.name !== 'AbortError') vState.note[mid] = e?.name === 'NotAllowedError' ? '準備好喇，再撳一下就播。' : '播唔到，再撳一下試吓。';
      paintVoice();
    }
  }
  // 🖼️ 入面嘅「佢嘅聲」
  const vTab = { star: false, shown: 30 };
  const voicesOf = (id) => store.archiveFor(id).filter((m) => m.type === 'voice' && m.role === 'char' && m.deliverAt <= Date.now()).reverse();
  function voiceTabHTML() {
    const st = store.chars[S.active];
    const all = voicesOf(S.active);
    if (!all.length) return '<div class="empty">仲未有語音。同佢講「錄段聲俾我聽」，或者等佢自己錄。</div>';
    const keep = new Set(st.voiceKeep || []);
    const list = vTab.star ? all.filter((m) => keep.has(m.id)) : all;
    const card = (m) => `<div class="card vcard" data-vid="${m.id}">${voiceHTML(m)}<div class="vfoot"><span class="s">${esc(fmtDay(m.deliverAt))} ${fmtTime(m.deliverAt)}</span><button type="button" class="mini" data-vgo>返去嗰句</button><button type="button" class="vstar" data-vstar aria-pressed="${keep.has(m.id)}" aria-label="${keep.has(m.id) ? '取消收藏' : '收藏'}">${keep.has(m.id) ? '⭐' : '☆'}</button></div></div>`;
    return `<div class="vbar"><button type="button" class="mini" data-vf="" aria-pressed="${!vTab.star}">全部 ${all.length}</button><button type="button" class="mini" data-vf="1" aria-pressed="${vTab.star}">⭐ 收藏 ${all.filter((m) => keep.has(m.id)).length}</button></div>`
      + (vTab.msg ? `<p class="note" role="status">${esc(vTab.msg)}</p>` : '')
      + (list.length ? list.slice(0, vTab.shown).map(card).join('') : '<div class="empty">撳 ☆ 就可以收藏一段。</div>')
      + (list.length > vTab.shown ? '<button type="button" class="btn ghost" data-vmore>睇多啲</button>' : '')
      + `<p class="note">存低最近 ${KEEP} 段；⭐ 咗嗰啲唔會清走，每人最多 ${STARS} 段。聽返唔使錢。</p>`;
  }
  function onVoiceTab(e) {
    const id = S.active;
    const b = e.target.closest('button');
    if (!b) return;
    vTab.msg = '';
    if (b.dataset.voice) return playVoice(b.dataset.voice);
    const mid = b.closest('[data-vid]')?.dataset.vid;
    if ('vgo' in b.dataset) return jumpTo(id, mid);
    if ('vmore' in b.dataset) vTab.shown += 30;
    else if ('vf' in b.dataset) Object.assign(vTab, { star: !!b.dataset.vf, shown: 30 });
    else if ('vstar' in b.dataset) {
      const st = store.chars[id];
      const keep = st.voiceKeep || [];
      if (keep.includes(mid)) st.voiceKeep = keep.filter((x) => x !== mid);
      else if (!(st.voiceClips || []).includes(mid)) vTab.msg = '呢段聲已經清走或者未錄到，收藏唔到。撳 ↻ 重錄咗先啦。';
      else if (keep.length >= STARS) vTab.msg = `最多收藏 ${STARS} 段，取消一段先啦。`;
      else st.voiceKeep = [...keep, mid];
      store.saveChar(id);
    }
    paintVoice();
  }

  // 近排嗰幾段先攞定，撳落去即刻有聲（iPhone 要撳完馬上播）
  function warmVoices(id) {
    for (const m of store.msgs[id].filter((x) => x.type === 'voice' && x.voice?.saved && !cachedClip(x.id)).slice(-4)) loadClip(store, m).catch(() => {});
  }

  // ── 捲動：喺最底先跟住新訊息；睇緊舊嘢就停喺原位 ──
  const distBottom = () => { const b = $('#messages'); return b.scrollHeight - b.scrollTop - b.clientHeight; };
  function toBottom() { const b = $('#messages'); S.stick = true; S.fresh = 0; b.scrollTop = b.scrollHeight; onScroll(); }
  function onScroll() {
    const d = distBottom();
    S.stick = d < 80;
    if (S.stick) S.fresh = 0;
    const app = $('#app');
    // 碌上去睇舊嘢：收起角色列（兩個界線唔同，避免閃嚟閃去）
    if (d > 260) app.classList.add('compact');
    else if (d < 120) app.classList.remove('compact');
    renderJump(d);
  }
  function renderJump(d = distBottom()) {
    $('#jump').hidden = d < 200 && !S.fresh;
    $('#jumpDown').textContent = S.fresh ? `↓ ${S.fresh} 句新訊息` : '↓';
    $('#jumpDown').setAttribute('aria-label', S.fresh ? `${S.fresh} 句新訊息，去最底` : '去最底');
  }

  function renderMessages(force) {
    const id = S.active;
    const list = visible(id);
    const t = typingOf(id);
    const now = Date.now();
    const sig = `${id}|${list.length}|${t}|${list.filter((m) => m.readAt && m.readAt <= now).length}|${list.reduce((a, m) => a + (m.reactions?.filter((r) => !r.at || r.at <= now).length || 0), 0)}|${list.map((m) => (m.photoDesc ? 1 : 0) + (m.photo ? (m.photo.url ? 'u' : m.photo.status || '') : '')).join('')}`;
    if (!force && sig === S.sig) return false;
    const box = $('#messages');
    const stick = S.stick !== false;
    const top = box.scrollTop;
    const lastSeen = S.lastShown?.id === id ? S.lastShown.at : null;
    if (!stick && lastSeen != null) S.fresh = (S.fresh || 0) + list.filter((m) => m.role === 'char' && m.deliverAt > lastSeen).length;
    S.lastShown = { id, at: Math.max(0, ...list.map((m) => m.deliverAt)) };
    S.sig = sig;
    const byId = Object.fromEntries(store.msgs[id].map((m) => [m.id, m]));
    let html = store.firstChunk[id] > 0 ? '<button class="older" id="olderBtn" type="button">載入更早嘅訊息</button>' : '';
    let day = '';
    let prev = null;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const d = fmtDay(m.deliverAt);
      if (d !== day) { html += `<div class="day">${esc(d)}</div>`; day = d; prev = null; }
      html += msgHTML(m, prev, byId, list[i + 1]);
      prev = m;
    }
    if (t) html += `<div class="row her gap typingrow"><div class="bubble">${t === 'photo' ? '📷 揀緊相…' : t === 'voice' ? '🎙️ 錄緊音…' : '<span class="dots"><span></span><span></span><span></span></span>'}</div></div>`;
    box.innerHTML = html;
    const ob = $('#olderBtn');
    if (ob) ob.onclick = async () => { const h = box.scrollHeight; await store.loadOlder(id); S.stick = false; renderMessages(true); box.scrollTop = box.scrollHeight - h; };
    box.scrollTop = stick ? box.scrollHeight : top;
    renderJump();
    return true;
  }

  // 約會進行中：唔使等時鐘，撳就行下一段
  function renderDateBar() {
    const st = store.chars[S.active];
    const d = liveDate(ensureTogether(st));
    const bar = $('#datebar');
    const near = !d && nearOn(st);
    const offer = !d && !near ? arriveOffer(st) : null;
    bar.hidden = !d && !near && !offer;
    $('#dateNo').hidden = !offer;
    if (offer) {
      const info = `📍 ${offer.place}`;
      if ($('#dateInfo').textContent !== info) $('#dateInfo').textContent = info;
      if ($('#dateNext').textContent !== '當約會開始') $('#dateNext').textContent = '當約會開始';
      $('#dateNext').disabled = S.busy.has(S.active) || !!st.pending;
    }
    if (near) {
      const w = S.busy.has(S.active) || !!st.pending || st.near.leaving;
      if ($('#dateInfo').textContent !== '🏠 你哋喺埋一齊') $('#dateInfo').textContent = '🏠 你哋喺埋一齊';
      if ($('#dateNext').textContent !== '👋 我走先') $('#dateNext').textContent = '👋 我走先';
      $('#dateNext').disabled = w;
    }
    if (!d) return;
    const last = store.msgs[S.active].at(-1);
    const wait = d.push || S.busy.has(S.active) || !!st.pending || (last && last.deliverAt > Date.now());
    const info = `💞 ${d.place} · ${dateStep(d)}`;
    const label = wait && !(d.push && S.retry) ? '等佢…' : dateOver(d) ? '🏠 返屋企' : '▶ 繼續約會';
    if ($('#dateInfo').textContent !== info) $('#dateInfo').textContent = info;
    if ($('#dateNext').textContent !== label) $('#dateNext').textContent = label;
    $('#dateNext').disabled = label === '等佢…';
  }
  function dateBlock(c, st, planned = false) {
    if (store.personaStale[c.id]) return '佢仲未準備好。';
    if (heartBusy(st)) return '佢有嘢想同你認真傾，傾掂咗先出街啦。';
    if (st.conflict) return '你哋拗緊交，傾返掂先啦。';
    if (presence(c, st).status === 'asleep') return '佢瞓咗，醒咗先。';
    if (st.pending || S.busy.has(c.id)) return '佢仲有嘢未覆你，等陣先。';
    if (!planned && (STAGES[ensureBond(st).stage]?.rank || 0) < 1) return '你哋仲係啱識，傾熟啲先約得出。';
    return '';
  }
  function goDate(x) {
    const c = CHAR_BY_ID[S.active];
    const st = ensureTogether(store.chars[c.id]);
    const why = dateBlock(c, st, !!x.id && st.dates.some((d) => d.id === x.id && d.status === 'planned')); // 佢應承咗嘅就一定去得
    if (why) return openSheet('出街', `<p class="note">${esc(why)}</p>`);
    const p = presence(c, st);
    endNear(st); // 開正式約會
    if (st.arrive?.at) st.arrive.at = 0;
    if (!startDateNow(st, { ...x, doing: p.status === 'busy' ? p.activity : '' })) return;
    store.saveChar(c.id);
    closeSheet();
    toBottom();
    renderDateBar();
    process(c.id, {});
  }

  function tick() {
    if (!S.active) return;
    renderDateBar();
    const changed = renderMessages(false);
    if (changed) {
      renderHead();
      if (document.visibilityState === 'visible') markSeen();
    }
  }

  function markSeen() {
    const st = store.chars[S.active];
    const lastVisible = visible(S.active).filter((m) => m.role === 'char').pop();
    if (lastVisible && lastVisible.deliverAt > st.lastSeenAt) {
      st.lastSeenAt = Date.now();
      store.saveChar(S.active);
    }
  }

  // ── 待覆／主動／每日生活 ──
  function schedulePending(c, st) {
    const p = presence(c, st);
    const now = Date.now();
    let next;
    if (p.status === 'online') next = { mode: 'reply', dueAt: now + rand(1500, 4000) };
    else if (p.status === 'busy') next = Math.random() < (c.busyReplyChance ?? 0.25) ? { mode: 'reply', dueAt: now + rand(20000, 120000) } : { mode: 'wake', dueAt: now + rand(8, 40) * 60000 };
    else next = { mode: 'wake', dueAt: null };
    if (!st.pending || st.pending.mode === 'followup') st.pending = next; // 用戶再 send：已讀不回嘅跟進改為正常覆
    else if (st.pending.dueAt == null || (next.dueAt != null && next.dueAt < st.pending.dueAt)) st.pending = { ...st.pending, ...next };
  }

  function proactiveDue(c, st) {
    const p = presence(c, st);
    if (p.status === 'asleep' || st.pending || st.conflict || heartBusy(st) || nearOn(st) || stealOn(st) || inMeeting(store.user, st)) return false; // 開緊會：唔主動搵你
    const msgs = store.msgs[c.id];
    const last = msgs[msgs.length - 1];
    const now = Date.now();
    if (!last || now - last.deliverAt < 3 * 3600000) return false;
    if (now - st.lastProactiveAt < (7 - (st.settings.traits.initiative || 3)) * 3600000) return false;
    if (st.busy && now - st.lastProactiveAt < 12 * 3600000) return false; // 忙碌期少啲主動搵你
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
    const lastPro = [...msgs].reverse().find((m) => m.proactive);
    if (lastPro && (!lastUser || lastUser.ts < lastPro.ts)) return false; // 唔會連續 send 冇回應嘅主動訊息
    if (!msgs.some((m) => m.role === 'user')) return false; // 未傾過就唔好急住搵
    return true;
  }

  // 儀式、生日、紀念日：喺時段內，app 開住就會出現
  function specialDue(c, st) {
    const p = presence(c, st);
    if (p.status !== 'online' || st.pending || nearOn(st) || stealOn(st) || inMeeting(store.user, st)) return null;
    const msgs = store.msgs[c.id];
    if (!msgs.some((m) => m.role === 'user')) return null;
    const now = Date.now();
    const last = msgs[msgs.length - 1];
    if (last && now - last.deliverAt < 20 * 60000) return null;
    const lastUser = [...msgs].reverse().find((m) => m.role === 'user');
    const lastPro = [...msgs].reverse().find((m) => m.proactive);
    if (lastPro && (!lastUser || lastUser.ts < lastPro.ts) && now - lastPro.ts < 6 * 3600000) return null;
    if (heartBusy(st)) { // 有嘢要傾：其他嘢等陣，除咗你生日
      const sp = dueSpecial(c, st, store.user, msgs.slice(-120), now);
      return sp?.key?.startsWith('ubday-') ? sp : heartDue(c, st, store.user, now);
    }
    const bond = dueBondSpecial(c, ensureBond(st), store.user, last?.deliverAt || 0, now);
    if (st.conflict) return bond; // 拗緊交：唔會扮冇事 send 節日、回顧之類
    return dueSpecial(c, st, store.user, msgs.slice(-120), now) || bond || duePlay(c, st, store.user, now) || dueHumanSpecial(c, ensureHuman(st), store.user, msgs.slice(-300), now) || dueThrowback(c, st, store.archiveFor(c.id), now);
  }

  // 約會：唔受「20 分鐘冇人講嘢」限制（約會期間佢會主動 send 現場相）
  function dateDue(c, st) {
    if (st.pending) return null;
    if (presence(c, st).status === 'asleep') return null;
    if (!store.msgs[c.id].some((m) => m.role === 'user')) return null;
    const sp = dueDateSpecial(c, ensureTogether(st), store.user);
    if (sp?.glow && Date.now() - (store.msgs[c.id].at(-1)?.deliverAt || 0) < 15 * 60000) return null; // 散咗仲傾緊就唔使
    return sp;
  }

  function handleError(e, id) {
    console.error(e);
    const code = e?.code;
    if (code === 'not_granted' || code === 'sampling_disabled') S.error = '要允許呢個 app 使用 Claude，角色先覆到你。';
    else if (code === 'rate_limited') S.error = '你嘅 Claude 用量暫時到咗上限，遲啲再試。';
    else if (code === 'refused') S.error = '佢已讀咗，但今次冇覆（Claude 拒絕咗呢個回覆）。';
    else if (code === 'prompt_too_long') S.error = '資料太多，提示超出咗 Claude 嘅上限（已經剪到最細）。可以喺記憶頁刪走啲唔要嘅記憶再試。';
    else S.error = '頭先連 Claude 出咗問題。';
    if (['upstream_error', 'invalid_json', 'empty_completion', undefined].includes(code) || code === 'rate_limited') S.retry = id;
    renderBanner();
  }

  // 佢瞓咗嗰陣 send 相、之後閂咗 app：相唔喺記憶體，由儲存攞返
  const MAX_PICS = 3;
  async function reloadPhotos(id) {
    const msgs = store.msgs[id];
    const out = [];
    for (let i = msgs.length - 1; i >= 0 && msgs[i].role === 'user' && out.length < MAX_PICS; i--) {
      const m = msgs[i];
      if (m.type !== 'photo' || m.photoDesc || !m.url) continue;
      try {
        const r = await fetch(m.url);
        const blob = r.ok ? await r.blob() : null;
        if (blob?.type.startsWith('image/')) out.unshift({ id: m.id, blob });
      } catch (e) { console.warn('[reloadPhoto]', e); }
    }
    return out;
  }

  const pingFor = (c, st) => pingDue(c, st, store.msgs[c.id], Date.now(), { together: nearOn(st) || stealOn(st) });

  async function process(id, { open = false } = {}) {
    if (S.busy.has(id) || S.resetting.has(id) || store.personaStale[id]) return;
    const c = CHAR_BY_ID[id];
    const st = store.chars[id];
    const p = presence(c, st);
    const sample = await getSample();
    if (!sample) { S.error = '呢頁要喺 claude.ai 入面開，角色先覆到你。'; renderBanner(); return; }

    // 每日生活（佢醒咗、新一日、有傾過偈先做）
    if (open && p.status !== 'asleep' && st.life.today?.date !== hkNow().date && store.msgs[id].some((m) => m.role === 'user')) {
      S.busy.add(id);
      try { await lifeTick(store, id); } catch (e) { console.warn('[lifeTick]', e); }
      S.busy.delete(id);
    }

    let mode = null;
    let special = null;
    const pingT = Date.now();
    const duePings = pingsAt(st, pingT).length > 0;
    if (st.pending) {
      const ready = pingLive(st) || p.status !== 'asleep' && (st.pending.dueAt == null || st.pending.dueAt <= Date.now());
      if (ready) mode = st.pending.mode;
      else if (st.pending.dueAt) armTimer(id, st.pending.dueAt - Date.now());
    } else if ((special = dateDue(c, st) || pingFor(c, st) || nightDue(c, st, store.msgs[id], store.user) || specialDue(c, st))) mode = 'proactive';
    else if (open && proactiveDue(c, st)) mode = 'proactive';
    if (!mode) return;
    if (duePings) { tryPing(st); wakeForPing(c, st); }

    const pend = st.pending;
    st.pending = null;
    S.busy.add(id);
    let pics = [];
    try {
      const photoCapped = store.photoCapReached();
      const photoGen = store.user.photoGen !== false && !photoCapped && (await photoGenStatus()).ok;
      const voiceOn = store.user.voiceMsg !== false && (await photoGenStatus()).ok;
      if (special?.kind === 'throwback') {
        // 舊相回憶：send 返同一張相（唔使再生成、唔使錢）
        const t = Date.now();
        const old = special.photo;
        const tm = store.pushMessage(id, { role: 'char', type: 'photo', text: '', photo: { scene: old.photo.scene, url: old.photo.url, assetId: old.photo.assetId, showsFace: old.photo.showsFace, throwback: old.id, status: 'done' }, typingFrom: t, typingKind: 'photo', deliverAt: t + 4000, ts: t + 4000, proactive: true, reactions: [] });
        store.saveMessages(id, [tm]);
        st.lastThrowbackAt = t;
      }
      if (special?.sub === 'capsule-open' && st.capsule) {
        // 時間膠囊：先 send 封信原文
        const t = Date.now();
        const lm = store.pushMessage(id, { role: 'char', type: 'letter', text: st.capsule.text, letterAt: st.capsule.writtenAt, typingFrom: t, typingKind: 'typing', deliverAt: t + 5000, ts: t + 5000, proactive: true, reactions: [] });
        store.saveMessages(id, [lm]);
      }
      let seed = special ? special.seed + occasionExtra(st, special) + bondExtra(st, special) : pend?.seed;
      if (mode !== 'proactive') {
        // 即刻攞走：生成期間先 send 嘅相會排入下一次，唔會俾今次清走
        pics = S.images[id] || [];
        delete S.images[id];
        if (!pics.length) pics = await reloadPhotos(id);
      }
      const found = await lookNews(c, st, mode, !!(special || seed));
      if (found?.own) seed = `你啱啱睇到「${found.q}」嘅消息（見「啱啱睇到嘅真實消息」），忍唔住想同佢講。講你嘅反應，唔好淨係報料。`;
      const res = await generateReply(store, id, mode, pics.map((x) => x.blob), { photoIds: pics.map((x) => x.id), seed, sentAt: special?.kind === 'night' || special?.back ? special.at : 0, photoGen: photoGen && special?.kind !== 'night' && special?.kind !== 'ping', photoCapped, voice: { on: voiceOn, capped: store.voiceCapReached() }, ask: special?.ask || (mode === 'proactive' ? pend?.ask : null) });
      if (found?.searched && found.facts.length && res.count) tagSources(id, found.facts);
      startPhotos(id);
      startVoices(id);
      stayAwake(st);
      if (duePings && res.count && (mode !== 'proactive' || special?.kind === 'ping')) markPing(st, special, pingT);
      if (special?.kind === 'ping') store.saveChar(id);
      else if (special?.kind === 'night') { if (res.count) markNight(st, special); store.saveChar(id); }
      else if (special?.kind === 'date') { markDateSpecialDone(st, special); store.saveChar(id); }
      else if (special?.kind === 'play') {
        if (res.count) for (const mm of markPlayDone(c, st, special, { asked: res.asked, out: res.out })) addMemory(st, mm, uid8);
        store.saveChar(id);
      } else if (special?.kind === 'bond') { markBondDone(st, special); store.saveChar(id); }
      else if (special?.sub) { markHumanDone(st, special); store.saveChar(id); }
      else if (special?.kind === 'throwback') { st.occasions[special.key] = Date.now(); store.saveChar(id); }
      else if (special) { markSpecialDone(st, special); store.saveChar(id); }
      S.error = null;
      S.retry = null;
      renderBanner();
    } catch (e) {
      if (pics.length) S.images[id] = [...pics, ...(S.images[id] || [])].slice(-MAX_PICS);
      if (pend && !st.pending) st.pending = { ...pend, dueAt: Date.now() };
      handleError(e, id);
    } finally {
      S.busy.delete(id);
      store.saveChar(id);
    }
    if (st.pending) return process(id, {}); // 生成期間用戶又 send 咗
    upkeep(id);
  }

  // 背景記憶維護（每個角色一條隊）：六格摘要 → 補寫日誌 → 每週整理
  // 上網查最新消息：同對話分開問，只送公開題目
  async function lookNews(c, st, mode, busySeed) {
    const u = store.user;
    if (u.webNews === false) return null;
    const own = mode === 'proactive' && !busySeed && !st.conflict && !st.lowPoint && Math.random() < 0.4 ? ownTopic(c, st, u) : null;
    const mine = [];
    if (mode !== 'proactive') for (const m of store.msgs[c.id].slice().reverse()) { if (m.role !== 'user') break; if (m.type === 'text' && m.text) mine.unshift(m.text); }
    const text = mine.join(' ');
    if (!own && !text) return null;
    try {
      const sample = await getSample();
      const lim = await Promise.resolve(sample.limits?.()).catch(() => null);
      if (!lim?.webSearch) return null;
      const r = await lookup({ user: u, text, q: own?.q || '', ask: (p, o) => sample.json(p, o) });
      if (!r) return null;
      store.saveUser();
      if (own) { st.newsOwnAt = Date.now(); if (!r.facts.length) return null; }
      st.news = { q: r.q, at: Date.now(), facts: r.facts };
      return { ...r, own: !!own };
    } catch (e) { console.warn('[news]', e); return null; }
  }
  // 喺今次最後一個文字泡泡下面放返來源
  function tagSources(id, facts) {
    const list = store.msgs[id];
    for (let i = list.length - 1; i >= 0 && list[i].role === 'char'; i--) {
      if (list[i].type !== 'text') continue;
      list[i].src = [...new Map(facts.map((f) => [f.site, { url: f.url, site: f.site }])).values()].slice(0, 3);
      store.saveMessages(id, [list[i]]);
      return;
    }
  }

  const upkeepAt = {};
  const upkeepRun = {};
  function upkeep(id) {
    if (store.personaStale[id] || S.resetting.has(id)) return Promise.resolve();
    if (upkeepRun[id]) return upkeepRun[id];
    const throttled = Date.now() - (upkeepAt[id] || 0) < 10 * 60000;
    upkeepRun[id] = (async () => {
      try { await maybeSummarize(store, id); } catch (e) { console.warn('[summary]', e); }
      if (throttled) return;
      upkeepAt[id] = Date.now();
      if (tidyPromises(store.chars[id])) store.saveChar(id);
      try { await maybeJournal(store, id); } catch (e) { console.warn('[journal]', e); }
      try { await maybeConsolidate(store, id); } catch (e) { console.warn('[consolidate]', e); }
      try { await maybeSeason(store, id); } catch (e) { console.warn('[season]', e); }
      try { await maybeBox(store, id); } catch (e) { console.warn('[box]', e); }
      try { await maybeStale(store, id); } catch (e) { console.warn('[stale]', e); }
    })().finally(() => { delete upkeepRun[id]; });
    return upkeepRun[id];
  }

  function armTimer(id, ms) {
    clearTimeout(S.timers[id]);
    S.timers[id] = setTimeout(() => process(id, {}), Math.max(1000, Math.min(ms, 2 ** 31 - 1)));
  }

  // ── 送出 ──
  async function send(text, file, video = false) {
    const id = S.active;
    if (store.personaStale[id]) return openPersonaSheet(id);
    if (S.resetting.has(id)) return;
    const c = CHAR_BY_ID[id];
    const st = store.chars[id];
    const now = Date.now();
    const m = { role: 'user', type: 'text', text: String(text).slice(0, 4000), ts: now, deliverAt: now, reactions: [] };
    if (S.quote) m.quoteId = S.quote.id;
    S.quote = null;
    $('#quotebar').hidden = true;
    // 打「🎬 …」都得
    const clip = !file && m.text.match(/^🎬\s*(\S[\s\S]*)$/u);
    if (!file && (video || clip)) { m.type = 'video'; if (clip) m.text = clip[1]; }
    let pic = null;
    if (file) {
      const blob = await shrink(file);
      let up = null;
      try { up = await store.uploadPhoto(blob); } catch (e) { console.warn('[upload]', e); }
      m.type = 'photo';
      m.url = up?.url || URL.createObjectURL(blob);
      if (up) m.assetId = up.assetId;
      pic = blob;
    }
    const msg = store.pushMessage(id, m);
    if (pic) S.images[id] = [...(S.images[id] || []), { id: msg.id, blob: pic }].slice(-MAX_PICS);
    store.saveMessages(id, [msg]);
    const hint = detectStatusHint(msg.text, now);
    if (hint) st.userHint = hint; // 只有呢個角色知道
    const p0 = presence(c, st);
    arriveInput(st, m.type === 'text' ? m.text : '', now);
    const near = m.type === 'text' ? nearInput(st, m.text, (p0.near || p0).status, now) : nearOn(st, now) ? nearInput(st, '', 'online', now) : '';
    if (near === 'on' || near === 'steal') for (const x of CHARACTERS) if (x.id !== id && nearOn(store.chars[x.id])) { endNear(store.chars[x.id]); store.saveChar(x.id); } // 冇分身術
    schedulePending(c, st);
    if (near === 'busy' || near === 'steal') st.pending = { mode: 'reply', dueAt: now + (near === 'steal' ? rand(1200, 3000) : rand(3000, 8000)) }; // 你已經到咗門口，唔會等半個鐘
    store.saveChar(id);
    S.stick = true;
    S.fresh = 0;
    renderMessages(true);
    onScroll();
    process(id, {});
  }

  function shrink(file) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1280 / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * s);
        cv.height = Math.round(img.height * s);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        cv.toBlob((b) => resolve(b || file), 'image/jpeg', 0.85);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => resolve(file);
      img.src = URL.createObjectURL(file);
    });
  }

  // 揀咗相：先預覽，等你寫 caption，撳 ➤ 先 send
  // video：冇真片，用文字寫片入面影到咩，佢當睇咗
  function setDraft(file, video = false) {
    if (S.draft?.url) URL.revokeObjectURL(S.draft.url);
    S.draft = file ? { file, url: URL.createObjectURL(file) } : video ? { video } : null;
    $('#draft').hidden = !S.draft;
    $('#draftImg').hidden = !file;
    $('#draftVid').hidden = !video;
    $('#draftNote').innerHTML = video ? '寫條片影到咩，佢會當睇咗<small>唔使真係有片</small>' : '打句字講吓張相係咩，佢會明啲<small>唔寫都 send 得</small>';
    if (file) $('#draftImg').src = S.draft.url;
    else $('#draftImg').removeAttribute('src');
    $('#input').placeholder = file ? '呢張相係…' : video ? '片入面…' : '打字…';
  }

  function switchTo(id) {
    stopVoice();
    warmVoices(id);
    setDraft(null); // 唔好 send 錯俾第二個
    S.active = id;
    S.quote = null;
    S.sig = '';
    S.stick = true;
    S.fresh = 0;
    S.lastShown = null;
    $('#app').classList.remove('compact');
    $('#quotebar').hidden = true;
    store.user.activeChar = id;
    store.saveUser();
    renderSwitcher();
    renderHead();
    renderMessages(true);
    markSeen();
    if (store.personaStale[id]) { openPersonaSheet(id); return; }
    process(id, { open: true });
    setTimeout(() => upkeep(id), 4000);
  }

  // ── 面板 ──
  function openSheet(title, html) {
    $('#sheetTitle').textContent = title;
    $('#sheetBody').innerHTML = html;
    $('#sheet').hidden = false;
  }
  const closeSheet = () => ($('#sheet').hidden = true);

  const tabsHTML = (T, on) => `<div class="tabs" role="tablist">${T.map(([k, l]) => `<button type="button" role="tab" aria-selected="${on === k}" data-tab="${k}" class="${on === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;

  function openAlbum(tab = 'photos') {
    const c = CHAR_BY_ID[S.active];
    const st = ensureTogether(store.chars[c.id]);
    const T = [['photos', '相片'], ['byme', '你幫佢影'], ['voice', '佢嘅聲'], ['life', '佢嘅生活']];
    const tabs = tabsHTML(T, tab);
    let body = '';
    const herPhotos = store.archiveFor(c.id).filter((m) => m.deliverAt <= Date.now() && m.type === 'photo' && m.role === 'char' && !m.photo?.throwback);
    const monthOf = (m) => { const d = hkNow(m.deliverAt).date; return `${d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月`; };
    const cell = (p) => `<div data-pid="${p.id}">${charPhotoHTML(p, { album: true })}<div class="cap">${esc(p.text)}</div><div class="when">${esc(fmtDay(p.deliverAt))}</div></div>`;
    const byMonth = (list) => {
      const groups = [];
      for (const p of list.slice().reverse()) {
        const k = monthOf(p);
        if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, items: [] });
        groups[groups.length - 1].items.push(p);
      }
      return groups.map((g) => `<h3>${esc(g.k)}</h3><div class="grid">${g.items.map(cell).join('')}</div>`).join('');
    };
    if (tab === 'photos') {
      body = herPhotos.length ? byMonth(herPhotos) : '<div class="empty">仲未有相。叫佢 send，或者等佢自己分享。</div>';
      body += '<p class="note">撳開張相，下面可以話「好靚」「再影一張」「呢件衫正」，佢會記住你鍾意咩相。生成唔到嘅相以「相片描述」顯示。</p>'
        + '<h3>儲存</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" type="button" data-dlp="one">⬇︎ 下載佢全部相</button><button class="btn ghost" type="button" data-dlp="all">⬇︎ 下載六個人全部相</button></div><p class="note" id="dlpMsg" aria-live="polite">會變成一個 zip 檔，包埋定妝照。</p>';
    } else if (tab === 'byme') {
      const mine = herPhotos.filter((m) => m.photo?.byUser);
      body = mine.length ? byMonth(mine) : '<div class="empty">約會嗰陣「你幫佢影」嘅相會喺度。約佢出街先啦。</div>';
    } else if (tab === 'voice') {
      Object.assign(vTab, { star: false, shown: 30, msg: '' });
      body = `<div id="voiceTab">${voiceTabHTML()}</div>`;
    } else {
      const L = st.life;
      if (st.lowPoint) body += `<div class="card low"><div class="t">😮‍💨 佢最近：${esc(st.lowPoint.title)}</div><div class="s">第 ${st.lowPoint.day}/${st.lowPoint.days} 日</div></div>`;
      body += `<h3>今日</h3>${L.today ? `<div class="card"><div class="t">${esc(L.today.plan)}</div><div class="s">精力 ${L.today.energy}/10</div>${L.today.events.map((e) => `<div class="s">· ${esc(e)}</div>`).join('')}</div>` : '<div class="empty">今日狀態未生成（同佢傾過、佢醒咗之後會有）</div>'}`;
      body += `<h3>進行中嘅事</h3>${L.threads.filter((t) => t.status === 'active').map((t) => `<div class="card"><div class="t">${esc(t.title)}</div><div class="bar"><i style="width:${t.progress * 10}%"></i></div><div class="s">${esc(t.log[t.log.length - 1])}</div></div>`).join('')}`;
      if (L.resolved.length) body += `<h3>佢嘅人生時間線</h3><div class="timeline">${L.resolved.slice().reverse().map((t) => `<div class="card"><div class="t">${esc(t.title)} <span class="s">${esc(t.date)}</span></div><div class="s">${esc(t.outcome)}</div>${t.advice ? `<div class="s you">💬 你話過：${esc(t.advice)}</div>` : ''}</div>`).join('')}</div>`;
      if (st.busy) body = `<div class="card low"><div class="t">⏳ 佢呢排好忙：${esc(st.busy.title)}</div><div class="s">第 ${st.busy.day}/${st.busy.days} 日</div></div>` + body;
      const played = st.season?.scenes.filter((x) => x.at && x.story) || [];
      if (st.season) body += `<h3>📖 第 ${st.season.no} 季：${esc(st.season.title)}</h3>${played.length ? `<div class="timeline">${played.slice().reverse().map((x) => `<div class="card"><div class="t">${esc(x.story)}</div><div class="s">${esc(fmtDay(x.at))}</div>${x.choice ? `<div class="s you">💬 你幫佢決定：${esc(x.choice)}</div>` : ''}</div>`).join('')}</div>` : '<div class="empty">就快開始。唔使做啲咩，佢會自己同你講。</div>'}${(st.seasonLog || []).slice().reverse().map((x) => `<div class="card"><div class="t">第 ${x.no} 季：${esc(x.title)}</div>${x.log.map((l) => `<div class="s">· ${esc(l)}</div>`).join('')}</div>`).join('')}`;
      body += `<h3>佢嘅圈子</h3><div class="circle">${c.circle.map((p) => `<div class="card"><div class="t">${esc(p.name)} <span class="s">${esc(p.relation)}</span></div><div class="s">${esc(p.note)}</div>${crowdNow(c, st, p.name) ? `<div class="s you">💞 你哋一齊之後：${esc(crowdNow(c, st, p.name))}</div>` : ''}</div>`).join('')}</div>`;
      const secrets = st.revealedSecrets.map((i) => c.inner.secrets[i]?.text).filter(Boolean);
      const small = (st.open?.log || []).slice(-12).reverse();
      if (secrets.length || small.length) body += `<h3>佢同你講過嘅心事</h3>${secrets.map((s) => `<div class="card">${esc(s)}</div>`).join('')}${small.map((x) => `<div class="card"><div>${esc(x.text)}</div><div class="s">${esc(fmtDay(x.at))}</div></div>`).join('')}`;
      const rits = ritualSummary(c, st, store.msgs[c.id].slice(-200));
      if (rits.length) body += `<h3>你哋嘅習慣</h3>${rits.map((r) => `<div class="card"><div class="t">${esc(r.title)} <span class="s">${esc(r.status)}${r.answered === false ? ' · 上次你冇回應' : ''}</span></div><div class="s">${esc(r.desc)}</div></div>`).join('')}`;
      if (st.insideJokes.length) body += `<h3>你哋嘅笑話</h3>${st.insideJokes.slice(-10).map((s) => `<div class="card">${esc(s)}</div>`).join('')}`;
      body += `<h3>佢嘅日記</h3>${atLeast(st, 60) ? (L.diary.length ? L.diary.slice(-14).reverse().map((d) => `<div class="card"><div class="s">${esc(d.date)}</div>${esc(d.text)}</div>`).join('') : '<div class="empty">仲未有</div>') : '<div class="lock">🔒 佢未肯俾你睇日記。再熟啲先。</div>'}`;
    }
    openSheet(`${st.settings.displayName} · ${tab === 'voice' ? '佢嘅聲' : '相簿'}`, tabs + body);
    if (tab === 'voice') {
      $('#voiceTab').onclick = onVoiceTab;
      for (const m of voicesOf(c.id).slice(0, 4)) if (m.voice?.saved) loadClip(store, m).catch(() => {});
    }
    $('#sheetBody').querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => openAlbum(b.dataset.tab)));
    const dlps = [...$('#sheetBody').querySelectorAll('[data-dlp]')];
    dlps.forEach((b) => (b.onclick = async () => {
      const out = $('#dlpMsg');
      dlps.forEach((x) => (x.disabled = true));
      try { await savePhotos(b.dataset.dlp === 'all' ? CHARACTERS.map((x) => x.id) : [c.id], (t) => (out.textContent = t)); }
      catch (e) { console.warn('[photo dl]', e); out.textContent = '下載唔到，遲啲再試。'; }
      finally { dlps.forEach((x) => (x.disabled = false)); }
    }));
  }

  // ── 📦 我哋嘅盒仔 ──
  function boxHTML(c, st) {
    ensureBox(c, st);
    const list = st.objects.filter((o) => (o.at || 0) <= Date.now()).reverse();
    const pics = new Map(store.archiveFor(c.id).filter((m) => m.type === 'photo' && m.photo?.url).map((m) => [m.id, m]));
    const card = (o) => `<div class="card keep" data-oid="${esc(o.id)}">${pics.has(o.pid) ? charPhotoHTML(pics.get(o.pid), { album: true }) : `<div class="ico" aria-hidden="true">${esc(o.icon || '🎁')}</div>`}<div class="txt"><div class="t">${esc(o.name)}</div><div class="s">${esc(o.from || fmtDay(o.at))}</div>${o.story ? `<div>${esc(o.story)}</div>` : ''}${o.quote ? `<div class="q">${o.by === 'user' ? '你' : esc(st.settings.displayName)}：「${esc(o.quote)}」</div>` : ''}${(o.log || []).map((x) => `<div class="s">↪ ${esc(fmtDay(x.at))}：${esc(x.text)}</div>`).join('')}</div><button type="button" data-odel aria-label="拎走${esc(o.name)}">🗑</button></div>`;
    return `<h3>我哋嘅盒仔${list.length ? `（${list.length}）` : ''}</h3>${list.length ? list.map(card).join('') : '<div class="empty">仲係空嘅。你哋傾偈或者約會出現過、有意思嘅小物件，佢會自己收起。</div>'}<p class="note">唔使做任何嘢，佢自己會收。隔排佢可能會提返，件嘢都會有變化。</p>`;
  }
  function bindBox(c, st) {
    $('#sheetBody').querySelectorAll('[data-odel]').forEach((b) => (b.onclick = () => {
      if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = '確定？'; return; }
      dropObject(c, st, b.closest('.keep').dataset.oid);
      store.saveChar(c.id);
      openBond('box');
    }));
  }

  // ── ❤️ 關係：關係（階段、睇法、承諾、計劃）＋回憶（第一次、約會、地方…） ──
  function openBond(tab = 'bond') {
    const c = CHAR_BY_ID[S.active];
    const st = ensureHuman(ensureTogether(store.chars[c.id]));
    ensureBond(st);
    const tabs = tabsHTML([['bond', '關係'], ['us', '回憶'], ['box', '📦 盒仔']], tab);
    let body = '';
    if (tab === 'bond') body = bondHTML(c, st);
    else if (tab === 'box') body = boxHTML(c, st);
    else {
      const ms = st.milestones.slice().reverse();
      body += `<h3>我哋嘅第一次</h3>${ms.length ? `<div class="timeline">${ms.map((m) => `<div class="card"><div class="t">${esc(m.text)}</div><div class="s">${esc(mdLabel(m.date))}</div></div>`).join('')}</div>` : '<div class="empty">第一次 send 相、第一次傾到凌晨、第一次約會……佢都會記住。</div>'}`;
      const up = upcomingDate(st);
      const dates = st.dates.filter((d) => d.status === 'done').slice().reverse();
      body += `<h3>下次約會</h3>${up ? `<div class="card"><div class="t">${esc(mdLabel(up.day))} ${esc(up.time)} · ${esc(up.place)}</div><div class="s">${esc(up.activity)}${up.outfit.chosen ? ' · 你幫佢揀咗衫' : ''}</div>${liveDate(st) ? '<div class="s">約會緊</div>' : `<div class="acts"><button type="button" data-now="${esc(up.id)}">▶ 而家開始</button></div>`}</div>` : '<div class="empty">未約。喺對話約佢出街就得（佢會按自己性格同時間表回應）。</div>'}`;
      const calls = openPings(st).filter((p) => p.at > Date.now());
      if (calls.length) body += `<h3>佢應承咗搵你</h3>${calls.map((p) => `<div class="card"><div class="t">⏰ ${esc(mdLabel(hkNow(p.at).date))} ${esc(hkNow(p.at).time)}</div>${p.about ? `<div class="s">${esc(p.about)}</div>` : ''}<div class="acts"><button type="button" data-unping="${esc(p.id)}">唔使喇</button></div></div>`).join('')}<p class="note">閂咗 app 就冇通知，重要嘢記得自己校鬧鐘。</p>`;
      if (!liveDate(st)) {
        const ideas = st.stage === 'together' ? dateIdeas(c, st) : [];
        body += `<h3>即刻出街</h3><p class="note">唔跟時鐘：行完一段，撳「繼續約會」先去下一段，中間可以慢慢傾。</p>${ideas.length ? `<div class="ideas">${ideas.map((x, i) => `<button type="button" data-di="${i}">${esc(KIND_LABEL[x.kind])}：${esc(x.label)}${x.times ? `（${x.times} 次）` : ''}</button>`).join('')}</div>` : ''}<div class="field row"><input type="text" id="datePlace" maxlength="40" placeholder="去邊？例如：深水埗食糖水" aria-label="去邊"><button class="btn" type="button" id="dateGo">出發</button></div>`;
      }
      const debts = openDebts(st);
      if (debts.length) body += `<h3>未找數</h3>${debts.map((x) => `<div class="card"><div class="t">${x.by === 'char' ? '佢欠你' : '你欠佢'}</div><div class="s">${esc(x.what)}（${esc(mdLabel(x.day))} ${esc(x.place)}）</div><div class="acts"><button type="button" data-paid="${esc(x.id)}">✅ 找清咗</button></div></div>`).join('')}`;
      body += `<h3>我哋去過嘅約會</h3>${dates.length ? dates.map((d, i) => `<div class="card ticket"><div class="t"><span>${esc(mdLabel(d.day))} · ${esc(d.place)}</span><span class="no">No. ${String(dates.length - i).padStart(3, '0')}</span></div>${ticketLines(c, d).map(([k, v]) => `<div class="s">${k} ${esc(v)}</div>`).join('')}${d.highlight ? `<div class="s">佢記得：${esc(d.highlight)}</div>` : ''}${d.choices?.length ? `<div class="s">你揀過：${esc(d.choices.join('、'))}</div>` : ''}${d.souvenir ? `<div class="s">🎁 ${esc(d.souvenir)}</div>` : ''}</div>`).join('') : '<div class="empty">仲未有。</div>'}`;
      if (st.places.length) body += `<h3>我哋嘅地方</h3>${st.places.slice().reverse().map((p) => `<div class="card"><div class="t">📍 ${esc(p.name)} <span class="s">${p.visits} 次</span></div><div class="s">第一次：${esc(mdLabel(p.first))}${p.note ? ` · ${esc(p.note)}` : ''}</div></div>`).join('')}`;
      ensureHuman(st);
      if (st.capsule) body += `<h3>時間膠囊</h3><div class="card"><div class="t">${st.capsule.opened ? '💌 已經打開' : `🔒 ${esc(mdLabel(hkNow(st.capsule.openAt).date))} 先開得`}</div><div class="s">${esc(fmtDay(st.capsule.writtenAt))} 寫${st.capsule.opened ? '' : '，佢唔肯講寫咗咩'}</div></div>`;
      if (TEACH[c.id] && st.lessons.length) body += `<h3>佢教過你嘅${esc(TEACH[c.id].replace(/（.*）/, ''))}</h3>${st.lessons.slice().reverse().map((l) => `<div class="card"><div class="t">${esc(l.word)}</div><div class="s">${esc(l.meaning)}${l.quizzed ? ' · 考過你' : ''}</div></div>`).join('')}`;
    }
    openSheet(`${st.settings.displayName} · 我哋`, tabs + body);
    $('#sheetBody').querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => openBond(b.dataset.tab)));
    if (tab === 'bond') bindBond(c, st);
    else if (tab === 'box') bindBox(c, st);
    else {
      const body2 = $('#sheetBody');
      body2.querySelectorAll('[data-unping]').forEach((b) => (b.onclick = () => { cancelPing(st, b.dataset.unping); store.saveChar(c.id); b.closest('.card').remove(); }));
      body2.querySelectorAll('[data-now]').forEach((b) => (b.onclick = () => goDate({ id: b.dataset.now })));
      body2.querySelectorAll('[data-di]').forEach((b) => (b.onclick = () => { const x = dateIdeas(c, st)[+b.dataset.di]; goDate({ place: x.place, activity: x.note, kind: x.kind, feast: x.feast }); }));
      body2.querySelectorAll('[data-paid]').forEach((b) => (b.onclick = () => { payDebts(st, [b.dataset.paid]); store.saveChar(c.id); openBond('us'); }));
      const go = body2.querySelector('#dateGo');
      if (go) go.onclick = () => { const place = body2.querySelector('#datePlace').value.trim(); if (place) goDate({ place }); };
    }
  }

  // ── 角色換咗人：先備份，再清走舊數據 ──
  function openPersonaSheet(id) {
    const c = CHAR_BY_ID[id];
    const n = store.archiveFor(id).length;
    const html = `<div class="card"><div class="t">而家呢個位係 ${esc(c.name)}（${esc(c.fullName)}，${c.age}）：${esc(c.tagline)}</div><div class="s">你之前喺呢個位同另一個角色傾過 ${n} 個訊息，嗰啲對話、記憶、關係、日誌同定妝照同 ${esc(c.name)} 唔夾，要清走先可以同佢重新識過。其他五個角色完全唔會郁。</div></div>
      <h3>1. 先備份（建議）</h3>
      <p class="note">下載一份全部角色嘅備份（包括舊對話），永遠喺你手度。</p>
      <button class="btn" id="pzBackup" type="button">⬇︎ 下載備份</button> <span class="note" id="pzMsg"></span>
      <h3>2. 清走舊數據，同 ${esc(c.name)} 重新識過</h3>
      <p class="note">清咗就冇得返轉頭（除非你用備份檔匯入）。之後記得喺設定幫 ${esc(c.name)} 生新嘅定妝照。</p>
      <button class="btn danger" id="pzReset" type="button">清走，同 ${esc(c.name)} 重新識過</button>`;
    openSheet(`${c.name} · 新角色`, html);
    const body = $('#sheetBody');
    let backedUp = false;
    body.querySelector('#pzBackup').onclick = async () => { const r = await doBackup(); backedUp = r.ok; body.querySelector('#pzMsg').textContent = r.msg; };
    body.querySelector('#pzReset').onclick = async (e) => {
      const b = e.target;
      if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = backedUp ? '確定清走？再撳一次' : '你未備份！確定清走？再撳一次'; return; }
      b.disabled = true;
      b.textContent = '清緊…';
      try {
        await store.resetChar(id);
        closeSheet();
        renderBanner();
        renderSwitcher();
        switchTo(id);
      } catch (err) {
        console.error(err);
        b.disabled = false;
        b.textContent = '清唔到，再試';
      }
    };
  }

  // ── 用戶自己揀重新開始一個角色：三重確認 ──
  function openRestart(id, step = 1, backedUp = false) {
    const st = store.chars[id];
    const name = st.settings.displayName;
    const PHRASE = '重新開始';
    const all = store.archiveFor(id);
    const days = Math.max(1, Math.floor((Date.now() - (st.metAt || Date.now())) / 864e5) + 1);
    const cancel = '<button class="btn ghost" id="rsNo" type="button">唔清，返去</button>';
    const pages = {
      1: `<div class="card"><div class="t">會清走</div><div class="s">對話、記憶、關係同階段、約會、日誌、佢送過你嘅嘢、情節進度</div></div>
        <div class="card"><div class="t">會保留</div><div class="s">佢本身嘅性格同背景、所有主線同小插曲（由頭再行過）、你較過嘅設定、定妝照</div></div>
        <p class="note">其他五個角色完全唔會郁。如果你喺第二部機或者第二個分頁開住呢個 app，請先熄咗嗰邊。</p>
        <h3>建議先備份</h3>
        <p class="note">備份係六個角色一齊。將來匯入會取代晒六個人，唔可以淨係攞返佢一個。</p>
        <button class="btn" id="rsBackup" type="button">⬇︎ 下載備份</button> <span class="note" id="rsMsg">${backedUp ? '已下載 ✓' : ''}</span>
        <div class="rsact"><button class="btn danger" id="rsNext" type="button">我明白，繼續</button>${cancel}</div>`,
      2: `<div class="card"><div class="t">你同 ${esc(name)} 識咗 ${days} 日</div><div class="s">${all.length} 個訊息、${st.memories.length} 條記憶、${(st.dates || []).filter((d) => d.status === 'done').length} 次約會。清咗之後，佢會完全唔記得你。</div></div>
        ${backedUp ? '' : '<p class="note">⚠️ 你今次未備份，清咗就攞唔返。</p>'}
        <div class="rsact"><button class="btn danger" id="rsNext" type="button">係，我仍然要清</button>${cancel}</div>`,
      3: `<p class="note">最後一步：打「${PHRASE}」四個字先撳得。呢步之後冇得反悔。</p>
        <div class="field"><label for="rsText">打「${PHRASE}」</label><input type="text" id="rsText" autocomplete="off"></div>
        <div class="rsact"><button class="btn danger" id="rsGo" type="button" disabled>永久清走，同 ${esc(name)} 重新開始</button>${cancel}</div><p class="note" id="rsMsg"></p>`,
    };
    openSheet(`重新開始 ${name}（${step}/3）`, pages[step]);
    const body = $('#sheetBody');
    const q = (s) => body.querySelector(s);
    q('#rsNo').onclick = () => openSettings('char');
    if (step < 3) q('#rsNext').onclick = () => openRestart(id, step + 1, backedUp);
    if (step === 1) q('#rsBackup').onclick = async () => { const r = await doBackup(); backedUp ||= r.ok; if (q('#rsMsg')) q('#rsMsg').textContent = r.msg; };
    if (step < 3) return;
    const typed = () => ['重新開始', '重新开始'].includes(q('#rsText').value.trim());
    q('#rsText').oninput = () => { q('#rsGo').disabled = !typed(); };
    q('#rsGo').onclick = async () => {
      if (!typed() || S.resetting.has(id)) return;
      const go = q('#rsGo');
      const msg = q('#rsMsg');
      const no = q('#rsNo');
      go.disabled = no.disabled = q('#rsText').disabled = true;
      S.resetting.add(id); // 唔再開新嘅回覆、日誌
      clearTimeout(S.timers[id]);
      try {
        // 佢寫緊回覆／日誌就等佢寫完，唔係舊嘢會寫入新嘅開始
        msg.textContent = '等佢手頭上嘅嘢完咗先…';
        const until = Date.now() + 120000;
        while (S.busy.has(id) || upkeepRun[id]) {
          if (Date.now() > until) throw new Error('佢仲未覆完，遲啲再試');
          await new Promise((r) => setTimeout(r, 200));
        }
        msg.textContent = '清緊…';
        await store.resetChar(id, { keep: true });
        delete S.images[id];
        delete upkeepAt[id];
        S.error = S.retry = null;
        S.resetting.delete(id);
        if (S.active === id) $('#input').value = '';
        closeSheet();
        renderBanner();
        switchTo(id);
      } catch (err) {
        console.warn('[restart]', err);
        S.resetting.delete(id);
        go.disabled = no.disabled = q('#rsText').disabled = false;
        msg.textContent = `清唔到，你啲嘢仲喺度：${err?.message || err?.code || err}`;
      }
    };
  }

  // ── 除錯 ──
  function openDebugList() {
    const c = CHAR_BY_ID[S.active];
    const list = store.debugFor(c.id).slice().reverse();
    const MODE = { reply: '回覆', proactive: '主動', followup: '已讀後返嚟', wake: '醒咗覆' };
    let html = list.length ? list.map((d) => `<button type="button" class="card dbgrow" data-dbg="${d.id}"><div class="t">${esc(fmtDay(d.at))} ${esc(fmtTime(d.at))} · ${esc(MODE[d.mode] || d.mode)}</div><div class="s">${esc(budgetLabel(d.budget))}${d.out?.left_on_read ? ' · 已讀不回' : ''}</div></button>`).join('') : `<div class="empty">${store.user.debug ? '未有紀錄：同佢傾多句就有。' : '要喺設定開「除錯模式」先會記錄。'}</div>`;
    if (list.length) html += '<button class="btn ghost" id="dbgClear" type="button">清除全部除錯紀錄</button>';
    openSheet(`${store.chars[c.id].settings.displayName} · 除錯紀錄`, html);
    const body = $('#sheetBody');
    body.querySelectorAll('[data-dbg]').forEach((b) => (b.onclick = () => openDebug(b.dataset.dbg)));
    const cl = body.querySelector('#dbgClear');
    if (cl) cl.onclick = async () => { await store.clearDebug(); openDebugList(); };
  }

  function openDebug(dbgId) {
    const c = CHAR_BY_ID[S.active];
    const d = store.debugFor(c.id).find((x) => x.id === dbgId);
    if (!d) return;
    const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
    const b = d.budget;
    const o = d.out || {};
    const delta = (k, l) => (d.before?.[k] !== d.after?.[k] ? `<div>${l}：${escRaw(String(d.before?.[k] ?? '—'))} → <b>${escRaw(String(d.after?.[k] ?? '—'))}</b></div>` : '');
    const list = (title, items) => (items?.length ? `<h3>${title}</h3>${items.map((x) => `<div class="card">${escRaw(x)}</div>`).join('')}` : '');
    const kv = (title, obj) => (obj && Object.keys(obj).length ? `<h3>${title}</h3><pre class="dbgpre">${escRaw(JSON.stringify(obj, null, 1))}</pre>` : '');
    let html = `<div class="card"><div class="t">${escRaw(fmtDay(d.at))} ${escRaw(fmtTime(d.at))} · ${escRaw(d.mode)}</div><div class="s">${escRaw(budgetLabel(b))}</div></div>`;
    html += `<h3>提示入面每段</h3><div class="card dbgsec">${b.sections.map((x) => `<div><span>${escRaw(x.label)}</span><span>${kb(x.bytes)}${x.cut ? `（剪咗 ${x.cut} 字）` : ''}</span></div>`).join('')}</div>`;
    if (d.seed) html += `<h3>今次嘅話題種子</h3><div class="card">${escRaw(d.seed)}</div>`;
    const changes = ['affinity:親密', 'trust:信任', 'know:了解', 'rely:默契', 'stage:階段', 'mood:心情', 'conflict:拗緊交'].map((x) => delta(...x.split(':'))).join('');
    html += `<h3>關係同心情變化</h3><div class="card">${changes || '冇變'}</div>`;
    html += `<h3>佢睇咗嘅記憶（${d.memories.length}）</h3><div class="card dbgmem">${d.memories.map((m) => `<div>${m.pinned ? '📌 ' : ''}#${escRaw(m.id)} ${escRaw(m.text)}</div>`).join('') || '冇'}</div>`;
    html += `<div class="card"><div class="s">日誌：${d.journals.length ? escRaw(d.journals.join('、')) : '冇'} · 翻查舊對話：${d.archive} 段</div></div>`;
    html += list('佢記低嘅新記憶', o.new_memories) + list('標做過時', o.outdated) + list('跟進咗', o.followed) + list('人物表更新', o.people) + list('進行中嘅事', o.events) + list('故事線', o.threads);
    html += kv('關係欄位', o.bond) + kv('章節／遊戲', o.play) + kv('生活欄位', o.life_extras) + kv('約會', o.date_plan);
    if (o.left_on_read) html += `<h3>已讀不回</h3><div class="card">${escRaw(o.reason || '')}</div>`;
    html += `<details><summary>原始回覆 JSON</summary><pre class="dbgpre">${escRaw(d.raw || '')}</pre></details>`;
    const lp = store.lastPrompt[c.id];
    html += lp?.id === d.id ? `<details><summary>完整提示（${kb(b.bytes)}，只有今次開 app 最新嗰次有）</summary><pre class="dbgpre">${esc(lp.text)}</pre></details>` : '<p class="note">完整提示只會保留今次開 app 之後最新嗰次回覆。</p>';
    html += '<button class="btn ghost" id="dbgBack" type="button">← 全部紀錄</button>';
    openSheet(`${store.chars[c.id].settings.displayName} · 點解佢咁講`, html);
    $('#sheetBody').querySelector('#dbgBack').onclick = () => openDebugList();
  }

  // ── 關係 tab 內容 ──
  // 你撳想玩：佢即刻（或者醒咗、得閒）出題
  function startGame() {
    const id = S.active;
    if (store.personaStale[id]) return openPersonaSheet(id);
    const c = CHAR_BY_ID[id];
    const st = ensurePlay(ensureBond(store.chars[id]));
    const why = st.conflict || heartBusy(st) ? '佢而家冇心情玩，傾掂咗先。' : st.pending || S.busy.has(id) ? '佢仲有嘢未覆你，等陣先。' : presence(c, st).status === 'asleep' ? '佢瞓咗，醒咗先玩。' : '';
    if (why) return openSheet('🎮 ' + GAMES[id].title, `<p class="note">${why}</p>`);
    closeSheet();
    st.pending = { mode: 'proactive', dueAt: Date.now(), ...gameStart(c, st) };
    store.saveChar(id);
    toBottom();
    process(id, {});
  }

  function playHTML(c, st) {
    ensurePlay(st);
    let h = '';
    const g = GAMES[c.id];
    const n = st.gameStats;
    if (st.stage === 'together') h += `<h3>我哋拍緊拖</h3><div class="card"><div class="t">💗 第 ${Math.floor((Date.now() - st.togetherAt) / 86400000) + 1} 日</div><div class="s">${esc(mdLabel(hkNow(st.togetherAt).date))} 開始</div>${st.couple?.habits.length ? `<div class="s">你哋嘅習慣：${esc(st.couple.habits.map((x) => x.text).join('；'))}</div>` : ''}${st.couple?.left.length ? `<div class="s">佢留喺你度：${esc(st.couple.left.map((x) => x.text).join('、'))}</div>` : ''}<div class="acts"><button type="button" id="uncouple">做返朋友</button></div></div>`;
    else if (st.friendOnly) h += `<div class="card"><div class="s">你講過想做好朋友，佢唔會再表白。</div><div class="acts"><button type="button" id="reopen">我改變主意</button></div></div>`;
    else if (STAGES[st.stage]?.rank === 3) h += `<p class="note">${st.settings.spicy ? '再熟啲、一齊經歷多啲，佢可能會有嘢想同你講。你亦可以自己開口。' : '想有機會行前一步：⚙️ 設定開「曖昧玩笑」。唔開就一直做知己。'}</p>`;
    const ch = st.chapter;
    if (ch || st.chaptersDone.length) {
      h += '<h3>佢人生嘅大事</h3>';
      if (ch) h += `<div class="card"><div class="t">📖 ${esc(ch.title)}</div><div class="steps">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < ch.step ? 'on' : ''}"></i>`).join('')}</div><div class="s">${ch.waiting ? '等緊你意見' : ch.choices.length ? `你同佢講：${esc(ch.choices.map((x) => x.label).join('；'))}` : '進行中，過幾日會有下文'}</div></div>`;
      h += st.chaptersDone.slice().reverse().map((x) => `<div class="card"><div class="t">${esc(x.title)}</div>${x.log?.length ? `<div class="s">${x.log.map(esc).join(' → ')}</div>` : ''}<div class="s">${x.by === 'user' ? `你話：${esc(x.choice)}` : '佢自己決定'} → ${esc(x.outcome)}</div></div>`).join('');
    } else if ((STAGES[st.stage]?.rank || 0) < 3) h += '<p class="note">去到知己，佢人生嘅大事會搵你商量，你嘅意見會真係改變佢。</p>';
    if (c.past && (st.past?.step || st.past?.off)) h += `<h3>佢同 ${esc(c.past.ex)}</h3><div class="card">${st.past.log.length ? `<div class="s">${st.past.log.map(esc).join(' → ')}</div>` : ''}<div class="s">${st.past.off ? '你話過唔想再講，佢唔會提。' : `佢耐唔耐會講吓 ${esc(c.past.ex)}，亦想聽你講。唔想傾可以叫停，佢唔會介意。`}</div><div class="acts"><button type="button" id="pastBtn">${st.past.off ? '可以講返' : '唔想再講'}</button></div></div>`;
    h += `<h3>一齊玩</h3><div class="card"><div class="t">🎮 ${esc(g.title)}</div><div class="s">${esc(g.desc)}${n.win + n.lose ? ` · ${g.free ? `過關 ${n.win} 次，共 ${n.win + n.lose} 次` : `估中 ${n.win}／${n.win + n.lose}`}` : ''}</div><div class="acts"><button type="button" id="playGame">開始</button></div></div>`;
    return h;
  }

  function bondHTML(c, st) {
    const b = st.bond;
    const s = STAGES[st.stage] || STAGES.new;
    const days = Math.max(0, Math.floor((Date.now() - (st.metAt || Date.now())) / 86400000));
    const bar = (l, v) => `<div class="bondrow"><span>${l}</span><div class="bar"><i style="width:${v}%"></i></div></div>`;
    let h = `<h3>我哋嘅關係</h3><div class="card"><div class="t">${esc(s.label)} <span class="s">識咗 ${days} 日${petLabel(c, st, store.user) || st.nickname ? ` · 佢叫你「${esc(petLabel(c, st, store.user) || st.nickname)}」` : ''}${herLabel(st) ? ` · 你叫佢「${esc(herLabel(st))}」` : ''}</span></div>`;
    if (!st.settings.realism) h += bar('信任', b.trust) + bar('親密', st.affinity) + bar('了解', b.know) + bar('默契', b.rely);
    if (st.conflict) h += `<div class="s warn">😤 拗緊交：${esc(st.conflict.topic)}</div>`;
    if (heartBusy(st)) h += `<div class="s warn">${st.heart.talk.state === 'space' ? '🌙 佢想靜一靜，之後會自己搵返你' : '💬 佢有嘢想同你傾'}：${esc(st.heart.talk.topic)}</div>`;
    h += '</div>';
    const hurts = hurtList(st);
    if (hurts.length) h += `<h3>佢講過介意</h3>${hurts.map((x) => `<div class="card"><div>${esc(x.topic)}</div><div class="s">${x.quotes.map((q) => `「${esc(q)}」`).join(' ')}</div><div class="acts"><button type="button" data-hurt="${esc(x.id)}">佢誤會咗</button></div></div>`).join('')}`;
    h += playHTML(c, st);
    const th = st.theories.filter((t) => t.status !== 'wrong').slice().reverse();
    h += `<h3>佢眼中嘅你</h3>${th.length ? th.map((t) => `<div class="card theory" data-th="${t.id}"><div>${t.status === 'confirmed' ? '✓ ' : '🤔 '}${esc(t.text)}</div>${t.status === 'guess' ? '<div class="acts"><button type="button" data-res="confirmed">👍 啱</button><button type="button" data-res="wrong">👎 唔係</button></div>' : ''}</div>`).join('') : '<div class="empty">佢會慢慢對你有自己嘅睇法，會喺度出現。</div>'}`;
    const prs = st.userPromises.filter((p) => p.status === 'open');
    const donePr = st.userPromises.filter((p) => p.status !== 'open').slice(-5).reverse();
    if (prs.length || donePr.length) {
      h += `<h3>你應承過佢</h3>${prs.map((p) => `<div class="card promise" data-pr="${p.id}"><div>${esc(p.text)}${p.due ? ` <span class="s">${esc(p.due)}</span>` : ''}</div><div class="acts"><button type="button" data-res="kept">✓ 做咗</button><button type="button" data-res="dropped">✕ 唔做喇</button></div></div>`).join('')}`;
      h += donePr.map((p) => `<div class="card dim"><div class="s">${p.status === 'kept' ? '✓' : p.status === 'broken' ? '✗' : '—'} ${esc(p.text)}${p.faded ? '（淡咗，佢唔會再追）' : ''}</div></div>`).join('');
    }
    const projs = st.projects.filter((p) => p.status === 'active');
    const doneP = st.projects.filter((p) => p.status === 'done').slice(-5).reverse();
    h += `<h3>一齊做</h3>${projs.map((p) => `<div class="card"><div class="t">${esc(p.title)} <span class="s">${p.progress}${p.total ? `/${p.total}` : ''} ${esc(p.unit)}</span></div>${p.total ? `<div class="bar"><i style="width:${Math.round((p.progress / p.total) * 100)}%"></i></div>` : ''}${p.log.length ? `<div class="s">${esc(p.log[p.log.length - 1].text)}</div>` : ''}</div>`).join('')}`;
    h += doneP.map((p) => `<div class="card dim"><div class="s">🏁 ${esc(p.title)}</div></div>`).join('');
    if (projs.length < 3) {
      h += `<div class="ideas">${(PROJECT_IDEAS[c.id] || []).filter((i) => !projs.some((p) => p.title === i.title)).map((i, n) => `<button type="button" data-idea="${n}">＋ ${esc(i.title)}</button>`).join('')}</div>
        <div class="field row"><input type="text" id="projTitle" maxlength="60" placeholder="或者自己諗：例如「一齊睇晒《xxx》」" aria-label="自訂計劃"><button class="btn" type="button" id="projGo">開始</button></div>`;
    }
    if (st.growth.length) h += `<h3>佢因為你而變咗</h3>${st.growth.slice().reverse().map((g) => `<div class="card"><div>${esc(g.text)}</div><div class="s">${esc(mdLabel(g.date))}</div></div>`).join('')}`;
    return h;
  }

  function bindBond(c, st) {
    const body = $('#sheetBody');
    const id = c.id;
    body.querySelector('#playGame').onclick = startGame;
    body.querySelectorAll('[data-hurt]').forEach((b) => { b.onclick = () => { if (dropHurt(st, b.dataset.hurt)) st.choiceNote = '佢話之前有句說話係你誤會咗，你信佢，件事過咗，唔使再提。'; store.saveChar(id); openBond('bond'); }; });
    const un = body.querySelector('#uncouple');
    if (un) un.onclick = () => {
      if (!un.dataset.sure) { un.dataset.sure = '1'; un.textContent = '真係？再撳一次確定'; return; }
      endTogether(st);
      st.choiceNote = '佢啱啱決定同你做返朋友。你會唔開心，但尊重，唔好求佢、唔好令佢內疚。';
      store.saveChar(id);
      openBond('bond');
    };
    const pb = body.querySelector('#pastBtn');
    if (pb) pb.onclick = () => { applyPast(c, st, st.past.off ? 'resume' : 'stop'); store.saveChar(id); openBond('bond'); };
    const re = body.querySelector('#reopen');
    if (re) re.onclick = () => { st.friendOnly = false; st.confess = { askedAt: 0, retryAt: 0 }; store.saveChar(id); openBond('bond'); };
    body.querySelectorAll('.theory [data-res]').forEach((b) => (b.onclick = () => {
      checkTheory(st, b.closest('.theory').dataset.th, b.dataset.res, { byUser: true });
      store.saveChar(id);
      openBond('bond');
    }));
    body.querySelectorAll('.promise [data-res]').forEach((b) => (b.onclick = () => {
      settleUserPromise(st, b.closest('.promise').dataset.pr, b.dataset.res, { byUser: true });
      store.saveChar(id);
      openBond('bond');
    }));
    const begin = (idea) => {
      const p = startProject(st, { ...idea, by: 'user' });
      if (!p) return;
      if (!st.pending) st.pending = { mode: 'proactive', dueAt: Date.now(), seed: `用戶啱啱喺 app 揀咗同你一齊「${p.title}」${p.total ? `（目標 ${p.total} ${p.unit}）` : ''}。用你性格回應（開心、寸、認真都得），傾吓點開始、幾時做；可以定個你哋嘅時間。已經開始咗，今次 bond.project 唔使填 start。` };
      store.saveChar(id);
      openBond('bond');
      process(id, {});
    };
    body.querySelectorAll('[data-idea]').forEach((b) => (b.onclick = () => {
      const list = (PROJECT_IDEAS[id] || []).filter((i) => !st.projects.some((p) => p.status === 'active' && p.title === i.title));
      begin(list[+b.dataset.idea]);
    }));
    const go = body.querySelector('#projGo');
    if (go) go.onclick = () => { const t = body.querySelector('#projTitle').value.trim(); if (t) begin({ kind: 'custom', title: t, total: 0 }); };
  }

  const SUM = { aboutUser: '關於佢（你）', us: '我哋之間', promises: '承諾同計劃', recentLife: '最近生活', myself: '我自己嘅事', photoMemories: '相片回憶' };
  const CAT = { user_fact: '關於你', preference: '喜好', event: '事件', promise: '承諾', us: '我哋', inside_joke: '笑話', my_life: '佢嘅事', fact: '事實' };

  const MEM_NOTE = '所有訊息都會保存。每次回覆佢睇到最近 120 個泡泡、六格摘要、📌 置頂嘅記憶，同按相關性、重要性、新近度揀出嘅記憶（合共最多 64 條）；你提起舊嘢（例如「記唔記得上次……」）佢會翻查舊對話。佢會記低要跟進嘅日子（例如你面試嗰日），到時問你結果；過時嘅記憶會變灰、唔再用，你可以還原。🛡 係敏感、健康、重要日子呢類，每次都會帶住。你改變咗嘅嘢，佢會記得以前點；🤔 係佢自己估，唔會當事實。佢每晚會寫一篇日誌（你問「琴日／上個禮拜／3月5號講過咩」佢翻得返），記住你生活入面嘅人同事，每個禮拜整理一次記憶（合併重複、標走過時；📌 唔會郁）。';

  function memRowHTML(m) {
    const meta = `${CAT[m.category] || esc(m.category)} · ${'★'.repeat(m.importance)}${m.outdated ? ' · 已過時' : ''}`;
    const more = (m.src === 'guess' && !m.outdated ? '<div class="s guess">🤔 佢估嘅，未證實 <button type="button" data-true>✓ 啱</button></div>' : '')
      + (m.feel ? `<div class="s">💭 ${esc(m.feel)}</div>` : '')
      + (m.hist?.length ? `<div class="s">↩︎ 以前：${m.hist.map((h) => `${esc(h.text)}（${esc(mdLabel(hkNow(h.at).date))}）`).join('；')}</div>` : '')
      + (!m.outdated && !m.pinned && isCore(m) ? '<div class="s">🛡 一定記得 <button type="button" data-uncore>唔使</button></div>' : '');
    const due = m.due && !m.followed ? `<div class="due">⏰ ${esc(m.due)} 會問你</div>` : '';
    const when = `<div class="s when">${esc(memStamp(m))}</div>`;
    return `<div class="card mem ${m.outdated ? 'outdated' : ''} ${m.pinned ? 'pinned' : ''}" data-mid="${m.id}"><div class="txt"><div class="cat">${meta}</div><div contenteditable="true" class="mtext">${esc(m.text)}</div>${due}${more}${when}</div>${m.outdated ? '<button data-restore type="button" title="還原">↺</button>' : ''}<button data-pin type="button" class="${m.pinned ? 'on' : ''}" title="置頂：一定記住">📌</button><button data-save type="button" title="儲存">💾</button><button data-del type="button" title="刪除">🗑️</button></div>`;
  }

  // ── 「唔似佢」 ──
  function setFeedback(m, reason, note = '') {
    const st = store.chars[S.active];
    st.feedback = (st.feedback || []).filter((f) => f.messageId !== m.id);
    if (reason) {
      st.feedback.push({ messageId: m.id, text: m.text || m.photo?.scene || '', reason, note: note.slice(0, 120), ts: Date.now() });
      st.feedback = st.feedback.slice(-30);
      m.fb = reason;
    } else delete m.fb;
    store.saveChar(S.active);
    store.saveMessages(S.active, [m]);
    renderMessages(true);
  }

  function openFeedback(m) {
    const st = store.chars[S.active];
    const html = `<div class="card"><div class="s">佢講：</div>${escRaw(m.text || m.photo?.scene || '')}</div>
      <h3>點解唔似佢？</h3>
      <div class="field"><label for="fbNote">補充（可選，例如「佢唔會咁肉麻」）</label><input type="text" id="fbNote" maxlength="120"></div>
      <div class="fbreasons">${Object.entries(FEEDBACK_REASONS).map(([k, l]) => `<button type="button" data-reason="${k}">${l}</button>`).join('')}</div>
      <p class="note">佢之後回覆會避開你標過嘅講法（記住最近 8 個）。</p>`;
    openSheet(`${st.settings.displayName} · 唔似佢`, html);
    const body = $('#sheetBody');
    body.querySelectorAll('[data-reason]').forEach((b) => (b.onclick = () => { setFeedback(m, b.dataset.reason, body.querySelector('#fbNote').value); closeSheet(); }));
  }

  // 分頁面板：全部畫晒，轉 tab 只係收埋／顯示，未儲存嘅輸入唔會冇咗
  const panelsHTML = (tab, P) => tabsHTML(P.map(([k, l]) => [k, l]), tab) + P.map(([k, , inner]) => `<section data-panel="${k}" ${k === tab ? '' : 'hidden'}>${inner}</section>`).join('');
  function bindPanels(body) {
    body.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => {
      body.querySelectorAll('[data-panel]').forEach((x) => (x.hidden = x.dataset.panel !== b.dataset.tab));
      body.querySelectorAll('[data-tab]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
      body.scrollTop = 0;
      body.querySelector(`[data-panel="${b.dataset.tab}"] input[type=search]`)?.focus();
    }));
  }

  // ── 搵舊對話 ──
  function findMessages(id, q) {
    const now = Date.now();
    q = q.trim().toLowerCase();
    if (!q) return [];
    return store.archiveFor(id).filter((m) => m.deliverAt <= now && `${m.text || ''} ${m.photoDesc || ''} ${m.voice?.zh || ''}`.toLowerCase().includes(q)).reverse();
  }
  function renderFind(id, q) {
    const out = $('#findOut');
    const hits = findMessages(id, q);
    const name = store.chars[id].settings.displayName;
    const mark = (t) => {
      const i = t.toLowerCase().indexOf(q.trim().toLowerCase());
      if (i < 0) return esc(t.slice(0, 80));
      const from = Math.max(0, i - 20);
      const end = i + q.trim().length;
      return `${from ? '…' : ''}${escRaw(t.slice(from, i))}<mark>${escRaw(t.slice(i, end))}</mark>${escRaw(t.slice(end, end + 50))}${t.length > end + 50 ? '…' : ''}`;
    };
    out.innerHTML = !q.trim() ? '' : !hits.length ? '<div class="empty">搵唔到。試吓短啲或者第二個講法。</div>'
      : `<p class="note">${hits.length} 句${hits.length > 60 ? '，顯示最近 60 句' : ''}，撳一句跳返去。</p>` + hits.slice(0, 60).map((m) => `<button type="button" class="card hit" data-go="${m.id}"><span class="s">${m.role === 'user' ? '你' : esc(name)} · ${esc(fmtDay(m.deliverAt))} ${fmtTime(m.deliverAt)}</span><span class="hittext">${m.type === 'photo' ? '📷 ' : m.type === 'voice' ? '🎙️ ' : ''}${mark([m.text, m.photoDesc, m.voice?.zh].find((t) => (t || '').toLowerCase().includes(q.trim().toLowerCase())) || m.text || '')}</span></button>`).join('');
    out.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => jumpTo(id, b.dataset.go)));
  }
  // 太舊嘅未載入：逐份載返
  async function ensureLoaded(id, mid) {
    while (!store.msgs[id].some((m) => m.id === mid) && store.firstChunk[id] > 0) if (!(await store.loadOlder(id))) break;
    return store.msgs[id].find((m) => m.id === mid) || null;
  }
  async function jumpTo(id, mid) {
    await ensureLoaded(id, mid);
    if (S.active !== id) return;
    closeSheet();
    S.stick = false;
    renderMessages(true);
    const row = $('#messages').querySelector(`.row[data-id="${CSS.escape(mid)}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'center' });
    row.classList.add('flash');
    setTimeout(() => row.classList.remove('flash'), 2000);
    onScroll();
  }

  function openMemory(tab = 'mem', shown = 200) {
    const id = S.active;
    const st = store.chars[id];
    const by = store.user.memSort === 'date' ? 'date' : 'recent';
    const mems = sortMemories(st.memories, by);
    const sortHTML = `<div class="chips memsort" role="group" aria-label="記憶點排">${[['recent', '最近更新'], ['date', '按日期']].map(([k, l]) => `<button type="button" data-sort="${k}" class="${k === by ? 'on' : ''}" aria-pressed="${k === by}">${l}</button>`).join('')}</div>`;
    const ppl = [...(st.people || [])].sort((a, b) => (a.lastMentioned < b.lastMentioned ? 1 : -1));
    const evs = (st.events || []).filter((e) => e.status !== 'done');
    const js = Object.values(store.journalsFor(id)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 14);
    const lastC = (st.consolidations || []).slice(-1)[0];
    const memHTML = (mems.length ? `<p class="note">記住咗 ${mems.length} 條（最多 ${MEMORY_MAX} 條；滿咗先會刪過時同低星嘅，📌 同 🛡 唔會刪）</p>` + sortHTML + mems.slice(0, shown).map(memRowHTML).join('') + (mems.length > shown ? `<button class="btn" id="memMore" type="button">睇多啲（仲有 ${mems.length - shown} 條）</button>` : '') : '<div class="empty">仲未有記憶。多啲同佢傾，佢會自己記低。</div>')
      + (lastC ? `<p class="note">上次整理記憶：${esc(lastC.date)}（合併 ${lastC.removed} → ${lastC.merged} 條，標走過時 ${lastC.outdated} 條）</p>` : '') + `<p class="note">${MEM_NOTE}</p>`;
    const pplHTML = '<h3>你生活入面嘅人</h3>'
      + (ppl.length ? ppl.map((p) => `<div class="card person" data-pi="${esc(p.name)}"><b>${esc(p.name)}</b>${p.relation && p.relation !== p.name ? ` <span class="s">${esc(p.relation)}</span>` : ''}<div class="s">${esc(p.notes.slice(-3).map((n) => n.text).join('；') || '—')}</div><button type="button" class="mini" data-pdel>刪</button></div>`).join('') : '<div class="empty">你提起老闆、同事、屋企人，佢會記低。</div>')
      + (evs.length ? '<h3>你進行中嘅事</h3>' + evs.map((e) => `<div class="card"><b>${esc(e.title)}</b>${e.when ? ` <span class="s">${esc(e.when)}</span>` : ''}<div class="s">${esc(e.note || '')}</div></div>`).join('') : '');
    const jHTML = js.length ? js.map((j) => `<div class="card journal"><div class="s">${esc(j.date)}${j.mood ? ` · 你：${esc(j.mood)}` : ''}</div>${esc(j.text)}</div>`).join('') : '<div class="empty">每晚傾完，第二日佢會補寫一篇。</div>';
    const sumHTML = '<p class="note">佢腦入面嘅六格，傾得多會自動更新，你都可以自己改。</p>'
      + Object.entries(SUM).map(([k, l]) => `<div class="field"><label for="sum-${k}">${l}</label><textarea id="sum-${k}" data-sum="${k}">${esc(st.summary[k])}</textarea></div>`).join('')
      + '<button class="btn" id="saveSummary" type="button">儲存摘要</button>';
    const findHTML = '<div class="field"><label for="findText">搵你同佢講過嘅嘢</label><input type="search" id="findText" placeholder="例如：凍檸茶" autocomplete="off" enterkeyhint="search"></div><div id="findOut" aria-live="polite"></div>';
    const html = panelsHTML(tab, [['mem', '記憶', memHTML], ['find', '🔍 搵對話', findHTML], ['ppl', '人物', pplHTML], ['jour', '日誌', jHTML], ['sum', '摘要', sumHTML]]);
    openSheet(`${st.settings.displayName} · 記憶`, html);
    const body = $('#sheetBody');
    bindPanels(body);
    body.querySelectorAll('[data-sort]').forEach((b) => (b.onclick = () => {
      if (b.dataset.sort === by) return;
      store.user.memSort = b.dataset.sort;
      store.saveUser();
      openMemory('mem');
      $('#sheetBody').querySelector(`[data-sort="${b.dataset.sort}"]`)?.focus();
    }));
    body.querySelector('#memMore')?.addEventListener('click', () => { const y = body.scrollTop; openMemory('mem', shown + 200); $('#sheetBody').scrollTop = y; });
    let ft;
    body.querySelector('#findText').oninput = (e) => { clearTimeout(ft); const q = e.target.value; ft = setTimeout(() => renderFind(id, q), 200); };
    if (tab === 'find') body.querySelector('#findText').focus();
    body.querySelector('#saveSummary').onclick = (e) => {
      body.querySelectorAll('[data-sum]').forEach((t) => (st.summary[t.dataset.sum] = fromYou(st.summary[t.dataset.sum], t.value).slice(0, 2000)));
      store.saveChar(id);
      e.target.textContent = '已儲存 ✓';
    };
    body.querySelectorAll('.person [data-pdel]').forEach((b) => (b.onclick = () => {
      if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = '確定？'; return; }
      const name = b.closest('.person').dataset.pi;
      st.people = st.people.filter((p) => p.name !== name);
      store.saveChar(id);
      b.closest('.person').remove();
    }));
    body.querySelectorAll('.mem').forEach((row) => {
      const m = st.memories.find((x) => x.id === row.dataset.mid);
      row.querySelector('[data-save]').onclick = (e) => { m.text = fromYou(m.text, row.querySelector('.mtext').textContent.trim()).slice(0, 500); m.updated = Date.now(); store.saveChar(id); e.target.textContent = '✓'; };
      row.querySelector('[data-true]')?.addEventListener('click', (e) => { m.src = 'said'; store.saveChar(id); e.target.closest('.s').remove(); });
      row.querySelector('[data-uncore]')?.addEventListener('click', (e) => { m.core = false; store.saveChar(id); e.target.closest('.s').remove(); });
      row.querySelector('[data-pin]').onclick = (e) => {
        m.pinned = !m.pinned;
        if (m.pinned) m.outdated = false;
        m.updated = Date.now();
        store.saveChar(id);
        e.target.classList.toggle('on', m.pinned);
        row.classList.toggle('pinned', m.pinned);
        row.classList.toggle('outdated', !!m.outdated);
      };
      row.querySelector('[data-restore]')?.addEventListener('click', (e) => { m.outdated = false; store.saveChar(id); row.classList.remove('outdated'); e.target.remove(); });
      row.querySelector('[data-del]').onclick = (e) => {
        if (e.target.dataset.confirm !== '1') { e.target.dataset.confirm = '1'; e.target.textContent = '確定？'; return; }
        st.memories = st.memories.filter((x) => x.id !== m.id);
        store.saveChar(id);
        row.remove();
      };
    });
  }

  function openSettings(tab = 'char') {
    const id = S.active;
    const c = CHAR_BY_ID[id];
    const st = store.chars[id];
    const s = st.settings;
    const u = store.user;
    const panel = (k, inner) => `<section data-panel="${k}" ${k === tab ? '' : 'hidden'}>${inner}</section>`;
    const html = tabsHTML([['char', '呢個角色'], ['me', '我'], ['photo', '相片、語音'], ['adv', '進階']], tab) + panel('char', `<h3>${esc(c.fullName)} · ${c.age} · ${esc(c.langLabel)}</h3>
      <div class="field"><label for="setName">顯示名</label><input type="text" id="setName" value="${escRaw(s.displayName)}"></div>
      <div class="field"><label for="setCall">佢點叫你（留空 = 佢自己決定）</label><input type="text" id="setCall" value="${escRaw(s.callUser)}"></div>
      <h3>性格底座（喺原本性格上微調）</h3>
      ${TRAITS.map(([k, l]) => `<div class="slider"><span>${l}</span><input type="range" min="1" max="5" step="1" data-trait="${k}" value="${s.traits[k]}" aria-label="${l}"><span>${s.traits[k]}</span></div>`).join('')}
      <label class="toggle"><span>真實模式<small>隱藏親密度同心情；快捷句預設收埋（撳 💬 開返）</small></span><input type="checkbox" id="setReal" ${s.realism ? 'checked' : ''}></label>
      <label class="toggle"><span>曖昧玩笑<small>佢會撩你、講雙關同意有所指嘅說話（唔會露骨）。要熟到某個程度先會主動；佢心情差、病咗唔會。開咗之後，💬 快捷句會有 💗 曖昧句俾你撳。（即時生效）</small></span><input type="checkbox" id="setSpicy" ${s.spicy ? 'checked' : ''}></label>
      <div style="margin-top:14px"><button class="btn" id="saveChar" type="button">儲存</button></div>
      <h3>重新開始</h3>
      <p class="note">淨係清走你同 ${esc(s.displayName)} 嘅對話、記憶、關係同日誌，由啱識重新嚟過。其他角色唔受影響。撳咗仲會問你三次先清。</p>
      <button class="btn danger" id="restartChar" type="button">重新開始呢個角色…</button>`) + panel('me', `
      <h3>關於你（六個角色都知道）</h3>
      <div class="field"><label for="uName">你嘅名</label><input type="text" id="uName" value="${escRaw(u.name)}"></div>
      <div class="field"><label for="uJob">你嘅工作／生活</label><textarea id="uJob">${escRaw(u.job)}</textarea></div>
      <div class="field"><label for="uBday">生日（可選，例如 3月14日）</label><input type="text" id="uBday" value="${escRaw(u.birthday)}"></div>
      <div class="field"><label for="uAge">年紀（可選，18 或以上）</label><input type="number" inputmode="numeric" id="uAge" min="18" max="99" value="${userAge(u) || ''}"></div>
      <div class="field"><label for="uHeight">身高 cm（可選，約會情節會用到）</label><input type="number" inputmode="numeric" id="uHeight" min="120" max="220" value="${heightOf(u.height) || ''}"></div>
      <button class="btn ghost" id="saveUser" type="button">儲存我嘅資料</button>
      <h3>似真人（六個角色共用，即時生效）</h3>
      <label class="toggle"><span>約會小意外<small>約會有時會遲到、排長龍、轉 plan B，間中前一晚要改期（佢會自己補返）。</small></span><input type="checkbox" id="setMishaps" ${u.mishaps !== false ? 'checked' : ''}></label>
      <div class="field"><label for="setConflict">嗌交<small style="display:block;opacity:.7">佢有自己諗法，間中會唔順住你；和好之後你哋信任會深咗。同一件事傷到佢幾次，佢會認真搵你傾，但唔會同你分手。揀「唔會」就兩樣都冇。</small></label><select id="setConflict">${Object.entries(CONFLICT_MODES).map(([k, l]) => `<option value="${k}" ${(u.conflicts || 'mild') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <label class="toggle"><span>記憶模糊<small>好耐之前又唔重要嘅細節，佢會問「係咪你話過…？」而唔係次次完美記得。重要同 📌 嘅事一定記得。</small></span><input type="checkbox" id="setFuzzy" ${u.fuzzyMemory !== false ? 'checked' : ''}></label>
      <h3>最新消息</h3>
      <label class="toggle"><span>上網查賽果同新聞<small>你問起先查，佢哋間中亦會睇自己隊波。只會搜尋公開題目（例如「利物浦最近賽果」），唔會送出你嘅名、對話或者記憶。查嗰次會慢啲、用多啲 Claude 用量；每日最多 ${DAILY_CAP} 次，今日用咗 ${newsCount(u)} 次。</small></span><input type="checkbox" id="setNews" ${u.webNews !== false ? 'checked' : ''}></label>`) + panel('photo', `
      <h3>真實相片</h3>
      <label class="toggle"><span>用 WaveSpeed 生成相<small>六個角色共用。每張大約 US$0.05–0.06（約 HK$0.35–0.46），由你嘅 WaveSpeed 帳戶扣。熄咗就只係顯示相片描述。</small></span><input type="checkbox" id="setPhotoGen" ${u.photoGen !== false ? 'checked' : ''}></label>
      <p class="note" id="pgStatus">檢查緊連接器…</p>
      <p class="note" id="pgStats"></p>
      <div class="field"><label for="setCap">每日最多幾多張相（0 = 唔限）</label><input type="number" id="setCap" min="0" max="200" value="${Number(u.photoCap) || 0}"></div>
      <div id="refBox"></div>
      <h3>語音</h3>
      <label class="toggle"><span>佢間中會錄語音<small>講晚安、撒嬌、講心事嗰陣先錄，每人每日自己最多 ${PER_DAY} 段；你叫佢錄都得。阿悠、嘉嘉、Kiko 講廣東話，小宁四川話，Hana 日文，Dahye 韓文（有中文意思）。撳先會播，唔會自動出聲。每段大約 US$0.002–0.01，由你嘅 WaveSpeed 帳戶扣。</small></span><input type="checkbox" id="setVoice" ${u.voiceMsg !== false ? 'checked' : ''}></label>
      <div class="field"><label for="setVoiceCap">六個加埋每日最多幾多段（0 = 唔限）</label><input type="number" id="setVoiceCap" min="0" max="200" value="${Number(u.voiceCap ?? DEFAULT_CAP) || 0}"></div>
      <p class="note" id="voiceStats"></p>`) + panel('adv', `
      <h3>除錯</h3>
      <label class="toggle"><span>除錯模式<small>開咗之後，長按佢嘅泡泡會有「🔍 點解佢咁講」：睇到佢當時睇咗邊啲記憶、日誌、關係數字，同埋佢改咗啲咩。紀錄只存最近 15 次（每個角色）。</small></span><input type="checkbox" id="setDebug" ${u.debug ? 'checked' : ''}></label>
      <p class="note">${esc(budgetLabel(store.lastBudget[id]) || '上次回覆嘅提示大小：今次開 app 仲未有回覆。')}</p>
      <button class="btn ghost" id="dbgList" type="button">🔍 睇除錯紀錄</button>
      <h3>備份</h3>
      <p class="note">${u.lastBackupAt ? `上次備份：${esc(fmtDay(u.lastBackupAt))}` : '未備份過。'}每 30 日會提你一次。</p>
      <p class="note">下載六個角色嘅全部對話、記憶同設定（JSON 檔）。相唔包喺入面，請去 🖼️ 相簿最底下載。匯入會取代而家嘅數據；server 版匯出嘅檔都可以喺度匯入。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" id="exportBtn" type="button">⬇︎ 匯出</button><button class="btn ghost" id="importBtn" type="button">⬆︎ 匯入</button><input type="file" id="importFile" accept=".json,application/json" hidden></div>
      <p class="note" id="backupMsg"></p>`);
    openSheet(`${s.displayName} · 設定`, html);
    const body = $('#sheetBody');
    bindPanels(body);
    body.querySelector('#setSpicy').onchange = (e) => { s.spicy = e.target.checked; store.saveChar(id); renderChips(); };
    body.querySelector('#setNews').onchange = (e) => { u.webNews = e.target.checked; store.saveUser(); };
    body.querySelector('#setMishaps').onchange = (e) => { u.mishaps = e.target.checked; store.saveUser(); };
    body.querySelector('#setConflict').onchange = (e) => { u.conflicts = e.target.value; store.saveUser(); };
    body.querySelector('#setFuzzy').onchange = (e) => { u.fuzzyMemory = e.target.checked; store.saveUser(); };
    body.querySelector('#setCap').onchange = (e) => { u.photoCap = Math.max(0, Math.min(200, Math.round(+e.target.value || 0))); e.target.value = u.photoCap; store.saveUser(); };
    body.querySelector('#setVoice').onchange = (e) => { u.voiceMsg = e.target.checked; store.saveUser(); };
    body.querySelector('#setVoiceCap').onchange = (e) => { u.voiceCap = Math.max(0, Math.min(200, Math.round(+e.target.value || 0))); e.target.value = u.voiceCap; store.saveUser(); };
    const vs = store.voiceStats();
    body.querySelector('#voiceStats').textContent = `今個月：${vs.count} 段語音，大約 US$${vs.usd.toFixed(3)}（估計）。今日 ${vs.dayCount} 段。每人存低最近 ${KEEP} 段，⭐ 收藏嗰啲唔會清走；喺 🖼️ →「佢嘅聲」聽返。備份檔唔包聲。`;
    const ps = store.photoStats();
    body.querySelector('#pgStats').textContent = `今個月：${ps.count} 張相${ps.refs ? `＋${ps.refs} 張定妝照候選` : ''}，大約 US$${ps.usd.toFixed(2)}（約 HK$${(ps.usd * 7.8).toFixed(1)}，估計）。今日 ${ps.dayCount} 張。`;
    photoBalance().then((b) => { const el = body.querySelector('#pgStats'); if (el && b != null) el.textContent += ` WaveSpeed 餘額：US$${b.toFixed(2)}${b < 1 ? '（就快用完，可以去 wavespeed.ai 增值）' : ''}`; });
    body.querySelector('#setPhotoGen').onchange = (e) => { u.photoGen = e.target.checked; store.saveUser(); };
    photoGenStatus(true).then((r) => {
      const el = body.querySelector('#pgStatus');
      if (!el) return;
      el.textContent = r.ok ? 'WaveSpeed 連接器：已連接 ✓' : r.reason;
      if (r.ok) renderRefBox(id, body.querySelector('#refBox'));
    });
    body.querySelectorAll('[data-trait]').forEach((r) => (r.oninput = () => (r.nextElementSibling.textContent = r.value)));
    $('#sheetBody').querySelector('#restartChar').onclick = () => openRestart(id);
    body.querySelector('#saveChar').onclick = (e) => {
      const name = body.querySelector('#setName').value.trim();
      if (name) s.displayName = name.slice(0, 20);
      s.callUser = body.querySelector('#setCall').value.trim().slice(0, 20);
      s.realism = body.querySelector('#setReal').checked;
      s.spicy = body.querySelector('#setSpicy').checked;
      body.querySelectorAll('[data-trait]').forEach((r) => (s.traits[r.dataset.trait] = Number(r.value)));
      store.saveChar(id);
      S.chipsFor = null; // 真實模式可能改咗
      renderSwitcher();
      renderHead();
      e.target.textContent = '已儲存 ✓';
    };
    const say = (t) => (body.querySelector('#backupMsg').textContent = t);
    body.querySelector('#exportBtn').onclick = async () => { const r = await doBackup(); say(r.msg); renderBanner(); };
    body.querySelector('#setDebug').onchange = (e) => { u.debug = e.target.checked; store.saveUser(); };
    body.querySelector('#dbgList').onclick = () => openDebugList();
    body.querySelector('#importBtn').onclick = (e) => {
      if (e.target.dataset.confirm !== '1') { e.target.dataset.confirm = '1'; e.target.textContent = '會取代而家嘅數據，再撳確定'; return; }
      body.querySelector('#importFile').click();
    };
    body.querySelector('#importFile').onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        const n = await store.importAll(await f.text());
        say(`匯入咗 ${n} 個角色 ✓`);
        renderStatus();
        renderSwitcher();
        renderMessages(true);
        renderHead();
      } catch (err) {
        say('匯入失敗：' + (err?.message || err));
      }
    };
    body.querySelector('#saveUser').onclick = (e) => {
      const n = body.querySelector('#uName').value.trim();
      if (n) u.name = n.slice(0, 30);
      u.job = body.querySelector('#uJob').value.slice(0, 200);
      const age = ageOf(body.querySelector('#uAge').value);
      if (age !== userAge(u)) { u.age = age; u.ageAt = Date.now(); }
      u.birthday = body.querySelector('#uBday').value.slice(0, 20);
      u.height = heightOf(body.querySelector('#uHeight').value);
      store.saveUser();
      e.target.textContent = '已儲存 ✓';
    };
  }

  // 定妝照：之後所有出樣嘅相都跟住呢張臉畫
  function renderRefBox(id, box) {
    if (!box || S.active !== id) return;
    const c = CHAR_BY_ID[id];
    const ref = store.refs[id];
    const cands = store.refCands[id] || [];
    const busy = S.refBusy.has(id);
    box.innerHTML = `<h3>${esc(c.name)} 嘅定妝照</h3>
      <p class="note">揀一張做佢嘅樣，之後佢 send 出樣嘅相都會跟住呢張臉（衫同背景會跟返場景）。唔出樣嘅相唔會用。冇定妝照就淨係跟文字描述畫，每張相個樣可能唔同。</p>
      ${ref ? `<div class="refnow"><img src="${esc(ref.url)}" alt="${esc(c.name)} 而家嘅定妝照"><span class="s">而家用緊呢張 <button class="btn ghost" type="button" id="refClear">唔用</button></span></div>` : ''}
      ${ref && (ref.at || 0) < (c.lookAt || 0) ? `<p class="note"><b>${esc(c.name)} 換咗新造型，而家呢張仲係舊樣。生一張新嘅再揀，之後啲相先會係新樣。</b></p>` : ''}
      ${cands.length ? `<p class="note">撳一張揀佢做定妝照：</p><div class="refgrid">${cands.map((x, i) => `<img src="${esc(x.url)}" data-pick="${i}" alt="候選 ${i + 1}">`).join('')}</div>` : ''}
      <button class="btn ghost" type="button" id="refGen" ${busy ? 'disabled' : ''}>${busy ? '生成緊（大約半分鐘至 1 分鐘）…' : cands.length ? '唔啱？再生一張（大約 US$0.05）' : '生一張（大約 US$0.05）'}</button>
      <p class="note" id="refMsg"></p>`;
    box.querySelector('#refGen').onclick = async () => {
      S.refBusy.add(id);
      renderRefBox(id, box);
      let msg = '';
      try {
        await generateRefCandidates(store, c, 1);
        msg = '撳張相揀佢；唔啱心水就再生一張（每次角度唔同）。';
      } catch (e) {
        msg = '生成唔到：' + errText(e);
      }
      S.refBusy.delete(id);
      if (!box.isConnected) return;
      renderRefBox(id, box);
      box.querySelector('#refMsg').textContent = msg;
    };
    box.querySelectorAll('[data-pick]').forEach((img) => (img.onclick = () => { pickRef(store, id, Number(img.dataset.pick)); store.refCands[id] = []; renderRefBox(id, box); box.querySelector('#refMsg').textContent = '已設定 ✓'; }));
    const clr = box.querySelector('#refClear');
    if (clr) clr.onclick = async () => { await store.clearRef(id); renderRefBox(id, box); };
  }

  // ── 事件 ──
  function closeMenu() {
    $('#msgMenu').hidden = true;
    S.picked = null;
    document.querySelector('.row.picked')?.classList.remove('picked');
  }
  // 大圖：佢嘅相下面直接有反應掣（對話同相簿一樣）
  function openViewer(src, m = null) {
    $('#viewerImg').src = src;
    const her = m?.role === 'char' && m.type === 'photo';
    $('#viewer').dataset.id = her ? m.id : '';
    $('#viewerActs').hidden = !her;
    $('#viewerActs').innerHTML = her ? Object.entries(PHOTO_REACTIONS).filter(([k]) => k !== 'outfit' || m.photo?.showsFace !== false).map(([k, v]) => `<button type="button" data-preact="${k}" class="${m.photo?.liked === k ? 'on' : ''}">${v.label}</button>`).join('') + (canRedraw(m) ? '<button type="button" data-redraw>🖐 畫錯咗，重畫</button>' : '') : '';
    $('#viewer').hidden = false;
  }
  const canRedraw = (m) => !!m.photo?.url && !m.photo.throwback && !m.photo.redo && store.user.photoGen !== false;
  // 畫錯咗（多隻手之類）：靜靜雞換走張相，唔 send 訊息、唔郁關係同約會
  function redrawPhoto(m) {
    if (!canRedraw(m) || S.gen.has(m.id)) return;
    m.photo.redo = Date.now();
    delete m.photo.redoError;
    delete m.photo.pred;
    store.saveMessages(S.active, [m]);
    startPhotos(S.active);
    renderMessages(true);
  }
  // 對佢張相有反應：記低佢鍾意咩相，再引用張相講出嚟
  function reactPhoto(m, kind) {
    addPhotoPref(store.chars[S.active], m, kind);
    m.photo.liked = kind;
    store.saveMessages(S.active, [m]);
    S.quote = m;
    send(PHOTO_REACTIONS[kind].text);
  }
  function openMenu(row, x) {
    const menu = $('#msgMenu');
    closeMenu();
    S.picked = row.dataset.id;
    row.classList.add('picked');
    menu.querySelector('.reacts').innerHTML = REACTS.map((e) => `<button type="button" data-react="${e}">${e}</button>`).join('');
    menu.dataset.id = row.dataset.id;
    const mm = store.msgs[S.active].find((x) => x.id === row.dataset.id);
    const fbBtn = menu.querySelector('[data-act="fb"]');
    fbBtn.hidden = mm?.role !== 'char';
    fbBtn.textContent = mm?.fb ? '👎 取消「唔似佢」' : '👎 唔似佢';
    menu.querySelector('[data-act="dbg"]').hidden = !(store.user.debug && mm?.dbg && store.debugFor(S.active).some((d) => d.id === mm.dbg));
    const pr = menu.querySelector('.photoreacts');
    const isHerPhoto = mm?.role === 'char' && mm.type === 'photo';
    pr.hidden = !isHerPhoto;
    if (isHerPhoto) pr.innerHTML = Object.entries(PHOTO_REACTIONS).map(([k, v]) => `<button type="button" data-preact="${k}">${v.label}</button>`).join('');
    menu.hidden = false;
    menu.style.left = Math.min(Math.max(8, x - menu.offsetWidth / 2), innerWidth - menu.offsetWidth - 8) + 'px';
    // 避開撳緊嗰句：上面夠位放上面，否則放下面；兩邊都唔夠（好長嘅泡泡）先貼邊
    const r = row.querySelector('.bubble').getBoundingClientRect();
    const h = menu.offsetHeight;
    const y = r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8 + h <= innerHeight - 8 ? r.bottom + 8 : innerHeight - r.bottom > r.top ? innerHeight - h - 8 : 8;
    menu.style.top = y + 'px';
  }

  function bind() {
    $('#switcher').onclick = (e) => { const b = e.target.closest('.sw'); if (b && b.dataset.id !== S.active) switchTo(b.dataset.id); };
    $('#userStatus').onchange = (e) => { store.user.status = e.target.value; store.user.statusSince = Date.now(); store.saveUser(); renderStatus(); };
    const input = $('#input');
    input.oninput = () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; };
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); $('#composer').requestSubmit(); } };
    $('#composer').onsubmit = (e) => { e.preventDefault(); const t = input.value.trim(); const f = S.draft?.file; const v = !!S.draft?.video; if (!t && !f) return; input.value = ''; input.style.height = 'auto'; setDraft(null); send(t, f, v); };
    $('#fileInput').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; setDraft(f); input.focus(); };
    $('#draftCancel').onclick = () => setDraft(null);
    $('#chips').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.more) return renderChips();
      if (b.dataset.game) return startGame();
      if (b.dataset.near) { S.chipsOpen = false; renderChips(); return send('我到咗你樓下喇'); }
      if (b.dataset.video) { setDraft(null, true); $('#input').focus(); return; }
      send(b.textContent.replace(/^💗 /, ''));
      renderChips();
    };
    $('#chipBtn').onclick = () => { S.chipsOpen = !S.chipsOpen; renderChips(); };
    $('#dateNo').onclick = () => { clearArrive(store.chars[S.active]); store.saveChar(S.active); renderDateBar(); };
    $('#dateNext').onclick = () => {
      const offer = arriveOffer(ensureTogether(store.chars[S.active]));
      if (offer) return goDate(offer);
      const st = store.chars[S.active];
      if (nearOn(st)) { if (!st.pending && !S.busy.has(S.active)) send('我走先喇'); return; }
      if (st.pending || S.busy.has(S.active) || !continueDate(st)) return;
      store.saveChar(S.active);
      renderDateBar();
      process(S.active, {});
    };
    $('#quoteCancel').onclick = () => { S.quote = null; $('#quotebar').hidden = true; };

    const box = $('#messages');
    box.addEventListener('click', (e) => {
      const img = e.target.closest('.photo img');
      if (img) return openViewer(img.src, store.msgs[S.active].find((x) => x.id === img.closest('.row')?.dataset.id));
      const pk = e.target.closest('[data-pick]');
      if (pk) return pickCard(pk.closest('.row').dataset.id, pk.dataset.pick);
      const vb = e.target.closest('[data-voice]');
      if (vb) return playVoice(vb.dataset.voice);
      const rb = e.target.closest('[data-regen]');
      if (rb) {
        const m = store.msgs[S.active].find((x) => x.id === rb.dataset.regen);
        if (!m) return;
        m.photo.status = 'generating';
        m.photo.error = '';
        m.typingFrom = Date.now(); // 重新計時
        store.saveMessages(S.active, [m]);
        startPhotos(S.active);
        renderMessages(true);
      }
    });
    const sheetPhoto = (e) => {
      const img = e.target.closest('.grid .photo img, .refnow img');
      if (!img) return;
      const id = S.active;
      const pid = img.closest('[data-pid]')?.dataset.pid;
      const had = store.msgs[id].find((x) => x.id === pid);
      if (had || !pid) { openViewer(img.src, had); return true; }
      // 舊相：載返嗰段對話先，讚同重畫先存得返
      const box = $('#messages');
      const h = box.scrollHeight;
      const top = box.scrollTop;
      ensureLoaded(id, pid).catch((err) => (console.warn('[older]', err), null)).then((m) => {
        if (S.active !== id) return;
        renderMessages(true);
        if (!S.stick) box.scrollTop = top + box.scrollHeight - h;
        openViewer(img.src, m);
      });
      return true;
    };
    const sheet = $('#sheetBody');
    let hold;
    let held = false; // 長按放手嗰下唔好當撳咗大圖（會即刻閂返）
    sheet.addEventListener('click', sheetPhoto);
    sheet.addEventListener('contextmenu', (e) => { if (sheetPhoto(e)) e.preventDefault(); });
    sheet.addEventListener('touchstart', (e) => { clearTimeout(hold); held = false; hold = setTimeout(() => { held = sheetPhoto(e); }, 450); }, { passive: true });
    for (const ev of ['touchend', 'touchmove', 'touchcancel']) sheet.addEventListener(ev, () => { clearTimeout(hold); if (held && ev !== 'touchmove') { held = false; S.heldAt = performance.now(); } }, { passive: true });
    const menuFor = (e) => { const row = e.target.closest('.row[data-id]'); if (!row) return; e.preventDefault(); openMenu(row, e.clientX ?? e.touches?.[0]?.clientX ?? 100); };
    box.addEventListener('scroll', onScroll, { passive: true });
    // 快捷句、鍵盤、相片令高度變：本身喺最底就繼續貼住最底
    const keep = () => { if (S.stick !== false) box.scrollTop = box.scrollHeight; };
    new ResizeObserver(keep).observe(box);
    box.addEventListener('load', keep, true);
    const top = document.querySelector('header.top');
    new ResizeObserver(() => $('#app').style.setProperty('--toph', top.offsetHeight + 'px')).observe(top);
    $('#jumpDown').onclick = toBottom;
    // 角色列收起咗：撳佢個頭像或者名就彈返出嚟
    for (const q of ['#headAvatar', '.chathead .who']) document.querySelector(q).addEventListener('click', () => $('#app').classList.remove('compact'));
    $('#jumpFind').onclick = () => openMemory('find');
    document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (!$('#viewer').hidden) $('#viewer').hidden = true; else if (!menu.hidden) closeMenu(); else closeSheet(); });
    box.addEventListener('contextmenu', menuFor);
    box.addEventListener('dblclick', menuFor);
    let press;
    box.addEventListener('touchstart', (e) => (press = setTimeout(() => menuFor(e), 450)), { passive: true });
    box.addEventListener('touchend', () => clearTimeout(press));
    box.addEventListener('touchmove', () => clearTimeout(press), { passive: true });

    const menu = $('#msgMenu');
    menu.onclick = (e) => {
      const m = store.msgs[S.active].find((x) => x.id === menu.dataset.id);
      const react = e.target.closest('[data-react]');
      const act = e.target.closest('[data-act]')?.dataset.act;
      const preact = e.target.closest('[data-preact]')?.dataset.preact;
      closeMenu();
      if (!m) return;
      if (preact) {
        reactPhoto(m, preact);
        return;
      }
      if (react) {
        const mine = (m.reactions || []).find((r) => r.by === 'user');
        const emoji = mine?.emoji === react.dataset.react ? '' : react.dataset.react;
        m.reactions = (m.reactions || []).filter((r) => r.by !== 'user').concat(emoji ? [{ by: 'user', emoji }] : []);
        store.saveMessages(S.active, [m]);
        renderMessages(true);
      } else if (act === 'quote') {
        S.quote = m;
        $('#quoteText').textContent = m.type === 'photo' ? '📷 ' + (m.text || '相片') : (m.type === 'voice' ? '🎙️ ' : '') + m.text;
        $('#quotebar').hidden = false;
        $('#input').focus();
      } else if (act === 'copy') navigator.clipboard?.writeText(m.text || '').catch(() => {});
      else if (act === 'dbg') openDebug(m.dbg);
      else if (act === 'fb') {
        if (m.fb) setFeedback(m, '');
        else openFeedback(m);
      }
    };
    document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
    $('#btnAlbum').onclick = () => openAlbum();
    $('#btnBond').onclick = () => openBond();
    $('#btnMemory').onclick = () => openMemory();
    $('#btnSettings').onclick = () => openSettings();
    $('#sheetClose').onclick = closeSheet;
    $('#sheet').onclick = (e) => { if (e.target.id === 'sheet') closeSheet(); }; // 唔好 return false：會取消 sheet 入面所有 checkbox 嘅 click
    $('#viewer').onclick = (e) => {
      if (performance.now() - (S.heldAt ?? -1e4) < 400) return;
      const kind = e.target.closest('[data-preact]')?.dataset.preact;
      const redraw = !!e.target.closest('[data-redraw]');
      const m = (kind || redraw) && store.msgs[S.active].find((x) => x.id === $('#viewer').dataset.id);
      $('#viewer').hidden = true;
      if (m && redraw) { closeSheet(); return redrawPhoto(m); }
      if (m) { closeSheet(); reactPhoto(m, kind); }
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { markSeen(); process(S.active, { open: true }); } });
  }

  async function main() {
    bind();
    store.onError = (e) => { if (e?.code === 'quota_exceeded') { S.error = '儲存空間滿咗，新訊息可能存唔到。'; renderBanner(); } };
    await store.init();
    $('#loading').hidden = true;
    if (expireStatus(store.user)) store.saveUser();
    renderStatus();
    renderBanner();
    for (const c of CHARACTERS) startVoices(c.id);
    for (const c of CHARACTERS) startPhotos(c.id); // 接返上次未完成嘅相
    switchTo(CHAR_BY_ID[store.user.activeChar] ? store.user.activeChar : CHARACTERS[0].id);
    setInterval(tick, 400);
    setInterval(renderSwitcher, 5000);
    // 有待覆嘅角色：每分鐘睇吓佢醒咗未（本地檢查，唔使 Claude）
    setInterval(() => { if (expireStatus(store.user)) { store.saveUser(); renderStatus(); } if (!!backupDue() !== !!S.bkShown) renderBanner(); }, 60000);
    setInterval(() => { for (const c of CHARACTERS) if (store.chars[c.id].pending || pingFor(c, store.chars[c.id]) || dateDue(c, store.chars[c.id]) || nightDue(c, store.chars[c.id], store.msgs[c.id], store.user) || specialDue(c, store.chars[c.id])) process(c.id, {}); }, 60000);
  }
  main();
}
