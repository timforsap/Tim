// 真實相片（claude.ai 版）：經你喺 claude.ai 加咗嘅 WaveSpeed 連接器生成。
// 流程同 server 版一樣：有定妝照就用 edit 模型跟住張臉畫；唔出樣嘅相唔帶參考；四個模型依次試。
// 相用 base64 返嚟，存喺你私人嘅 artifact 儲存（assets），唔經任何外部網址。
import { MODEL_INFO, DEFAULT_CHAIN, buildImagePrompt, pickShot, refPrompt, promptWithAvoid, modelPrice } from './lib/photoprompt.js';

export const SERVER = 'Wavespeed MCP';
const NO_CACHE = { cache: false };
// 連接器本身嘅問題：換模型都冇用，即刻停
const FATAL = new Set(['server_not_connected', 'needs_reauth', 'capability_disabled', 'permission_denied', 'denied', 'blocked_by_policy', 'selection_required', 'not_declared', 'tool_not_declared', 'response_too_large']);

let mcpP = null;
const getMcp = () => (mcpP ??= claude.use('mcp').catch(() => null));

// 連接器用唔用得：{ ok, reason }
let readyP = null;
export function photoGenStatus(force = false) {
  if (readyP && !force) return readyP;
  readyP = (async () => {
    const mcp = await getMcp();
    if (!mcp) return { ok: false, reason: '呢個畫面用唔到連接器（要喺 claude.ai 入面開，並准許用 WaveSpeed）。' };
    try {
      const r = await mcp.listTools(SERVER);
      const s = r?.servers?.find((x) => x.server === SERVER);
      if (!s) return { ok: false, reason: '搵唔到 WaveSpeed 連接器：喺 claude.ai 嘅設定 → 連接器加返佢。' };
      if (s.authStatus === 'needs_reauth') return { ok: false, reason: 'WaveSpeed 連接器要重新登入（claude.ai 設定 → 連接器）。' };
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: errText(e) };
    }
  })();
  return readyP;
}

export function errText(e) {
  const code = e?.code;
  if (code === 'server_not_connected') return '未連接 WaveSpeed（claude.ai 設定 → 連接器）。';
  if (code === 'needs_reauth') return 'WaveSpeed 連接器要重新登入。';
  if (code === 'capability_disabled' || code === 'permission_denied' || code === 'denied') return '你未准許呢頁用 WaveSpeed 連接器。';
  if (code === 'response_too_large') return '相太大，傳唔返嚟。';
  if (/^全部模型都失敗/.test(e?.message || '')) return /balance|insufficient|餘額/i.test(e.message) ? 'WaveSpeed 戶口餘額唔夠' : '四個模型都出唔到（可能服務繁忙或者內容被拒）';
  return (e?.message || String(e || '')).slice(0, 160);
}

const parse = (p) => {
  if (typeof p === 'string') {
    try { return JSON.parse(p); } catch { return { error: p }; }
  }
  return p || {};
};

function b64ToBlob(b64, type = 'image/jpeg') {
  const s = atob(String(b64).replace(/^data:image\/\w+;base64,/, ''));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return new Blob([u], { type });
}

// 參考相淨係畀塊面：剪出嚟縮細，放喺空白底中間。成張畀，模型會連構圖、頭位、手臂都照抄（張張一樣角度）。
// 定妝照係大頭相（refPrompt），塊面一定喺上半部中間。
export async function faceCard(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight;
  const [cw, ch] = [w * 0.66, h * 0.6];
  const k = 300 / Math.max(cw, ch);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 640;
  const g = cv.getContext('2d');
  g.fillStyle = '#ececec';
  g.fillRect(0, 0, 640, 640);
  g.drawImage(img, w * 0.12, 0, cw, ch, (640 - cw * k) / 2, (640 - ch * k) / 2, cw * k, ch * k);
  return cv.toDataURL('image/jpeg', 0.92);
}

// 定妝照只存 asset id（db 唔放相）；用嗰陣先由 asset 讀返、縮細，留喺記憶體
const refCache = new Map(); // assetId -> data URI
async function refDataUri(store, cid) {
  const r = store.refs[cid];
  if (!r?.assetId) return null;
  if (!refCache.has(r.assetId)) refCache.set(r.assetId, await faceCard(r.url || '/_blob/' + r.assetId));
  return refCache.get(r.assetId);
}

