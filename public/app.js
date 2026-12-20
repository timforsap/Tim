// 朋友 App 前端：輪詢 server，按 deliverAt 顯示泡泡、已讀、輸入中。
const $ = (s) => document.querySelector(s);
const api = async (url, opts = {}) => {
  const r = await fetch(url, { headers: { 'content-type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
  return r.json();
};

const S = {
  state: null,
  active: null,
  msgs: new Map(), // id -> message（目前角色）
  since: 0,
  quote: null,
  typing: null,
  playing: null,
};

const REACTS = ['❤️', '😂', '😮', '🥺', '😡', '👍'];
const TRAITS = [
  ['clingy', '黐身度'],
  ['sass', '寸嘴度'],
  ['initiative', '主動度'],
  ['openness', '情緒外露'],
];

const charOf = (id) => S.state?.characters.find((c) => c.id === id);
const initial = (c) => [...(c.settings?.displayName || c.name)][0];
const fmtTime = (ts) => new Date(ts).toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Hong_Kong' });
const fmtDay = (ts) => new Date(ts).toLocaleDateString('zh-HK', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'Asia/Hong_Kong' });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function avatarHTML(c, size) {
  return `<div class="avatar" style="background:linear-gradient(140deg, ${c.color}, #2a2f35); width:${size}px;height:${size}px">${esc(initial(c))}<span class="dot ${c.presence.status}"></span></div>`;
}

// ── 狀態同切換器 ───────────────────────────────────────
async function refreshState() {
  S.state = await api('/api/state');
  if (!S.active) S.active = S.state.activeChar;
  $('#userStatus').value = S.state.user.status;
  renderSwitcher();
  renderHead();
  const b = $('#banner');
  if (S.state.lastError) {
    b.hidden = false;
    b.textContent = `⚠ ${S.state.lastError}`;
  } else b.hidden = true;
}

function renderSwitcher() {
  const el = $('#switcher');
  el.innerHTML = S.state.characters
    .map(
      (c) => `<button class="sw ${c.id === S.active ? 'active' : ''}" data-id="${c.id}" role="tab" style="--char:${c.color}">
        <div style="position:relative">${avatarHTML(c, 46)}${c.unread && c.id !== S.active ? `<span class="badge">${c.unread}</span>` : ''}</div>
        <span class="nm">${esc(c.settings.displayName)}</span></button>`,
    )
    .join('');
}

function renderHead() {
  const c = charOf(S.active);
  if (!c) return;
  document.documentElement.style.setProperty('--char', c.color);
  $('#headAvatar').outerHTML = `<div id="headAvatar">${avatarHTML(c, 38)}</div>`;
  $('#headName').textContent = c.settings.displayName;
  const sub = $('#headSub');
  const t = S.typing;
  if (t) {
    sub.className = 'sub typing';
    sub.textContent = t === 'photo' ? '揀緊相…' : t === 'voice' ? '錄緊語音…' : '輸入中…';
  } else {
    sub.className = 'sub';
    sub.textContent = c.presence.status === 'online' ? `在線` : c.presence.status === 'busy' ? `忙緊 · ${c.presence.activity}` : `瞓咗`;
  }
  const m = $('#meters');
  m.hidden = c.settings.realism;
  if (!c.settings.realism) m.innerHTML = `<div class="heart">♥ ${c.affinity}</div><div>${esc(c.stage)} · ${esc(c.mood)}</div>`;
  $('#chips').hidden = c.settings.realism;
  if (!c.settings.realism) renderChips(c);
  $('#input').placeholder = c.presence.status === 'asleep' ? '佢瞓咗，醒咗先會睇…' : '打字…';
}

function renderChips(c) {
  const chips = ['你今日點呀？', '食咗飯未？', 'send 張相嚟睇吓', '我今晚 on-call 😩', '早啲瞓啦'];
  if (c.hasVoice) chips.push('send 段語音俾我');
  $('#chips').innerHTML = chips.map((x) => `<button type="button">${esc(x)}</button>`).join('');
}

async function switchTo(id) {
  if (id === S.active && S.msgs.size) return;
  S.active = id;
  S.msgs.clear();
  S.since = 0;
  S.quote = null;
  S.typing = null;
  $('#quotebar').hidden = true;
  $('#messages').innerHTML = '';
  renderSwitcher();
  renderHead();
  await pollChat(true);
  api(`/api/chat/${id}/seen`, { method: 'POST' }).catch(() => {});
}

// ── 對話 ────────────────────────────────────────────
async function pollChat(initial = false) {
  const id = S.active;
  const r = await api(`/api/chat/${id}?since=${S.since}`);
  if (id !== S.active) return;
  let changed = false;
  let newHer = false;
  for (const m of r.messages) {
    const old = S.msgs.get(m.id);
    if (!old && m.role === 'char') newHer = true;
    if (!old || JSON.stringify(old) !== JSON.stringify(m)) changed = true;
    S.msgs.set(m.id, m);
  }
  S.since = r.now - 1;
  const typingChanged = S.typing !== r.typing;
  S.typing = r.typing;
  const c = charOf(id);
  if (c) c.presence = r.presence;
  if (changed || typingChanged || initial) renderMessages(initial || newHer);
  if (typingChanged) renderHead();
  if (newHer && document.visibilityState === 'visible') api(`/api/chat/${id}/seen`, { method: 'POST' }).catch(() => {});
}

function renderMessages(scroll) {
  const box = $('#messages');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  const list = [...S.msgs.values()].sort((a, b) => a.deliverAt - b.deliverAt);
  let html = '';
  let lastDay = '';
  let prev = null;
  for (const m of list) {
    const day = fmtDay(m.deliverAt);
    if (day !== lastDay) {
      html += `<div class="day">${esc(day)}</div>`;
      lastDay = day;
      prev = null;
    }
    html += messageHTML(m, prev);
    prev = m;
  }
  if (S.typing) {
    const label = S.typing === 'photo' ? '📷 揀緊相…' : S.typing === 'voice' ? '🎤 錄緊語音…' : '<span class="dots"><span></span><span></span><span></span></span>';
    html += `<div class="row her gap typingrow"><div class="bubble">${label}</div></div>`;
  }
  box.innerHTML = html;
  if (scroll || nearBottom) box.scrollTop = box.scrollHeight;
}

function messageHTML(m, prev) {
  const me = m.role === 'user';
  const gap = !prev || prev.role !== m.role || m.deliverAt - prev.deliverAt > 5 * 60000;
  const quoted = m.quoteId ? S.msgs.get(m.quoteId) : null;
  let inner = '';
  if (quoted) inner += `<div class="quote">${esc(quoted.type === 'photo' ? '📷 ' + (quoted.text || '相片') : quoted.type === 'voice' ? '🎤 語音' : quoted.text)}</div>`;
  let cls = 'bubble';
  if (m.type === 'photo') {
    if (me) inner += `<div class="photo"><img src="${esc(m.url)}" alt="你 send 嘅相" loading="lazy"></div>${m.text ? `<div class="caption">${esc(m.text)}</div>` : ''}`;
    else inner += photoHTML(m) + (m.text ? `<div class="caption">${esc(m.text)}</div>` : '');
  } else if (m.type === 'voice') {
    inner += voiceHTML(m);
  } else if (m.type === 'sticker') {
    cls += ' sticker';
    inner += esc(m.text);
  } else inner += esc(m.text);
  const reacts = (m.reactions || []).map((r) => `<span title="${r.by === 'user' ? '你' : '佢'}">${esc(r.emoji)}</span>`).join('');
  const ticks = me ? `<span class="ticks ${m.readAt ? 'read' : ''}">${m.readAt ? '✓✓' : '✓'}</span>` : '';
  return `<div class="row ${me ? 'me' : 'her'} ${gap ? 'gap' : ''}" data-id="${m.id}">
    <div class="${cls}">${inner}</div>
    ${reacts ? `<div class="reactions">${reacts}</div>` : ''}
    <div class="meta">${fmtTime(m.deliverAt)} ${ticks}${m.fb ? '<span class="fbmark" title="你標咗唔似佢">👎</span>' : ''}</div></div>`;
}

function photoHTML(m) {
  const p = m.photo || {};
  if (p.url) return `<div class="photo"><img src="${esc(p.url)}" alt="${esc(p.scene)}" loading="lazy"></div>`;
  return `<div class="photocard"><div class="gen">${p.status === 'generating' ? '相片生成中…' : '相片描述'}</div><div class="scene">${esc(p.scene)}</div></div>`;
}

function voiceHTML(m) {
  const v = m.voice || {};
  const bars = Array.from({ length: 28 }, (_, i) => {
    const h = 25 + Math.abs(Math.sin((i + 1) * 1.7 + m.id.charCodeAt(0))) * 75;
    return `<i style="height:${h.toFixed(0)}%"></i>`;
  }).join('');
  const dur = v.duration ? `0:${String(Math.round(v.duration)).padStart(2, '0')}` : '';
  return `<div class="voice" data-voice="${m.id}">
    <button class="play" ${v.url ? '' : 'disabled title="語音檔未生成"'}>▶</button>
    <div class="wave">${bars}</div>
    <span class="dur">${dur}</span><button class="tx" type="button">文字</button></div>
    <div class="transcript" hidden>${esc(m.text)}</div>`;
}

// 語音播放
function toggleVoice(id, row) {
  const m = S.msgs.get(id);
  if (!m?.voice?.url) return;
  if (S.playing?.id === id) {
    S.playing.audio.pause();
    S.playing = null;
    row.querySelector('.play').textContent = '▶';
    return;
  }
  if (S.playing) S.playing.audio.pause();
  const audio = new Audio(m.voice.url);
  const btn = row.querySelector('.play');
  const bars = [...row.querySelectorAll('.wave i')];
  S.playing = { id, audio };
  btn.textContent = '❚❚';
  audio.ontimeupdate = () => {
    const f = audio.currentTime / (audio.duration || 1);
    bars.forEach((b, i) => b.classList.toggle('on', i / bars.length <= f));
  };
  audio.onended = () => {
    btn.textContent = '▶';
    bars.forEach((b) => b.classList.remove('on'));
    S.playing = null;
  };
  audio.play().catch(() => {});
}

// ── 送出 ────────────────────────────────────────────
async function send(text, image = null) {
  const id = S.active;
  const body = { text, quoteId: S.quote?.id || null, image };
  S.quote = null;
  $('#quotebar').hidden = true;
  const r = await api(`/api/chat/${id}/send`, { method: 'POST', body });
  S.msgs.set(r.message.id, r.message);
  renderMessages(true);
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 1280;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * scale);
      cv.height = Math.round(img.height * scale);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      resolve(cv.toDataURL('image/jpeg', 0.85));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// ── 訊息選單（reaction／引用）───────────────────────────
function openMenu(row, x, y) {
  const m = S.msgs.get(row.dataset.id);
  if (!m) return;
  const menu = $('#msgMenu');
  menu.querySelector('.reacts').innerHTML = REACTS.map((e) => `<button data-react="${e}">${e}</button>`).join('');
  menu.dataset.id = m.id;
  const fbBtn = menu.querySelector('[data-act="fb"]');
  fbBtn.hidden = m.role !== 'char';
  fbBtn.textContent = m.fb ? '👎 取消「唔似佢」' : '👎 唔似佢';
  menu.hidden = false;
  const w = menu.offsetWidth;
  const h = menu.offsetHeight;
  menu.style.left = Math.min(Math.max(8, x - w / 2), innerWidth - w - 8) + 'px';
  menu.style.top = Math.min(Math.max(8, y - h - 10), innerHeight - h - 8) + 'px';
}

// ── 面板 ────────────────────────────────────────────
function openSheet(title, html) {
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  $('#sheet').hidden = false;
}
const closeSheet = () => ($('#sheet').hidden = true);

async function openAlbum(tab = 'photos') {
  const c = charOf(S.active);
  const r = await api(`/api/chat/${c.id}/album`);
  const tabs = `<div class="tabs"><button data-tab="photos" class="${tab === 'photos' ? 'on' : ''}">相片</button><button data-tab="life" class="${tab === 'life' ? 'on' : ''}">佢嘅生活</button></div>`;
  let body = '';
  if (tab === 'photos') {
    body = r.photos.length
      ? `<div class="grid">${r.photos.map((p) => `<div>${photoHTML(p)}<div class="cap">${esc(p.text || '')}</div></div>`).join('')}</div>`
      : `<div class="empty">仲未有相。叫佢 send，或者等佢自己分享。</div>`;
    if (!S.state.imageGen) body += `<p class="note">未接駁相片生成器（IMAGE_GEN_URL），所以相片以描述卡顯示；每張相嘅完整生成 prompt（identity sheet 放最前）已經儲存，接駁之後新相就會出圖。</p>`;
  } else {
    const L = r.life;
    if (L.lowPoint) body += `<div class="card low"><div class="t">😮‍💨 佢最近：${esc(L.lowPoint.title)}</div><div class="s">第 ${L.lowPoint.day}/${L.lowPoint.days} 日</div></div>`;
    body += `<h3>今日</h3>${L.today ? `<div class="card"><div class="t">${esc(L.today.plan)}</div><div class="s">精力 ${L.today.energy}/10</div>${(L.today.events || []).map((e) => `<div class="s">· ${esc(e)}</div>`).join('')}</div>` : '<div class="empty">今日狀態未生成（佢醒咗之後會有）</div>'}`;
    body += `<h3>進行中嘅事</h3>${L.threads
      .filter((t) => t.status === 'active')
      .map((t) => `<div class="card"><div class="t">${esc(t.title)}</div><div class="bar"><i style="width:${t.progress * 10}%"></i></div><div class="s">${esc(t.log[t.log.length - 1])}</div></div>`)
      .join('')}`;
    if (L.resolved.length) body += `<h3>已經完結</h3>${L.resolved.map((t) => `<div class="card"><div class="t">${esc(t.title)}</div><div class="s">${esc(t.outcome)}（${esc(t.date)}）</div></div>`).join('')}`;
    body += `<h3>佢嘅圈子</h3><div class="circle">${L.circle.map((p) => `<div class="card"><div class="t">${esc(p.name)} <span class="s">${esc(p.relation)}</span></div><div class="s">${esc(p.note)}</div></div>`).join('')}</div>`;
    if (L.revealedSecrets.length) body += `<h3>佢同你講過嘅心事</h3>${L.revealedSecrets.map((s) => `<div class="card">${esc(s)}</div>`).join('')}`;
    if (L.rituals?.length) body += `<h3>你哋嘅習慣</h3>${L.rituals.map((r) => `<div class="card"><div class="t">${esc(r.title)} <span class="s">${esc(r.status)}${r.answered === false ? ' · 上次你冇回應' : ''}</span></div><div class="s">${esc(r.desc)}</div></div>`).join('')}`;
    if (L.insideJokes.length) body += `<h3>你哋嘅笑話</h3>${L.insideJokes.map((s) => `<div class="card">${esc(s)}</div>`).join('')}`;
    body += `<h3>佢嘅日記</h3>${
      L.diaryUnlocked ? (L.diary.length ? L.diary.map((d) => `<div class="card"><div class="s">${esc(d.date)}</div>${esc(d.text)}</div>`).join('') : '<div class="empty">仲未有</div>') : `<div class="lock">🔒 佢未肯俾你睇日記。再熟啲先。</div>`
    }`;
  }
  openSheet(`${c.settings.displayName} · 相簿`, tabs + body);
  $('#sheetBody').querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => openAlbum(b.dataset.tab)));
}

