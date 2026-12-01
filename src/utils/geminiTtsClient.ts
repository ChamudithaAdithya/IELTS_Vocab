/**
 * Native Gemini 3.8 Flash-Lite TTS Client (`gemini-3.8-flash-lite-tts`)
 * Calls Google's v1beta REST `generateContent` endpoint with `responseModalities: ['AUDIO']`,
 * converts returned 24kHz 16-bit signed LE PCM (`audio/L16;rate=24000`) into a clean RIFF/WAVE Blob,
 * caches synthesized phrases in an in-memory LRU cache, and resolves authorized TTS models automatically.
 */

import { loadApiKey } from './tutorEngine';

export const GEMINI_TTS_PRIMARY_MODEL = 'gemini-3.8-flash-lite-tts';

const GEMINI_TTS_CANDIDATES = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-flash-preview-tts'
] as const;

export type GeminiTtsVoiceName =
  | 'Aoede'
  | 'Kore'
  | 'Zephyr'
  | 'Leda'
  | 'Callirrhoe'
  | 'Puck'
  | 'Charon'
  | 'Fenrir'
  | 'Orus'
  | 'Enceladus';

export interface GeminiTtsVoiceDescriptor {
  id: GeminiTtsVoiceName;
  label: string;
  gender: 'Female' | 'Male';
  trait: string;
}

export const GEMINI_TTS_VOICES: GeminiTtsVoiceDescriptor[] = [
  { id: 'Aoede', label: 'Aoede', gender: 'Female', trait: 'Breezy & Natural · Conversational' },
  { id: 'Kore', label: 'Kore', gender: 'Female', trait: 'Clear & Firm · IELTS Ideal' },
  { id: 'Zephyr', label: 'Zephyr', gender: 'Female', trait: 'Bright & Friendly' },
  { id: 'Leda', label: 'Leda', gender: 'Female', trait: 'Youthful & Warm' },
  { id: 'Callirrhoe', label: 'Callirrhoe', gender: 'Female', trait: 'Easy-going & Calm' },
  { id: 'Puck', label: 'Puck', gender: 'Male', trait: 'Upbeat & Casual' },
  { id: 'Charon', label: 'Charon', gender: 'Male', trait: 'Calm & Informative' },
  { id: 'Fenrir', label: 'Fenrir', gender: 'Male', trait: 'Energetic & Expressive' },
  { id: 'Orus', label: 'Orus', gender: 'Male', trait: 'Steady & Confident' },
  { id: 'Enceladus', label: 'Enceladus', gender: 'Male', trait: 'Soft & Gentle' }
];

const VERIFIED_TTS_MODEL_KEY = 'lingo_buddy_verified_gemini_tts_model_v1';
const deadTtsModelsByKey = new Map<string, Set<string>>();
let activeGeminiTtsModel: string = GEMINI_TTS_PRIMARY_MODEL;

const geminiTtsAudioCache = new Map<string, Blob>();
const MAX_GEMINI_TTS_CACHE = 48;

export function getActiveGeminiTtsModel(): string {
  return activeGeminiTtsModel;
}

function keySuffix(apiKey: string): string {
  return apiKey.slice(-8) || 'default';
}

function getDeadTtsModels(apiKey: string): Set<string> {
  const k = keySuffix(apiKey);
  let set = deadTtsModelsByKey.get(k);
  if (!set) {
    set = new Set<string>();
    deadTtsModelsByKey.set(k, set);
  }
  return set;
}

function getStickyTtsModel(apiKey: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem(`${VERIFIED_TTS_MODEL_KEY}_${keySuffix(apiKey)}`);
  } catch {
    return null;
  }
}

function setStickyTtsModel(apiKey: string, model: string): void {
  activeGeminiTtsModel = model;
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(`${VERIFIED_TTS_MODEL_KEY}_${keySuffix(apiKey)}`, model);
  } catch {}
}

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Wraps raw 16-bit signed little-endian mono PCM (e.g. `audio/L16;codec=pcm;rate=24000`)
 * in a standard 44-byte RIFF/WAVE header with:
 *  1. Broadcast-grade active-speech RMS loudness normalization (lifts quiet Gemini PCM by up to +12.5 dB
 *     so mobile phone speakers sound crisp and clearly audible without needing external gain)
 *  2. Smooth soft-knee `tanh` peak limiter above 0.85 full-scale (ceiling 0.97) to guarantee zero clipping
 *  3. Subtle 3ms half-cosine fade-in/out to eliminate segment boundary clicks
 */
