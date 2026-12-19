// 預生成語音池：每個有語音嘅角色 6 段（morning／night／miss／tired／care／cheer）。
// 用法：OMNIVOICE_URL=http://localhost:8000 npm run voices
// 已經有嘅檔案會 skip；加新句只需改 lib/characters.js 嘅 voice.lines 再跑（刪咗舊檔先會重錄）。
// 注意：OmniVoice 本地 CPU 一段要幾分鐘，所以先要預生成，唔可以即時講。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CHARACTERS, VOICE_CATEGORIES } from '../lib/characters.js';

const BASE = process.env.OMNIVOICE_URL || 'http://localhost:8000';
const OUT = path.resolve('voice/pool');
fs.mkdirSync(OUT, { recursive: true });
const manifestPath = path.join(OUT, 'manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : [];

const has = (bin) => {
  try {
    execFileSync(bin, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
const ffmpeg = has('ffmpeg');

function duration(file) {
  try {
    return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim()) || null;
  } catch {
    return null;
  }
}

for (const c of CHARACTERS.filter((x) => x.voice)) {
  for (const cat of VOICE_CATEGORIES) {
    const text = c.voice.lines[cat];
    const base = `${c.id}-${cat}`;
    const existing = fs.readdirSync(OUT).find((f) => f.startsWith(base + '.'));
    if (existing) {
      console.log(`skip ${existing}`);
      continue;
    }
    console.log(`生成 ${base}：${text}`);
    const t0 = Date.now();
    const r = await fetch(`${BASE}/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, language: c.voice.language, instruct: c.voice.instruct, seed: c.voice.seed, num_step: 16 }),
    });
    if (!r.ok) throw new Error(`OmniVoice HTTP ${r.status}: ${await r.text()}`);
    let buf;
    const type = r.headers.get('content-type') || '';
    if (type.startsWith('audio/')) buf = Buffer.from(await r.arrayBuffer());
    else {
      const j = await r.json();
      const b64 = j.audio || j.b64 || j.data;
      if (b64) buf = Buffer.from(String(b64).replace(/^data:audio\/\w+;base64,/, ''), 'base64');
      else if (j.url || j.path) buf = Buffer.from(await (await fetch(new URL(j.url || j.path, BASE))).arrayBuffer());
    }
    if (!buf) throw new Error('OmniVoice 回應入面搵唔到音訊，請按你嘅 VoiceStudio 版本改呢段');
    const wav = path.join(OUT, `${base}.wav`);
    fs.writeFileSync(wav, buf);
    let file = `${base}.wav`;
    if (ffmpeg) {
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-qscale:a', '3', path.join(OUT, `${base}.mp3`)]);
      fs.unlinkSync(wav);
      file = `${base}.mp3`;
    }
    const entry = { character: c.id, category: cat, text, file, duration: duration(path.join(OUT, file)), language: c.voice.language, instruct: c.voice.instruct, seed: c.voice.seed, num_step: 16 };
    const i = manifest.findIndex((m) => m.character === c.id && m.category === cat);
    if (i >= 0) manifest[i] = entry;
    else manifest.push(entry);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`  ✓ ${file}（${Math.round((Date.now() - t0) / 1000)} 秒）`);
  }
}
console.log('完成。manifest：', manifestPath);