const SUMMARY_LABELS = { aboutUser: '關於佢（你）', us: '我哋之間', promises: '承諾同計劃', recentLife: '最近生活', myself: '我自己嘅事', photoMemories: '相片回憶' };
const CAT_LABEL = { user_fact: '關於你', preference: '喜好', event: '事件', promise: '承諾', us: '我哋', inside_joke: '笑話', my_life: '佢嘅事', fact: '事實' };

const MEM_NOTE = '所有訊息都會保存。每次回覆佢睇到最近 72 個泡泡、六格摘要、📌 置頂嘅記憶，同按相關性、重要性、新近度揀出嘅記憶（合共最多 48 條）；你提起舊嘢（例如「記唔記得上次……」）佢會翻查舊對話。佢會記低要跟進嘅日子（例如你面試嗰日），到時問你結果；過時嘅記憶會變灰、唔再用，你可以還原。';

function memRowHTML(m) {
  const meta = `${CAT_LABEL[m.category] || m.category} · ${'★'.repeat(m.importance)}${m.outdated ? ' · 已過時' : ''}`;
  const due = m.due && !m.followed ? `<div class="due">⏰ ${m.due} 會問你</div>` : '';
  return `<div class="card mem ${m.outdated ? 'outdated' : ''} ${m.pinned ? 'pinned' : ''}" data-mid="${m.id}"><div class="txt"><div class="cat">${meta}</div><div contenteditable="true" class="mtext">${esc(m.text)}</div>${due}</div>
    ${m.outdated ? '<button data-restore type="button" title="還原">↺</button>' : ''}<button data-pin type="button" class="${m.pinned ? 'on' : ''}" title="置頂：一定記住">📌</button><button data-save type="button" title="儲存">💾</button><button data-del type="button" title="刪除">🗑️</button></div>`;
}