function wrapPcm16LeToWavBlob(pcmBytes: Uint8Array, sampleRate: number = 24000): Blob {
  const evenLen = pcmBytes.byteLength - (pcmBytes.byteLength % 2);
  const totalSamples = evenLen / 2;
  const buffer = new ArrayBuffer(44 + evenLen);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + evenLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, evenLen, true);

  // Pass 1: Read 16-bit LE samples & measure active-speech RMS (ignoring quiet pauses < -40 dBFS)
  const srcView = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, evenLen);
  let activeSumSq = 0;
  let activeCount = 0;
  let maxAbs = 0;
  for (let i = 0; i < totalSamples; i++) {
    const s = srcView.getInt16(i * 2, true) / 32768;
    const a = Math.abs(s);
    if (a > maxAbs) maxAbs = a;
    if (a > 0.012) {
      activeSumSq += s * s;
      activeCount += 1;
    }
  }

  // Target crisp, loud mobile-friendly broadcast speech (~ -12 dBFS active RMS), capped at +12.5 dB
  let gain = 1.0;
  if (activeCount > 120 && maxAbs > 0.015) {
    const activeRms = Math.sqrt(activeSumSq / activeCount);
    const targetRms = 0.25;
    gain = Math.min(4.2, Math.max(1.15, targetRms / Math.max(0.02, activeRms)));
  } else if (maxAbs > 0.015 && maxAbs < 0.7) {
    gain = Math.min(3.0, 0.85 / maxAbs);
  }

  // Pass 2: Apply loudness gain + smooth soft-knee tanh ceiling limiter + 3ms click-free fades
  const fadeSamples = Math.min(Math.floor(totalSamples / 4), Math.round(sampleRate * 0.003));
  const knee = 0.85;
  const headroom = 0.12; // max asymptotic ceiling = 0.85 + 0.12 = 0.97 (-0.26 dBFS)

  for (let i = 0; i < totalSamples; i++) {
    let x = (srcView.getInt16(i * 2, true) / 32768) * gain;
    const ax = Math.abs(x);
    if (ax > knee) {
      const sign = x < 0 ? -1 : 1;
      x = sign * (knee + headroom * Math.tanh((ax - knee) / headroom));
    }

    if (i < fadeSamples) {
      x *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
    } else if (i >= totalSamples - fadeSamples) {
      const distFromEnd = totalSamples - 1 - i;
      x *= 0.5 * (1 - Math.cos((Math.PI * distFromEnd) / fadeSamples));
    }

    const intVal = Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
    view.setInt16(44 + i * 2, intVal, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function decodeGeminiAudioPayload(base64Data: string, mimeTypeRaw?: string): Blob | null {
  if (!base64Data) return null;
  const bytes = decodeBase64ToUint8Array(base64Data);
  if (bytes.byteLength < 64) return null;

  const mime = (mimeTypeRaw || 'audio/L16;rate=24000').toLowerCase();
  const isRiffWave =
    bytes.byteLength > 44 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45; // "RIFF....WAVE"

  if (isRiffWave) {
    // If standard 16-bit mono PCM WAV, normalize its PCM payload for loud, clear mobile speaker playback
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let audioFmt = 0;
    let numChannels = 0;
    let wavSampleRate = 24000;
    let bitsPerSample = 0;
    let dataOffset = -1;
    let dataSize = 0;
    let off = 12;
    while (off + 8 <= bytes.byteLength) {
      const chunkId =
        String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
      const chunkSize = dv.getUint32(off + 4, true);
      if (chunkId === 'fmt ' && off + 24 <= bytes.byteLength) {
        audioFmt = dv.getUint16(off + 8, true);
        numChannels = dv.getUint16(off + 10, true);
        wavSampleRate = dv.getUint32(off + 12, true) || 24000;
        bitsPerSample = dv.getUint16(off + 22, true);
      } else if (chunkId === 'data') {
        dataOffset = off + 8;
        dataSize = Math.min(chunkSize, bytes.byteLength - dataOffset);
        break;
      }
      off += 8 + chunkSize + (chunkSize % 2);
    }
    if (audioFmt === 1 && numChannels === 1 && bitsPerSample === 16 && dataOffset > 0 && dataSize >= 64) {
      return wrapPcm16LeToWavBlob(bytes.subarray(dataOffset, dataOffset + dataSize), wavSampleRate);
    }
    return new Blob([bytes as unknown as BlobPart], { type: 'audio/wav' });
  }

  const isAlreadyContainerized =
    mime.includes('mpeg') ||
    mime.includes('mp3') ||
    mime.includes('ogg') ||
    mime.includes('webm');

  if (isAlreadyContainerized) {
    const cleanType = mime.split(';')[0] || 'audio/wav';
    return new Blob([bytes as unknown as BlobPart], { type: cleanType });
  }

  const rateMatch = mime.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]) || 24000)) : 24000;
  return wrapPcm16LeToWavBlob(bytes, sampleRate);
}

