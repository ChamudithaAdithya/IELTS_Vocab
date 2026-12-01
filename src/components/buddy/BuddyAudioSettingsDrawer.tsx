import React from 'react';
import { Key, Radio, RefreshCw, Sparkles, Volume2, X } from 'lucide-react';
import type { BuddySpeechEngine } from '../../types/speakingBuddy';
import {
  GEMINI_TTS_PRIMARY_MODEL,
  GEMINI_TTS_VOICES,
  type AppVoiceOption,
  type BuddyVoiceConfig,
  type GeminiTtsVoiceName,
  type KokoroEngineStatus
} from '../../utils/speech';

export interface BuddyAudioSettingsDrawerProps {
  speechEngine: BuddySpeechEngine;
  isListening: boolean;
  onSelectEngine: (eng: BuddySpeechEngine) => void;
  recognitionLang: string;
  onSelectAccent: (lang: string) => void;
  continuousMode: boolean;
  onToggleContinuousMode: () => void;
  onOpenMicDiagnostic: () => void;
  apiKey: string;
  onOpenApiModal: () => void;
  buddyVoiceConfig: BuddyVoiceConfig;
  onUpdateBuddyVoiceConfig: (patch: Partial<BuddyVoiceConfig>) => void;
  kokoroStatus: KokoroEngineStatus;
  osVoiceOptions: AppVoiceOption[];
  onTestSelectedVoice: () => void;
  voiceTestFeedback: { tone: 'loading' | 'ok' | 'error'; message: string } | null;
  onClearVoiceTestFeedback: () => void;
}

export const BuddyAudioSettingsDrawer: React.FC<BuddyAudioSettingsDrawerProps> = ({
  speechEngine,
  isListening,
  onSelectEngine,
  recognitionLang,
  onSelectAccent,
  continuousMode,
  onToggleContinuousMode,
  onOpenMicDiagnostic,
  apiKey,
  onOpenApiModal,
  buddyVoiceConfig,
  onUpdateBuddyVoiceConfig,
  kokoroStatus,
  osVoiceOptions,
  onTestSelectedVoice,
  voiceTestFeedback,
  onClearVoiceTestFeedback
}) => {
  return (
    <div className="shrink-0 relative z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xl px-3.5 sm:px-5 py-3 sm:py-4 max-h-[72dvh] overflow-y-auto overscroll-contain shadow-sm animate-in fade-in duration-150 space-y-3.5">
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-3 sm:gap-4 items-end">
        <div className="space-y-1.5 md:col-span-2">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Speech Input Engine (Your Mic · 0% Auto-Correction)
          </span>
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            <button
              type="button"
              disabled={isListening}
              onClick={() => onSelectEngine('live-solo')}
              className={`py-1.5 px-2 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1 sm:gap-1.5 ${
                speechEngine === 'live-solo'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Real-time streaming STT (< 300ms live words, 0ms post-speech wait) + recorded audio"
            >
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Live Streaming</span>
            </button>
            <button
              type="button"
              disabled={isListening}
              onClick={() => onSelectEngine('gemini-cloud')}
              className={`py-1.5 px-2 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1 sm:gap-1.5 ${
                speechEngine === 'gemini-cloud'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Live interim word preview + conditioned 16kHz WAV verified by Gemini SSE Audio (0% auto-correction)"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Gemini Verbatim</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            Accent Profile
          </span>
          <select
            value={recognitionLang}
            onChange={(e) => onSelectAccent(e.target.value)}
            disabled={isListening}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="en-LK">Sri Lankan English (en-LK)</option>
            <option value="en-IN">South Asian English (en-IN)</option>
            <option value="en-GB">British English (en-GB)</option>
            <option value="en-US">American English (en-US)</option>
            <option value="en-AU">Australian English (en-AU)</option>
          </select>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onToggleContinuousMode}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              continuousMode
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}
          >
            <RefreshCw className="w-3 h-3" />
            <span>Hands-Free {continuousMode ? 'On' : 'Off'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenMicDiagnostic}
            className="py-2 px-3 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-200 cursor-pointer"
          >
            Test Mic
          </button>
          <button
            type="button"
            onClick={onOpenApiModal}
            className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              apiKey
                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>{apiKey ? 'Change API Key' : 'Add API Key'}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Gemini 3.8 Flash-Lite TTS Natural AI Voice Picker (Kokoro Disabled) + Speed + Live Tester */}
      <div className="max-w-6xl mx-auto pt-3 border-t border-slate-100 space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-9 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                Gemini Natural AI Voice · <code className="font-mono normal-case">{GEMINI_TTS_PRIMARY_MODEL}</code> (Kokoro Disabled)
              </span>
              <button
                type="button"
                onClick={onOpenApiModal}
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer ${
                  apiKey
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                }`}
                title="Click to add or change your Gemini API key"
              >
                {apiKey ? '✓ Gemini TTS Ready · Change Key' : 'Add API Key Required'}
              </button>
            </div>

            <select
              value={buddyVoiceConfig.geminiVoice || 'Aoede'}
              onChange={(e) =>
                onUpdateBuddyVoiceConfig({
                  provider: 'gemini-tts',
                  geminiVoice: e.target.value as GeminiTtsVoiceName
                })
              }
              aria-label="Gemini Natural AI Voice"
              className="w-full bg-blue-50/70 border border-blue-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              {GEMINI_TTS_VOICES.map(v => (
                <option key={v.id} value={v.id}>
                  {v.label} · {v.gender} · {v.trait}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase">
                <span>Speed</span>
                <span className="font-mono text-blue-700">{buddyVoiceConfig.rate.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.2}
                step={0.05}
                value={buddyVoiceConfig.rate}
                onChange={(e) =>
                  onUpdateBuddyVoiceConfig({
                    provider: 'gemini-tts',
                    rate: parseFloat(e.target.value)
                  })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={onTestSelectedVoice}
              className="py-2 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0"
              title="Test Gemini 3.8 Flash-Lite TTS voice right now"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Test Voice</span>
            </button>
          </div>
        </div>

        {voiceTestFeedback && (
          <div
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-2 ${
              voiceTestFeedback.tone === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : voiceTestFeedback.tone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}
          >
            <span>{voiceTestFeedback.message}</span>
            <button
              type="button"
              onClick={onClearVoiceTestFeedback}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