async function openMemory() {
  const c = charOf(S.active);
  const r = await api(`/api/chat/${c.id}/memory`);
  let html = `<h3>摘要（佢腦入面嘅六格）</h3>`;
  for (const [k, label] of Object.entries(SUMMARY_LABELS)) html += `<div class="field"><label>${label}</label><textarea data-sum="${k}">${esc(r.summary[k])}</textarea></div>`;
  html += `<button class="btn" id="saveSummary">儲存摘要</button>`;
  html += `<h3>記憶（${r.memories.length}）</h3>`;
  html += r.memories.length
    ? r.memories
        .map(
          (m) => memRowHTML(m),
        )
        .join('')
    : '<div class="empty">仲未有記憶。</div>';
  html += `<p class="note">${MEM_NOTE}</p>`;
  openSheet(`${c.settings.displayName} · 記憶`, html);
  const body = $('#sheetBody');
  body.querySelector('#saveSummary').onclick = async () => {
    const payload = {};
    body.querySelectorAll('[data-sum]').forEach((t) => (payload[t.dataset.sum] = t.value));
    await api(`/api/chat/${c.id}/summary`, { method: 'PUT', body: payload });
    body.querySelector('#saveSummary').textContent = '已儲存 ✓';
  };
  body.querySelectorAll('.mem').forEach((row) => {
    const mid = row.dataset.mid;
    row.querySelector('[data-save]').onclick = async () => {
      await api(`/api/chat/${c.id}/memories/${mid}`, { method: 'PUT', body: { text: row.querySelector('.mtext').textContent.trim() } });
      row.querySelector('[data-save]').textContent = '✓';
    };
    row.querySelector('[data-pin]').onclick = async (e) => {
      const on = !e.target.classList.contains('on');
      await api(`/api/chat/${c.id}/memories/${mid}`, { method: 'PUT', body: { pinned: on, ...(on ? { outdated: false } : {}) } });
      e.target.classList.toggle('on', on);
      row.classList.toggle('pinned', on);
      if (on) row.classList.remove('outdated');
    };
    row.querySelector('[data-restore]')?.addEventListener('click', async (e) => {
      await api(`/api/chat/${c.id}/memories/${mid}`, { method: 'PUT', body: { outdated: false } });
      row.classList.remove('outdated');
      e.target.remove();
    });
    row.querySelector('[data-del]').onclick = async () => {
      if (!confirm('刪除呢條記憶？')) return;
      await api(`/api/chat/${c.id}/memories/${mid}`, { method: 'DELETE' });
      row.remove();
    };
  });
}

