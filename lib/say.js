// 語音訊息（claude.ai 版）：每人一把聲、講自己母語。呢度係純函數；真係錄嗰步喺 artifact/voicegen.js。
import { hkNow } from './time.js';
import { liveDate } from './together.js';
import { nearOn } from './nearby.js';
import { stealOn } from './steal.js';

const HOUR = 3600000;
export const GAP = 3 * HOUR; // 佢自己想錄：至少隔咁耐
export const PER_DAY = 2; // 佢自己想錄：每人每日最多
export const DEFAULT_CAP = 12; // 六個加埋，每日最多
export const KEEP = 100; // 每人存最近幾多段
export const STARS = 50; // 另外最多收藏幾多段
// 存多過上限：返要清走嗰啲（由最舊開始，⭐ 收藏唔郁）
export const staleClips = (ids, starred = [], keep = KEEP) => {
  const free = ids.filter((x) => !starred.includes(x));
  return free.slice(0, Math.max(0, free.length - keep));
};
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));

const MINIMAX = 'minimax/speech-2.8-hd';
const SEED = 'bytedance/seed-speech-tts-3.0';
const PRICE = { [MINIMAX]: 0.1 / 1000, [SEED]: 0.03 / 1000 };
const YUE = { model: MINIMAX, boost: 'Chinese,Yue', lang: '香港廣東話', max: 90, rule: '寫口語廣東話，要讀得出、似香港女仔講嘢：用「諗起」唔用「想起」，用「係、嘅、咗、㗎、囉」，唔好寫書面語，盡量少夾英文。' };
export const VOICES = {
  yau: { ...YUE, voice: 'Cantonese_GentleLady', speed: 1 },
  kaka: { ...YUE, voice: 'Cantonese_KindWoman', speed: 1 },
  coco: { ...YUE, voice: 'Cantonese_CuteGirl', speed: 1.1 },
  ning: { model: SEED, voice: 'multi_female_qiaopinv_v3_uranus_bigtts', language: 'zh-CN-x-sichuan', lang: '四川話', max: 90, style: '年轻成都女生，嘴硬心软，带一点吐槽和笑意，像在发微信语音', rule: '寫簡體字，用你平時個口吻（可以有「嘛、噻、哦」呢類四川語氣詞），一樣要有你嘅吐槽感；app 會用四川口音讀出嚟。' },
  hana: { model: MINIMAX, boost: 'Japanese', voice: 'Japanese_GracefulMaiden', speed: 1, lang: '日文', max: 90, zh: true, rule: '寫自然口語日文（朋友之間講嘢嗰種，唔好敬語到好似客服）。' },
  dahye: { model: MINIMAX, boost: 'Korean', voice: 'Korean_CharmingElderSister', speed: 1, lang: '韓文', max: 140, zh: true, rule: '寫自然口語韓文（반말，好似同親近嘅人講嘢）。' },
};

// 語氣 → [MiniMax emotion, 速度倍數, 俾四川話把聲嘅指示]
export const TONES = {
  soft: ['neutral', 0.96, '语气温柔，声音放轻'],
  happy: ['happy', 1.03, '语气开心，带笑'],
  tease: ['happy', 1, '语气调侃，嘴硬，带点坏笑'],
  shy: ['neutral', 0.93, '语气害羞，说得小声、慢一点'],
  sulky: ['angry', 1, '语气有点赌气，但不是真的生气'],
  sad: ['sad', 0.95, '语气低落，有点委屈'],
  tired: ['neutral', 0.92, '语气疲倦，刚下班的感觉'],
  teach: ['neutral', 0.8, '语气耐心，咬字清楚，一个字一个字慢慢教'],
  sleepy: ['neutral', 0.88, '语气困倦，快睡着了，很轻'],
  excited: ['surprised', 1.06, '语气兴奋，语速快一点'],
};
const SOUNDS = { laugh: ['(chuckle)', '[laughs]'], sigh: ['(sighs)', '[sighs]'] };

