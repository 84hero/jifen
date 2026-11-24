'use client';

/**
 * 儿童向的听觉反馈：全部用 Web Audio 合成，不依赖音频文件。
 * 语音用浏览器自带 TTS（zh-CN），只在用户刚点过屏幕时触发，符合 iOS 的播放策略。
 * 声音开关存在 localStorage，家长可以在「我的」里关掉。
 */

const KEY = 'fp-sound';
const VOICE_KEY = 'fp-voice';

let audio: AudioContext | null = null;
/**
 * 默认静音：只有儿童中心正常页面会把它打开。
 * 入口页、家庭码选择页、家长登录、家长中心等都保持静音，
 * 避免错误提示在没进入孩子页面时被朗读出来。
 */
let quietRole = true;

export function setQuietMode(on: boolean): void {
  quietRole = on;
  if (on) stopSpeaking();
}

function readPref(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePref(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 忽略隐私模式下的写入失败
  }
}

export function isSoundOn(): boolean {
  return readPref(KEY) !== 'off';
}

export function setSound(on: boolean): void {
  writePref(KEY, on ? 'on' : 'off');
  if (!on) stopSpeaking();
}

/** 语音播报开关。没有单独设置过时，跟随「音效」开关（兼容旧版本只存了一个开关） */
export function isVoiceOn(): boolean {
  const voice = readPref(VOICE_KEY);
  if (voice === 'on') return true;
  if (voice === 'off') return false;
  return isSoundOn();
}

export function setVoice(on: boolean): void {
  writePref(VOICE_KEY, on ? 'on' : 'off');
  if (!on) stopSpeaking();
}

function ctx(): AudioContext | null {
  if (typeof window === 'undefined' || quietRole || !isSoundOn()) return null;
  try {
    if (!audio) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audio = new Ctor();
    }
    if (audio.state === 'suspended') void audio.resume();
    return audio;
  } catch {
    return null;
  }
}

type Note = { f: number; t: number; d: number; type?: OscillatorType; gain?: number; slideTo?: number };

function play(notes: Note[]): void {
  const c = ctx();
  if (!c) return;
  const t0 = c.currentTime;
  for (const n of notes) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = n.type ?? 'sine';
    osc.frequency.setValueAtTime(n.f, t0 + n.t);
    if (n.slideTo) osc.frequency.exponentialRampToValueAtTime(n.slideTo, t0 + n.t + n.d);
    const peak = n.gain ?? 0.9;
    gain.gain.setValueAtTime(0.0001, t0 + n.t);
    gain.gain.linearRampToValueAtTime(peak, t0 + n.t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.t + n.d);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0 + n.t);
    osc.stop(t0 + n.t + n.d + 0.03);
  }
}

/** 成功：向上三连音，明亮 */
export function sfxSuccess(): void {
  play([
    { f: 784, t: 0, d: 0.16 },
    { f: 1046, t: 0.13, d: 0.18 },
    { f: 1318, t: 0.26, d: 0.3 },
  ]);
}

/** 金币：短促清脆，用于家长记分成功 */
export function sfxCoin(): void {
  play([
    { f: 1046, t: 0, d: 0.08, type: 'triangle' },
    { f: 1568, t: 0.07, d: 0.14, type: 'triangle' },
  ]);
}

/** 失败/不够：两段下滑的闷音，不刺耳 */
export function sfxFail(): void {
  play([
    { f: 300, t: 0, d: 0.22, type: 'triangle', gain: 0.6, slideTo: 180 },
    { f: 260, t: 0.18, d: 0.26, type: 'triangle', gain: 0.45, slideTo: 150 },
  ]);
}

/** 按下数字键的轻响 */
export function sfxTick(): void {
  play([{ f: 1200, t: 0, d: 0.05, type: 'square', gain: 0.35 }]);
}

/** 关闭 / 删除的短音 */
export function sfxSoft(): void {
  play([{ f: 660, t: 0, d: 0.09, type: 'sine', gain: 0.4, slideTo: 520 }]);
}

let voices: SpeechSynthesisVoice[] = [];

function zhVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  if (voices.length === 0) voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang === 'zh-CN' && /Xiaoxiao|Ting|Mei|Huihui|Yaoyao/i.test(v.name)) ??
    voices.find((v) => v.lang === 'zh-CN') ??
    voices.find((v) => v.lang?.toLowerCase().startsWith('zh')) ??
    null
  );
}

/** 用中文语音说一句话，会打断上一句 */
export function speak(text: string): void {
  if (typeof window === 'undefined' || quietRole || !isVoiceOn()) return;
  const clean = String(text ?? '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .trim();
  if (!clean) return;
  const synth = window.speechSynthesis;
  if (!synth) return;
  try {
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(clean.slice(0, 80));
    utter.lang = 'zh-CN';
    utter.rate = 1;
    utter.pitch = 1.15;
    utter.volume = 1;
    const v = zhVoice();
    if (v) utter.voice = v;
    synth.speak(utter);
  } catch {
    // 不支持 TTS 的浏览器直接静默
  }
}

/** 把接口返回的消息直接读出来（失败提示、成功提示都可以用），避免用户再去点「听」 */
export function sayMessage(message: string | null | undefined, fallback?: string): void {
  speak(message && message.trim() ? message : fallback ?? '');
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

/** 首次交互时预热一遍，让 TTS 和中文字库早点就绪 */
export function warmUpAudio(): void {
  if (typeof window === 'undefined') return;
  ctx();
  zhVoice();
}