const FB_REASONS = { generic: '太客服／罐頭', repeat: '重複', eager: '太熱情／太黐', ooc: '唔啱佢性格', long: '太長', question: '問題太多', other: '其他' };

function openFeedback(m) {
  const c = charOf(S.active);
  const html = `<div class="card"><div class="s">佢講：</div>${esc(m.text || m.photo?.scene || '')}</div>
    <h3>點解唔似佢？</h3>
    <div class="field"><label>補充（可選，例如「佢唔會咁肉麻」）</label><input type="text" id="fbNote" maxlength="120"></div>
    <div class="fbreasons">${Object.entries(FB_REASONS).map(([k, l]) => `<button data-reason="${k}">${l}</button>`).join('')}</div>
    <p class="note">佢之後回覆會避開你標過嘅講法（記住最近 8 個）。</p>`;
  openSheet(`${c.settings.displayName} · 唔似佢`, html);
  const body = $('#sheetBody');
  body.querySelectorAll('[data-reason]').forEach((b) => (b.onclick = async () => {
    await api(`/api/chat/${c.id}/feedback`, { method: 'POST', body: { messageId: m.id, reason: b.dataset.reason, note: body.querySelector('#fbNote').value } });
    m.fb = b.dataset.reason;
    closeSheet();
    renderMessages(false);
  }));
}

