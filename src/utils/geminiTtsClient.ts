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
 * in a standard 44-byte RIFF/WAVE header with a tiny 3ms click-free fade-in/out.
 */
function wrapPcm16LeToWavBlob(pcmBytes: Uint8Array, sampleRate: number = 24000): Blob {
  const evenLen = pcmBytes.byteLength - (pcmBytes.byteLength % 2);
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

  const dest = new Uint8Array(buffer, 44, evenLen);
  dest.set(pcmBytes.subarray(0, evenLen));

  // Subtle 3ms half-cosine fade-in & fade-out to eliminate boundary clicks
  const totalSamples = evenLen / 2;
  const fadeSamples = Math.min(Math.floor(totalSamples / 4), Math.round(sampleRate * 0.003));
  for (let i = 0; i < fadeSamples; i++) {
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
    const headOff = 44 + i * 2;
    view.setInt16(headOff, Math.round(view.getInt16(headOff, true) * gain), true);
    const tailIdx = totalSamples - 1 - i;
    const tailOff = 44 + tailIdx * 2;
    view.setInt16(tailOff, Math.round(view.getInt16(tailOff, true) * gain), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function decodeGeminiAudioPayload(base64Data: string, mimeTypeRaw?: string): Blob | null {
  if (!base64Data) return null;
  const bytes = decodeBase64ToUint8Array(base64Data);
  if (bytes.byteLength < 64) return null;

  const mime = (mimeTypeRaw || 'audio/L16;rate=24000').toLowerCase();
  const isAlreadyContainerized =
    mime.includes('wav') ||
    mime.includes('mpeg') ||
    mime.includes('mp3') ||
    mime.includes('ogg') ||
    mime.includes('webm') ||
    (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46); // "RIFF"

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