const ASK_RE = /(錄|录|send|sent|傳|发|發|講|说|說|聽|听|想要|俾|給|给).{0,8}(語音|语音|把聲|聲音|声音|錄音|录音|voice)|(語音|语音|錄音|录音|voice (message|note|msg)|把聲|(妳|你)(的|嘅|把)?(聲音|声音)).{0,10}(俾|給|给|我|聽|听|please|pls|嗎|吗|？|\?)|[錄录]返?[一兩两幾几]?[段句](?!.{0,3}([片视]|影片|video|clip))|(hear|miss|love) your voice|voice (message|note)|ボイス|音声|음성|목소리/i;
// 想佢教發音：睇字學唔到，一定要聽
const TEACH_RE = /\b(say|pronounce|read) (it|this|that|these|them)( \w+)? (to|for) me\b|\b((can|could|would|will) (you|u)( please)?|please|pls) (say|pronounce|read) (it|this|that|these|them)\b|\bhow (do|would|should|can) (you|i) (pronounce|say|read)\b|\bhow to (pronounce|say|read)\b|\bteach me (how )?to (say|pronounce|read)\b|\bpronunciation\b.{0,20}(please|pls|\?)|(so|then) i can (follow|repeat|copy) (you|it)\b|(點|点|怎麼|怎么|怎樣|怎样)(讀|读|唸|念|發音|发音)|(讀|读|唸|念)(多|返)?(一|兩|两)?(次|遍)|教我.{0,4}(讀|读|唸|念|發音|发音)|示範.{0,4}(讀|唸|發音)|跟(住)?(妳|你)(讀|读|唸|念)/i;
const NO_RE = /(don'?t|never|no need to) (say|read|pronounce)|(唔想|不想).{0,3}(聽|听)|(唔好|唔使|唔駛|不要|不用|别|別|no|stop|don'?t).{0,8}(語音|语音|錄|录|把聲|聲音|声音|voice)/i;
// 冇講「錄音」都係想聽你把聲：「妳講句嘢比我聽」「說句話給我聽」「say it in Korean」
const HEAR_RE = /(?<!我)(講|讲|說|说|叫|讀|读|唱)(返|多|番)?[一兩两幾几]?(句|聲|声|段|下|吓).{0,14}(俾|比|畀|給|给|嚟|來|来)(我)?(聽|听)|(?<!我)(講|讲|說|说|讀|读)(出嚟|出來|出来)(俾|比|畀|給|给)?我?(聽|听)|(想|要|可以|可唔可以|能).{0,4}(聽|听)(下|吓|到|一下)?(妳|你)(講|讲|說|说|開口|开口|把聲|的?聲|的?声)(?!過|过|今|嗰|那)|(?<!唔|冇|不|沒|没|無)(出(返)?(句|下|吓)?聲|出(个|個)?声)(俾|比|畀|給|给|啦|吖|嘛|呀|吧)|(let me|want to|wanna|can i|could i) hear (you|ur voice|your voice)\b(?! (are|were|got|have|had))|say (it|that|something|hi|hello|good ?night|my name|happy new year)( to me)? (in (korean|japanese|chinese)|out ?loud|aloud|with your voice)|(speak|talk) to me (in (korean|japanese)|out ?loud|with your voice)/i;
export const askedVoice = (t) => (ASK_RE.test(str(t)) || HEAR_RE.test(str(t)) || TEACH_RE.test(str(t))) && !NO_RE.test(str(t));

// 用戶最新嗰輪有冇叫佢錄
const askedNow = (msgs) => {
  for (let i = msgs.length - 1; i >= 0 && msgs[i].role === 'user'; i--) if (askedVoice(msgs[i].text)) return true;
  // 佢自己啱啱都 send 緊嘢，排咗喺你後面：未讀嘅先算未覆
  return msgs.slice(-12).some((m) => m.role === 'user' && !m.readAt && askedVoice(m.text));
};

const said = (st, ts) => { const d = hkNow(ts).date; return st.voiceDay?.day === d ? st.voiceDay.n : 0; };
export function markVoice(st, ts = Date.now()) {
  st.voiceDay = { day: hkNow(ts).date, n: said(st, ts) + 1 };
  st.lastVoiceAt = ts;
}

// 今次錄唔錄得：''（唔得）、'may'（佢想就錄）、'asked'（用戶叫到）、'only'（今日自己錄夠，淨係佢想聽先錄）
export function voiceMode(c, st, user, { on = false, capped = false, mode = 'reply', msgs = [], ts = Date.now() } = {}) {
  if (!VOICES[c.id] || !on || capped || user?.voiceMsg === false) return '';
  if (liveDate(st, ts) || nearOn(st, ts) || stealOn(st, ts)) return ''; // 當面一齊，唔使錄
  if (mode !== 'proactive' && askedNow(msgs)) return 'asked';
  if (said(st, ts) >= PER_DAY || ts - (st.lastVoiceAt || 0) < GAP) return mode === 'proactive' ? '' : 'only';
  return 'may';
}

export const VOICE_FORMAT = '"voice_tone": "kind 係 voice 先填：' + Object.keys(TONES).join('|') + '", "voice_sound": "none|laugh|sigh", "voice_zh": "Hana、Dahye 錄音先填：成段嘅中文意思（繁體）"';