async function loadRefs(c, box) {
  const r = await api(`/api/chat/${c.id}/refs`);
  box.innerHTML = `${r.current ? `<div class="refnow"><img src="${r.current}" alt="而家嘅定妝照"><span>而家用緊呢張</span></div>` : '<p>未揀。未揀之前每張相個樣都會唔同。</p>'}
    ${r.candidates.length ? `<p>撳一張揀做定妝照：</p><div class="refgrid">${r.candidates.map((x) => `<img src="${x.url}" data-file="${esc(x.file)}" alt="候選">`).join('')}</div>` : ''}
    <button class="btn ghost" id="refGen" type="button">生一張候選（WaveSpeed 會收費，每次角度唔同）</button>`;
  box.querySelector('#refGen').onclick = async (e) => {
    e.target.disabled = true;
    e.target.textContent = '生緊…（大約半分鐘）';
    try {
      await api(`/api/chat/${c.id}/refs/generate`, { method: 'POST', body: { n: 1 } });
    } catch (err) {
      alert('生唔到：' + err.message);
    }
    loadRefs(c, box);
  };
  box.querySelectorAll('[data-file]').forEach((img) => (img.onclick = async () => {
    await api(`/api/chat/${c.id}/refs/pick`, { method: 'POST', body: { file: img.dataset.file } });
    loadRefs(c, box);
  }));
}