export interface GeminiTtsSynthResult {
  blob: Blob | null;
  modelUsed?: string;
  error?: string;
}

export async function synthesizeGeminiTtsAudioBlob(params: {
  text: string;
  voice?: GeminiTtsVoiceName;
  apiKey?: string;
  signal?: AbortSignal;
  onFirstByte?: (delivery: 'neural-stream' | 'neural-cache') => void;
}): Promise<GeminiTtsSynthResult> {
  const cleanText = params.text.replace(/[*_#`~[\]]/g, '').trim();
  if (!cleanText) return { blob: null };

  const voice: GeminiTtsVoiceName = params.voice || 'Aoede';
  const cacheKey = `gemini-tts|${voice}|${cleanText}`;
  const cached = geminiTtsAudioCache.get(cacheKey);
  if (cached) {
    params.onFirstByte?.('neural-cache');
    return { blob: cached, modelUsed: activeGeminiTtsModel };
  }

  const apiKey = (params.apiKey || loadApiKey() || '').trim();
  if (!apiKey) {
    return {
      blob: null,
      error: 'Connect a Gemini API key in Audio Settings to use Gemini 3.8 Flash-Lite TTS.'
    };
  }

  if (params.signal?.aborted) return { blob: null };

  const dead = getDeadTtsModels(apiKey);
  const sticky = getStickyTtsModel(apiKey);
  const candidates = Array.from(
    new Set(
      [sticky, ...GEMINI_TTS_CANDIDATES].filter(
        (m): m is string => Boolean(m) && !dead.has(m as string)
      )
    )
  );
  if (candidates.length === 0) {
    candidates.push(...GEMINI_TTS_CANDIDATES);
  }

  let lastError = 'Gemini TTS synthesis failed.';

  for (const model of candidates) {
    if (params.signal?.aborted) return { blob: null };

    const reqCtrl = new AbortController();
    const onParentAbort = () => reqCtrl.abort();
    params.signal?.addEventListener('abort', onParentAbort, { once: true });
    const timeoutId = setTimeout(() => reqCtrl.abort(), 9000);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const hasSinhala = /[\u0D80-\u0DFF]/.test(cleanText);
      const ttsPromptText = hasSinhala
        ? `Read aloud warmly in natural Sri Lankan conversational Sinhala, pronouncing any English words clearly: ${cleanText}`
        : cleanText;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: reqCtrl.signal,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: ttsPromptText }]
            }
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: voice
                }
              }
            }
          }
        })
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        let errDetail = `HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson?.error?.message) errDetail = `${res.status}: ${errJson.error.message}`;
        } catch {}
        lastError = `${model} (${errDetail})`;
        if (res.status === 404) {
          dead.add(model);
        }
        if ([400, 404, 429, 500, 503].includes(res.status)) {
          continue;
        }
        return { blob: null, error: lastError };
      }

      const data = await res.json();
      const parts: any[] = data?.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find(p => p?.inlineData?.data);
      if (!audioPart?.inlineData?.data) {
        lastError = `${model} returned no audio payload.`;
        continue;
      }

      const blob = decodeGeminiAudioPayload(
        audioPart.inlineData.data,
        audioPart.inlineData.mimeType
      );
      if (!blob) {
        lastError = `${model} returned empty audio bytes.`;
        continue;
      }

      setStickyTtsModel(apiKey, model);
      if (geminiTtsAudioCache.size >= MAX_GEMINI_TTS_CACHE) {
        const oldest = geminiTtsAudioCache.keys().next().value;
        if (oldest) geminiTtsAudioCache.delete(oldest);
      }
      geminiTtsAudioCache.set(cacheKey, blob);
      params.onFirstByte?.('neural-stream');
      return { blob, modelUsed: model };
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (params.signal?.aborted) return { blob: null };
      lastError =
        err?.name === 'AbortError'
          ? `${model} timed out (>9s)`
          : `${model} network error (${err?.message || 'unknown'})`;
    } finally {
      clearTimeout(timeoutId);
      params.signal?.removeEventListener('abort', onParentAbort);
    }
  }

  return { blob: null, error: lastError };
}