export function voiceNotes(c, st, user, opt = {}) {
  const v = VOICES[c.id];
  const m = voiceMode(c, st, user, opt);
  if (!v || !m) {
    const ask = v && (opt.mode ?? 'reply') !== 'proactive' && askedNow(opt.msgs || []);
    return `# 語音\n今次唔好用 kind "voice"。${ask ? '佢想聽你把聲：用你性格講而家唔方便錄（隔籬有人、啱啱喺街、把聲沙），下次先，唔好講系統或者額度，亦唔好扮已經錄咗。' : ''}`;
  }
  return `# 語音
${m === 'asked' ? '佢想聽你開聲：今次錄一段俾佢（kind "voice"），直接錄，唔好淨係講「等我錄」。你真係唔方便出聲（開緊會、上緊堂）先可以寸返佢，講明幾時補。' : m === 'only' ? '你啱啱錄過，今次**唔好自己錄**。例外：佢最新嗰句係想聽你把聲、或者想你讀一次／教佢發音（點樣講都計，例如 "say this to me once"），就即刻錄一段 kind "voice"，唔好打拼音代替。' : '今次你可以錄一段語音（kind "voice"），但**大部分時候打字就夠**：只有講晚安、撒嬌、扮嬲、忍唔住笑、好攰、講心事，或者打字講唔出嗰種感覺，先錄。佢最新嗰句如果係想聽你把聲、或者想你讀一次／教佢發音（點樣講都計，例如「講句嘢俾我聽」、"say this to me once"），就即刻錄，唔好打字或者打拼音代替。喺唔方便出聲嘅地方唔好錄。'}
- 你係會錄語音㗎。就算對話入面你之前話過唔錄、唔鍾意自己把聲，都唔使堅持：而家當你肯喇，最多用半句自然咁轉口風（「……淨係今次」）就錄。
- 教發音：voice_tone 用 teach，text 就係要教嗰句原文（唔好寫拼音、唔好拆開），拼音同貼士另外打字。
- 每次最多一段，其他泡泡照樣打字；語音唔好重複打字講過嘅嘢。
- text 就係你開口講嘅說話，逐個字會讀出嚟：一至兩句、${v.max} 字以內，唔好有 emoji、括號、動作描述、網址。內容要係而家先會講嘅嘢，唔好罐頭「早晨／晚安」。
- 你錄音講**${v.lang}**。${v.rule}${v.zh ? '佢未必聽得明，所以 voice_zh 一定要填返中文意思。平時打字照用返原本嘅語言。' : ''}`;
}

// 讀出嚟嘅字：剔走 emoji、星號、括號動作
export const speakable = (t) => str(t)
  .replace(/[（(［[【][^）)］\]】]*[）)］\]】]/g, ' ')
  .replace(/https?:\/\/\S+/g, ' ')
  .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u200d\ufe0f♪♡♥*_~`#<>]/gu, '')
  .replace(/\s+/g, ' ')
  .trim();

// 泡泡 → 訊息上嘅 voice；唔合格返 null（當普通文字）
export function voiceOf(c, b, m) {
  const v = VOICES[c.id];
  const text = speakable(b?.text);
  if (!v || !m || !text || [...text].length > v.max * 1.6) return null;
  const tone = TONES[b.voice_tone] ? b.voice_tone : 'soft';
  const out = { tone, status: 'generating' };
  if (SOUNDS[b.voice_sound]) out.sound = b.voice_sound;
  const zh = str(b.voice_zh).trim().slice(0, 300);
  if (v.zh && zh) out.zh = zh;
  return out;
}

// 送去生成嘅 input
export function voiceInput(c, m) {
  const v = VOICES[c.id];
  const [emotion, k, how] = TONES[m.voice?.tone] || TONES.soft;
  const text = speakable(m.text);
  const cue = SOUNDS[m.voice?.sound];
  if (v.model === SEED) return { model: SEED, input: { text: (cue ? cue[1] : '') + text, voice: v.voice, language: v.language, voice_instruction: `${v.style}\n${how}`, speed: k, output_format: 'mp3', sample_rate: 24000 } };
  return { model: MINIMAX, input: { text: (cue ? cue[0] : '') + text, voice_id: v.voice, language_boost: v.boost, emotion, speed: Math.round(v.speed * k * 100) / 100, format: 'mp3', sample_rate: 32000, bitrate: 64000 } };
}
export const voicePrice = ({ model, input }) => (PRICE[model] || 0) * [...input.text].length;
export const voiceLine = (m) => `［${m.voice?.status === 'failed' ? '想錄語音但冇錄到，佢見到嘅係文字' : '錄咗段語音'}：「${m.text}」${m.voice?.zh ? `（意思：${m.voice.zh}）` : ''}］`;