function openSettings() {
  const c = charOf(S.active);
  const s = c.settings;
  const u = S.state.user;
  let html = `<h3>${esc(c.fullName)} · ${c.age} · ${esc(c.langLabel)}</h3>
    <div class="field"><label>顯示名</label><input type="text" id="setName" value="${esc(s.displayName)}"></div>
    <div class="field"><label>佢點叫你（留空 = 佢自己決定）</label><input type="text" id="setCall" value="${esc(s.callUser)}"></div>
    <h3>性格底座（喺原本性格上微調）</h3>
    ${TRAITS.map(([k, l]) => `<div class="slider"><span>${l}</span><input type="range" min="1" max="5" step="1" data-trait="${k}" value="${s.traits[k]}"><span>${s.traits[k]}</span></div>`).join('')}
    <div class="toggle"><div>真實模式<small>隱藏親密度、心情、快捷句</small></div><input type="checkbox" id="setReal" ${s.realism ? 'checked' : ''}></div>
    <div class="toggle"><div>曖昧玩笑<small>佢會撩你、講雙關同意有所指嘅說話（唔會露骨）。要熟到某個程度先會主動；佢心情差、病咗唔會。</small></div><input type="checkbox" id="setSpicy" ${s.spicy ? 'checked' : ''}></div>
    ${c.hasVoice ? `<div class="toggle"><div>語音<small>佢會喺啱嘅時候 send 預錄語音</small></div><input type="checkbox" id="setVoice" ${s.voice ? 'checked' : ''}></div>` : `<div class="toggle"><div>語音<small>文字＋相（廣東話角色冇語音）</small></div><span class="s">—</span></div>`}
    <div style="margin-top:14px"><button class="btn" id="saveChar">儲存</button></div>
    ${S.state.refsEnabled ? `<h3>定妝照（佢嘅相會跟住呢張臉）</h3><div id="refBox" class="note">載入緊…</div>` : ''}
    <h3>關於你（六個角色都知道）</h3>
    <div class="field"><label>你嘅名</label><input type="text" id="uName" value="${esc(u.name)}"></div>
    <div class="field"><label>你嘅工作／生活</label><textarea id="uJob">${esc(u.job)}</textarea></div>
    <div class="field"><label>生日（可選，例如 3月14日）</label><input type="text" id="uBday" value="${esc(u.birthday)}"></div>
    <button class="btn ghost" id="saveUser">儲存我嘅資料</button>
    <h3>備份</h3>
    <p class="note">下載六個角色嘅全部對話、記憶同設定（JSON）。匯入會取代而家嘅數據（舊檔會自動備份喺 data/ 入面）；claude.ai 版匯出嘅檔都可以喺度匯入。</p>
    <div style="display:flex;gap:8px"><a class="btn ghost" href="/api/export" download>⬇︎ 匯出</a><button class="btn ghost" id="importBtn">⬆︎ 匯入</button><input type="file" id="importFile" accept=".json,application/json" hidden></div>`;
  openSheet(`${s.displayName} · 設定`, html);
  const body = $('#sheetBody');
  body.querySelectorAll('[data-trait]').forEach((r) => (r.oninput = () => (r.nextElementSibling.textContent = r.value)));
  body.querySelector('#saveChar').onclick = async () => {
    const traits = {};
    body.querySelectorAll('[data-trait]').forEach((r) => (traits[r.dataset.trait] = Number(r.value)));
    await api(`/api/chat/${c.id}/settings`, {
      method: 'PUT',
      body: { displayName: body.querySelector('#setName').value, callUser: body.querySelector('#setCall').value, realism: body.querySelector('#setReal').checked, spicy: body.querySelector('#setSpicy').checked, voice: body.querySelector('#setVoice')?.checked, traits },
    });
    await refreshState();
    body.querySelector('#saveChar').textContent = '已儲存 ✓';
  };
  if (S.state.refsEnabled) loadRefs(c, body.querySelector('#refBox'));
  body.querySelector('#importBtn').onclick = () => body.querySelector('#importFile').click();
  body.querySelector('#importFile').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (!confirm('匯入會取代而家嘅對話同記憶，確定？')) return;
    try {
      const r = await api('/api/import', { method: 'POST', body: JSON.parse(await f.text()) });
      alert(`匯入咗 ${r.characters} 個角色`);
      location.reload();
    } catch (err) {
      alert('匯入失敗：' + err.message);
    }
  };
  body.querySelector('#saveUser').onclick = async () => {
    await api('/api/user', { method: 'PUT', body: { name: body.querySelector('#uName').value, job: body.querySelector('#uJob').value, birthday: body.querySelector('#uBday').value } });
    await refreshState();
    body.querySelector('#saveUser').textContent = '已儲存 ✓';
  };
}