// 等一個 prediction 完成，返回 base64
async function waitRaw(mcp, first, until) {
  let p = first;
  while (!p.done) {
    if (Date.now() > until) throw new Error('等太耐');
    if (!p.id) throw new Error(p.error || p.message || '冇 prediction id');
    p = parse((await mcp.callTool(SERVER, 'get_prediction', { id: p.id, wait_seconds: 60 }, NO_CACHE)).payload);
  }
  if (p.status && p.status !== 'completed') throw new Error(`${p.status}${p.error ? '：' + p.error : ''}`);
  const out = p.outputs?.[0];
  if (!out) throw new Error(p.error || '冇結果');
  if (/^https?:\/\//.test(out)) throw new Error('返咗網址而唔係 base64');
  return out;
}
const waitPrediction = async (mcp, first, until) => b64ToBlob(await waitRaw(mcp, first, until));

// 語音用：跑一個模型，返 base64
export async function runRaw(model, input) {
  const mcp = await getMcp();
  if (!mcp) throw Object.assign(new Error('用唔到連接器'), { code: 'capability_disabled' });
  const r = await mcp.callTool(SERVER, 'run_model', { model, input: { ...input, enable_base64_output: true }, wait_seconds: 60 }, NO_CACHE);
  return waitRaw(mcp, parse(r.payload), Date.now() + 2 * 60000);
}

async function runOne(model, input, onSubmit) {
  const mcp = await getMcp();
  if (!mcp) throw Object.assign(new Error('用唔到連接器'), { code: 'capability_disabled' });
  const r = await mcp.callTool(SERVER, 'run_model', { model, input: { ...input, enable_base64_output: true }, wait_seconds: 90 }, NO_CACHE);
  const p = parse(r.payload);
  if (p.id) onSubmit?.({ id: p.id, model });
  return waitPrediction(mcp, p, Date.now() + 4 * 60000);
}

// 按次序試每個模型
async function runChain(prompt, ref, onSubmit) {
  const errors = [];
  for (const name of DEFAULT_CHAIN) {
    const m = MODEL_INFO[name];
    const model = ref ? m.edit : m.t2i;
    try {
      const blob = await runOne(model, { ...m.params, prompt, ...(ref ? { images: [ref] } : {}) }, onSubmit);
      if (errors.length) console.warn(`[photo] 用咗後備模型 ${model}（之前：${errors.join('；')}）`);
      return { blob, model };
    } catch (e) {
      if (FATAL.has(e?.code)) throw e;
      errors.push(`${model} → ${errText(e)}`);
    }
  }
  throw new Error(`全部模型都失敗：${errors.join('；')}`);
}

// 角色 send 相：m.photo = { scene, showsFace, flirty }
export async function generateCharPhoto(store, c, m) {
  let ref = null;
  if (m.photo.showsFace) ref = await refDataUri(store, c.id).catch((e) => (console.warn('[ref]', e), null)); // 唔出樣嘅相唔帶參考，否則模型會畫埋張臉
  if (m.photo.showsFace) { // 每次（重試都係）派一個近排未用過嘅鏡頭
    const recent = (store.msgs[c.id] || []).filter((x) => x !== m && x.photo?.shot).map((x) => x.photo.shot);
    m.photo.shot = pickShot(m.photo, m.photo.shot ? [...recent, m.photo.shot] : recent);
  }
  const prompt = promptWithAvoid(buildImagePrompt(c, m.photo, { withRef: !!ref, card: true }));
  const { blob, model } = await runChain(prompt, ref, (pred) => {
    m.photo.pred = { ...pred, at: Date.now() };
    store.saveMessages(c.id, [m]);
  });
  return finish(store, c, m, blob, model);
}

// 重新載入頁面之後：接返之前未完成嘅 prediction
export async function resumeCharPhoto(store, c, m) {
  const mcp = await getMcp();
  if (!mcp) throw new Error('用唔到連接器');
  const blob = await waitPrediction(mcp, { id: m.photo.pred.id, done: false }, Date.now() + 3 * 60000);
  return finish(store, c, m, blob, m.photo.pred.model);
}

async function finish(store, c, m, blob, model) {
  store.addPhotoCost(modelPrice(model));
  const up = await store.uploadPhoto(blob);
  if (!up) throw new Error('存唔到相（呢個畫面冇儲存空間）');
  m.photo.url = up.url;
  m.photo.assetId = up.assetId;
  m.photo.model = model;
  m.photo.status = 'done';
  delete m.photo.redo;
  delete m.photo.redoError;
  delete m.photo.pred;
  store.saveMessages(c.id, [m]);
  return up.url;
}

// ── 定妝照 ──
// 候選存做 asset，清單只留喺今次開咗嘅頁面（每撳一次加一張，角度輪住轉）；揀咗先記低 asset id
const refTurn = {};
export async function generateRefCandidates(store, c, n = 1) {
  const start = (refTurn[c.id] ??= Math.floor(Math.random() * 4));
  refTurn[c.id] += n;
  const results = await Promise.allSettled(Array.from({ length: n }, (_, i) => runChain(promptWithAvoid(refPrompt(c, start + i)), null)));
  const items = [];
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    store.addPhotoCost(modelPrice(r.value.model), { ref: true });
    const up = await store.uploadPhoto(r.value.blob);
    if (!up) throw new Error('存唔到相（呢個畫面冇儲存空間）');
    items.push(up);
  }
  if (!items.length) {
    const e = results.find((r) => r.status === 'rejected')?.reason;
    throw e || new Error('生唔到候選');
  }
  store.refCands[c.id] = (store.refCands[c.id] || []).concat(items).slice(-6);
  return items;
}

export function pickRef(store, cid, i) {
  const it = store.refCands[cid]?.[i];
  if (!it) return false;
  store.setRef(cid, { url: it.url, assetId: it.assetId, at: Date.now() });
  return true;
}

// WaveSpeed 餘額（US$）；攞唔到就 null
export async function photoBalance() {
  try {
    const mcp = await getMcp();
    if (!mcp) return null;
    const p = parse((await mcp.callTool(SERVER, 'get_balance', {}, NO_CACHE)).payload);
    const b = Number(p.balance);
    return Number.isFinite(b) ? b : null;
  } catch (e) {
    console.warn('[balance]', e);
    return null;
  }
}