// ── 事件 ────────────────────────────────────────────
function bind() {
  $('#switcher').onclick = (e) => {
    const b = e.target.closest('.sw');
    if (b) switchTo(b.dataset.id);
  };
  $('#userStatus').onchange = (e) => api('/api/user', { method: 'PUT', body: { status: e.target.value } });
  const input = $('#input');
  input.oninput = () => {
    input.style.height = 'auto';
    input.style.height = Math.min(120, input.scrollHeight) + 'px';
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) {
      e.preventDefault();
      $('#composer').requestSubmit();
    }
  };
  $('#composer').onsubmit = (e) => {
    e.preventDefault();
    const t = input.value.trim();
    if (!t) return;
    input.value = '';
    input.style.height = 'auto';
    send(t).catch((err) => alert(err.message));
  };
  $('#fileInput').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const data = await readImage(f);
    const caption = input.value.trim();
    input.value = '';
    send(caption, data).catch((err) => alert(err.message));
  };
  $('#chips').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) send(b.textContent);
  };
  $('#quoteCancel').onclick = () => {
    S.quote = null;
    $('#quotebar').hidden = true;
  };

  const box = $('#messages');
  box.addEventListener('click', (e) => {
    const vrow = e.target.closest('[data-voice]');
    if (vrow && e.target.closest('.play, .wave')) return toggleVoice(vrow.dataset.voice, vrow);
    if (vrow && e.target.closest('.tx')) {
      const t = vrow.nextElementSibling;
      t.hidden = !t.hidden;
      return;
    }
    const img = e.target.closest('.photo img');
    if (img) {
      $('#viewerImg').src = img.src;
      $('#viewer').hidden = false;
    }
  });
  const menuFor = (e) => {
    const row = e.target.closest('.row[data-id]');
    if (!row) return;
    e.preventDefault();
    openMenu(row, e.clientX ?? e.touches?.[0]?.clientX, e.clientY ?? e.touches?.[0]?.clientY);
  };
  box.addEventListener('contextmenu', menuFor);
  box.addEventListener('dblclick', menuFor);
  let pressT;
  box.addEventListener('touchstart', (e) => (pressT = setTimeout(() => menuFor(e), 450)), { passive: true });
  box.addEventListener('touchend', () => clearTimeout(pressT));
  box.addEventListener('touchmove', () => clearTimeout(pressT), { passive: true });

  const menu = $('#msgMenu');
  menu.onclick = async (e) => {
    const id = menu.dataset.id;
    const m = S.msgs.get(id);
    const react = e.target.closest('[data-react]');
    const act = e.target.closest('[data-act]')?.dataset.act;
    menu.hidden = true;
    if (react) {
      const mine = (m.reactions || []).find((r) => r.by === 'user');
      const emoji = mine?.emoji === react.dataset.react ? '' : react.dataset.react;
      await api(`/api/chat/${S.active}/react`, { method: 'POST', body: { messageId: id, emoji } });
      m.reactions = (m.reactions || []).filter((r) => r.by !== 'user').concat(emoji ? [{ by: 'user', emoji }] : []);
      renderMessages(false);
    } else if (act === 'quote') {
      S.quote = m;
      $('#quoteText').textContent = m.type === 'photo' ? '📷 ' + (m.text || '相片') : m.type === 'voice' ? '🎤 語音' : m.text;
      $('#quotebar').hidden = false;
      $('#input').focus();
    } else if (act === 'copy') {
      navigator.clipboard?.writeText(m.text || '');
    } else if (act === 'fb') {
      if (m.fb) {
        await api(`/api/chat/${S.active}/feedback`, { method: 'POST', body: { messageId: id, reason: '' } });
        delete m.fb;
        renderMessages(false);
      } else openFeedback(m);
    }
  };
  document.addEventListener('click', (e) => {
    if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true;
  });

  $('#btnAlbum').onclick = () => openAlbum();
  $('#btnMemory').onclick = () => openMemory();
  $('#btnSettings').onclick = () => openSettings();
  $('#sheetClose').onclick = closeSheet;
  $('#sheet').onclick = (e) => { if (e.target.id === 'sheet') closeSheet(); }; // 唔好 return false：會取消 sheet 入面所有 checkbox 嘅 click
  $('#viewer').onclick = () => ($('#viewer').hidden = true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') api(`/api/chat/${S.active}/seen`, { method: 'POST' }).catch(() => {});
  });
}

async function main() {
  bind();
  await refreshState();
  await switchTo(S.active);
  setInterval(() => pollChat().catch(() => {}), 1500);
  setInterval(() => refreshState().catch(() => {}), 5000);
}
main();
