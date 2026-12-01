import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Mic, Sparkles } from 'lucide-react';
import type {
  BuddyLearningAnalytics,
  BuddyLifecyclePhase,
  BuddyMemoryState,
  BuddyMessage,
  BuddyMode,
  BuddyOrbState,
  BuddyPersonality,
  BuddySession,
  BuddySpeechEngine,
  BuddyTurnPerfRecord,
  BuddyTurnPerfTimestamps,
  BuddyTurnTrace,
  CorrectionIntensity,
  ExplanationLangMode,
  GrammarCategoryCode,
  PersonalGrammarNote,
  PronunciationSpotlight,
  SavedBuddyVocabItem,
  TryAgainAttemptResult
} from '../../types/speakingBuddy';
import {
  BUDDY_MODES,
  createFreshBuddySession,
  getPersonalityConfig,
  getTargetedPracticePrompt,
  loadBuddySessions,
  processBuddyTranscript,
  saveBuddySessions
} from '../../utils/speakingBuddyEngine';
import {
  analyzeBuddyGrammar,
  validateTranscriptCoherence
} from '../../utils/buddyGrammarEngine';
import {
  buildFinalizedTurnPacket,
  orchestrateBuddyTurn
} from '../../utils/buddyOrchestrator';
import {
  addManualBuddyMemory,
  clearAllBuddyMemories,
  deleteBuddyMemoryItem,
  generateMemoryAwareGreeting,
  loadBuddyAnalytics,
  loadBuddyMemory,
  loadExplanationLangMode,
  loadGrammarLibrary,
  loadSavedVocab,
  recordTryAgainOutcome,
  recordTurnAnalytics,
  removeGrammarLibraryItem,
  removeVocabItemFromCollection,
  resetBuddyAnalytics,
  saveExplanationLangMode,
  saveMistakeToGrammarLibrary,
  saveVocabItemToCollection,
  setMemoryPersonalizationEnabled
} from '../../utils/buddyLearningStore';
import {
  transcribeAudioBlobWithGemini,
  warmUpGeminiVoiceConnection
} from '../../utils/speakingEngine';
import {
  createLive16kPcmCapture,
  getMicrophoneUnavailableReason,
  requestMicrophoneStream,
  type Live16kPcmCaptureHandle
} from '../../utils/audioConditioner';
import {
  createRealtimeTtsQueue,
  GEMINI_TTS_PRIMARY_MODEL,
  GEMINI_TTS_VOICES,
  getActiveGeminiTtsModel,
  getEnglishVoices,
  getKokoroStatus,
  isMobileBrowser,
  loadBuddyVoiceConfig,
  playGeminiTtsSpeech,
  saveBuddyVoiceConfig,
  stopSpeech,
  unlockAudioOutput,
  type AppVoiceOption,
  type BuddyVoiceConfig,
  type KokoroEngineStatus,
  type RealtimeTtsQueue
} from '../../utils/speech';
import { loadApiKey, loadModel } from '../../utils/tutorEngine';
import { BuddyTopHeader } from './BuddyTopHeader';
import { BuddyAudioSettingsDrawer } from './BuddyAudioSettingsDrawer';
import { BuddyOrbSanctuaryColumn } from './BuddyOrbSanctuaryColumn';
import { BuddyChatStreamColumn } from './BuddyChatStreamColumn';
import { BuddyCoachingRailColumn } from './BuddyCoachingRailColumn';
import { BuddyHistoryDrawer } from './BuddyHistoryDrawer';
import { BuddySystemModal } from './BuddySystemModal';
import { getOrbStateDescriptor } from '../../utils/buddyQaSuite';
import { MicDiagnosticModal } from '../tutor/MicDiagnosticModal';
import { ApiSettingsModal } from '../tutor/ApiSettingsModal';

/**
 * Merges two speech-recognition segments while removing duplicated words.
 * Android Chrome (continuous mode) emits CUMULATIVE final results ("hello" → "hello how are you"),
 * and recognition restarts can re-emit the tail of the previous burst — naive concatenation
 * produced "hello hello how are you". Desktop finals are disjoint, so they pass through unchanged.
 */
function mergeTranscriptSegments(prev: string, next: string, minOverlapWords: number = 3): string {
  const a = prev.replace(/\s+/g, ' ').trim();
  const b = next.replace(/\s+/g, ' ').trim();
  if (!a) return b;
  if (!b) return a;
  const norm = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9'\s]/g, '').replace(/\s+/g, ' ').trim();
  const na = norm(a);
  const nb = norm(b);
  if (!nb) return a;
  if (nb === na || nb.startsWith(`${na} `)) return b;
  const aw = na.split(' ');
  const bw = nb.split(' ');
  if (bw.length >= minOverlapWords && na.endsWith(` ${nb}`)) return a;
  const bOrig = b.split(' ');
  const maxK = Math.min(aw.length, bw.length);
  if (bOrig.length === bw.length) {
    for (let k = maxK; k >= minOverlapWords; k--) {
      if (aw.slice(-k).join(' ') === bw.slice(0, k).join(' ')) {
        return `${a} ${bOrig.slice(k).join(' ')}`.trim();
      }
    }
  }
  return `${a} ${b}`;
}

export interface SpeakingBuddyViewProps {
  showSinhala: boolean;
  onBack?: () => void;
}

export const SpeakingBuddyView: React.FC<SpeakingBuddyViewProps> = ({ showSinhala, onBack }) => {
  // Sessions & History
  const [sessions, setSessions] = useState<BuddySession[]>(() => {
    const stored = loadBuddySessions();
    if (stored.length > 0) return stored;
    const initial = createFreshBuddySession('friendly', 'friendly');
    saveBuddySessions([initial]);
    return [initial];
  });
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const stored = loadBuddySessions();
    return stored[0]?.id || '';
  });

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];

  useEffect(() => {
    if (activeSession && activeSession.id !== activeSessionId) {
      setActiveSessionId(activeSession.id);
    }
  }, [activeSession, activeSessionId]);

  useEffect(() => {
    saveBuddySessions(sessions);
  }, [sessions]);

  // Companion preferences
  const [personality, setPersonality] = useState<BuddyPersonality>(
    activeSession?.personality || 'friendly'
  );
  const [mode, setMode] = useState<BuddyMode>(activeSession?.mode || 'friendly');
  const [intensity, setIntensity] = useState<CorrectionIntensity>(
    activeSession?.intensity || 'gentle'
  );
  const [rightTab, setRightTab] = useState<'feedback' | 'hub'>('feedback');
  const [mobileTab, setMobileTab] = useState<'speak' | 'chat' | 'feedback'>('speak');
  const [selectedFeedbackMsgId, setSelectedFeedbackMsgId] = useState<string | null>(null);
  const [continuousMode, setContinuousMode] = useState<boolean>(true);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState<boolean>(true);
  const [buddyVoiceConfig, setBuddyVoiceConfig] = useState<BuddyVoiceConfig>(() =>
    loadBuddyVoiceConfig()
  );
  const [kokoroStatus] = useState<KokoroEngineStatus>(() => getKokoroStatus());
  const [osVoiceOptions, setOsVoiceOptions] = useState<AppVoiceOption[]>(() =>
    getEnglishVoices().filter(v => !v.isCloud)
  );
  const [voiceTestFeedback, setVoiceTestFeedback] = useState<{
    tone: 'loading' | 'ok' | 'error';
    message: string;
  } | null>(null);
  const buddyVoiceConfigRef = useRef<BuddyVoiceConfig>(buddyVoiceConfig);
  const updateBuddyVoiceConfig = (patch: Partial<BuddyVoiceConfig>) => {
    setVoiceTestFeedback(null);
    setBuddyVoiceConfig(prev => {
      const next: BuddyVoiceConfig = { ...prev, ...patch, provider: 'gemini-tts' };
      buddyVoiceConfigRef.current = next;
      saveBuddyVoiceConfig(next);
      return next;
    });
  };
  const intensityRef = useRef<CorrectionIntensity>(intensity);
  useEffect(() => { intensityRef.current = intensity; }, [intensity]);

  // Phase 3 — Decoupled Learning Intelligence States (Analytics, Memory, Saved Vocab, Knowledge Base)
  const [learningAnalytics, setLearningAnalytics] = useState<BuddyLearningAnalytics>(() =>
    loadBuddyAnalytics()
  );
  const [buddyMemory, setBuddyMemory] = useState<BuddyMemoryState>(() => loadBuddyMemory());
  const [savedVocab, setSavedVocab] = useState<SavedBuddyVocabItem[]>(() => loadSavedVocab());
  const [grammarLibrary, setGrammarLibrary] = useState<PersonalGrammarNote[]>(() =>
    loadGrammarLibrary()
  );
  // Audit Architecture — Live Per-Turn Execution Traces & 12-Point Performance Telemetry
  const [turnTraces, setTurnTraces] = useState<BuddyTurnTrace[]>([]);
  const [perfRecords, setPerfRecords] = useState<BuddyTurnPerfRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem('lingo_buddy_perf_records_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 30) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem('lingo_buddy_perf_records_v1', JSON.stringify(perfRecords.slice(0, 30)));
    } catch {}
  }, [perfRecords]);
  const [systemModalInitialTab, setSystemModalInitialTab] = useState<'orb' | 'qa' | 'perf' | 'traces' | 'architecture'>('orb');
  // Phase 4 P2.3 — 4 Explanation Language Modes (English / Simple English / English+Sinhala / Sinhala Focused)
  const [explanationLangMode, setExplanationLangMode] = useState<ExplanationLangMode>(() =>
    loadExplanationLangMode(showSinhala)
  );
  const explanationLangModeRef = useRef<ExplanationLangMode>(explanationLangMode);
  useEffect(() => {
    explanationLangModeRef.current = explanationLangMode;
  }, [explanationLangMode]);
  const handleChangeExplanationLangMode = (nextMode: ExplanationLangMode) => {
    explanationLangModeRef.current = nextMode;
    setExplanationLangMode(nextMode);
    saveExplanationLangMode(nextMode);
  };
  const buddyMemoryRef = useRef<BuddyMemoryState>(buddyMemory);
  const learningAnalyticsRef = useRef<BuddyLearningAnalytics>(learningAnalytics);
  useEffect(() => { buddyMemoryRef.current = buddyMemory; }, [buddyMemory]);
  useEffect(() => { learningAnalyticsRef.current = learningAnalytics; }, [learningAnalytics]);

  // Verbatim Speech-to-Text Engine (v5 matches SpeakingTutorView: defaults to 'gemini-cloud'
  // 16kHz raw acoustic verbatim transcription with 0% autocorrect whenever a Gemini API key is connected,
  // avoiding Chrome/Android Web Speech API's predictive autocorrect that alters learner words!)
  const [speechEngine, setSpeechEngine] = useState<BuddySpeechEngine>(() => {
    try {
      const hasKey = Boolean(loadApiKey());
      const v5Choice = localStorage.getItem('lingo_buddy_stt_engine_v5') as string | null;
      if (v5Choice === 'gemini-cloud' || v5Choice === 'live-solo') {
        if (v5Choice === 'gemini-cloud' && !hasKey) return 'live-solo';
        return v5Choice;
      }
      const preferred: BuddySpeechEngine = hasKey ? 'gemini-cloud' : 'live-solo';
      localStorage.setItem('lingo_buddy_stt_engine_v5', preferred);
      return preferred;
    } catch {
      return loadApiKey() ? 'gemini-cloud' : 'live-solo';
    }
  });
  const [recognitionLang, setRecognitionLang] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('ielts_speaking_accent');
      // Avoid Chrome's en-IN Hindi-word bleed default unless explicitly chosen under v2
      const v2Accent = localStorage.getItem('lingo_buddy_accent_v2');
      if (v2Accent) return v2Accent;
      if (saved && saved !== 'en-IN') return saved;
      return 'en-GB';
    } catch {
      return 'en-GB';
    }
  });
  const [selectedMicDeviceId, setSelectedMicDeviceId] = useState<string>(() => {
    try {
      return localStorage.getItem('ielts_speaking_mic_device_id') || '';
    } catch {
      return '';
    }
  });

  // Clean Progressive-Disclosure UI Overlays
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);
  const [isAudioSettingsOpen, setIsAudioSettingsOpen] = useState<boolean>(false);
  const [isMicDiagnosticOpen, setIsMicDiagnosticOpen] = useState<boolean>(false);
  const [isApiModalOpen, setIsApiModalOpen] = useState<boolean>(false);
  const [isSystemModalOpen, setIsSystemModalOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        const el = pageContainerRef.current || document.documentElement;
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn('Fullscreen toggle unavailable:', err);
    }
  };

  const handleBackToApp = async () => {
    stopAllAudioAndCapture(true);
    if (document.fullscreenElement && document.exitFullscreen) {
      try {
        await document.exitFullscreen();
      } catch { }
    }
    if (onBack) onBack();
  };

  // Live Lifecycle & Orb State
  const [orbState, setOrbState] = useState<BuddyOrbState>('idle');
  const [_lifecyclePhase, setLifecyclePhase] = useState<BuddyLifecyclePhase>('PHASE_01_IDLE');
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isBuddySpeaking, setIsBuddySpeaking] = useState<boolean>(false);
  // Ref mirror: async grammar/orb callbacks must read the LIVE speaking state, not a stale render closure
  const isBuddySpeakingRef = useRef<boolean>(false);
  useEffect(() => { isBuddySpeakingRef.current = isBuddySpeaking; }, [isBuddySpeaking]);
  const [liveFinalText, setLiveFinalText] = useState<string>('');
  const [liveInterimText, setLiveInterimText] = useState<string>('');
  const [streamingBuddyMsgId, setStreamingBuddyMsgId] = useState<string | null>(null);
  const [typedInput, setTypedInput] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Inline Transcript Editing (Phase 1 P0.2)
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<string>('');
  const [showRawForMsgId, setShowRawForMsgId] = useState<string | null>(null);

  // API Key State
  const [apiKey, setApiKey] = useState<string>(() => loadApiKey());
  const [selectedModel, setSelectedModel] = useState<string>(() => loadModel());

  // Mutable Refs for 60 FPS Orb, Warm Mic Pool & 12-Point Performance Telemetry
  const audioLevelRef = useRef<number>(0);
  const recognitionRef = useRef<any>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const warmMicDeviceRef = useRef<string>('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const livePcmCaptureRef = useRef<Live16kPcmCaptureHandle | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const vadPauseTimerRef = useRef<any>(null);
  const sttRestartTimerRef = useRef<any>(null);
  const orbPulseDecayTimerRef = useRef<any>(null);
  const lockedTurnPrefixRef = useRef<string>('');
  const finalBufferRef = useRef<string>('');
  const interimBufferRef = useRef<string>('');
  const lastSttActivityMsRef = useRef<number>(0);
  const uncertainWordsRef = useRef<Set<string>>(new Set());
  const confidenceSumRef = useRef<{ total: number; count: number }>({ total: 0, count: 0 });
  const listenStartedAtRef = useRef<number>(0);
  const activeSpeechPerfRef = useRef<{
    speechStart: number | null;
    firstPartialSTT: number | null;
    lastPartialSTT: number | null;
    speechEnd: number | null;
  }>({ speechStart: null, firstPartialSTT: null, lastPartialSTT: null, speechEnd: null });
  const speculativeSttAbortRef = useRef<AbortController | null>(null);
  const speculativeSttPromiseRef = useRef<{ promise: Promise<string>; wavBytes: number } | null>(null);
  const rollingChunkTimerRef = useRef<any>(null);
  const inFlightTurnSigRef = useRef<string>('');
  const activeTtsQueueRef = useRef<RealtimeTtsQueue | null>(null);
  const isListeningRef = useRef<boolean>(false);
  const continuousModeRef = useRef<boolean>(continuousMode);
  const voiceOutputEnabledRef = useRef<boolean>(voiceOutputEnabled);
  const speechEngineRef = useRef<BuddySpeechEngine>(speechEngine);
  const recognitionLangRef = useRef<string>(recognitionLang);
  const selectedMicDeviceIdRef = useRef<string>(selectedMicDeviceId);
  const personalityRef = useRef<BuddyPersonality>(personality);
  const modeRef = useRef<BuddyMode>(mode);
  const activeSessionRef = useRef<BuddySession>(activeSession);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const typedInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => { continuousModeRef.current = continuousMode; }, [continuousMode]);
  useEffect(() => { voiceOutputEnabledRef.current = voiceOutputEnabled; }, [voiceOutputEnabled]);
  useEffect(() => { speechEngineRef.current = speechEngine; }, [speechEngine]);
  useEffect(() => { recognitionLangRef.current = recognitionLang; }, [recognitionLang]);
  useEffect(() => { selectedMicDeviceIdRef.current = selectedMicDeviceId; }, [selectedMicDeviceId]);
  useEffect(() => { personalityRef.current = personality; }, [personality]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { activeSessionRef.current = activeSession; }, [activeSession]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [activeSession?.messages.length, liveInterimText, streamingBuddyMsgId]);

  useEffect(() => {
    const refreshOsVoices = () => {
      const list = getEnglishVoices().filter(v => !v.isCloud);
      if (list.length > 0) setOsVoiceOptions(list);
    };
    refreshOsVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshOsVoices);
    }

    // Warm Gemini HTTP/2 fast Flash connection on mount (Kokoro disabled)
    const existingKey = apiKey || loadApiKey();
    if (existingKey) {
      warmUpGeminiVoiceConnection(existingKey);
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', refreshOsVoices);
      }
      stopAllAudioAndCapture(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateActiveSession = (updater: (sess: BuddySession) => BuddySession) => {
    const targetId = activeSessionRef.current?.id;
    if (!targetId) return;
    setSessions(prev => prev.map(s => (s.id === targetId ? updater(s) : s)));
  };

  const cleanupMediaCapture = (releaseWarmMic: boolean = false) => {
    if (vadPauseTimerRef.current) {
      clearTimeout(vadPauseTimerRef.current);
      vadPauseTimerRef.current = null;
    }
    if (sttRestartTimerRef.current) {
      clearTimeout(sttRestartTimerRef.current);
      sttRestartTimerRef.current = null;
    }
    if (orbPulseDecayTimerRef.current) {
      clearTimeout(orbPulseDecayTimerRef.current);
      orbPulseDecayTimerRef.current = null;
    }
    if (rollingChunkTimerRef.current) {
      clearInterval(rollingChunkTimerRef.current);
      rollingChunkTimerRef.current = null;
    }
    if (speculativeSttAbortRef.current) {
      try { speculativeSttAbortRef.current.abort(); } catch {}
      speculativeSttAbortRef.current = null;
    }
    speculativeSttPromiseRef.current = null;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (livePcmCaptureRef.current) {
      try { livePcmCaptureRef.current.stop(); } catch {}
      livePcmCaptureRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch { }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch { }
      mediaRecorderRef.current = null;
    }
    if (releaseWarmMic && mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
      } catch { }
      mediaStreamRef.current = null;
      warmMicDeviceRef.current = '';
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      try {
        audioCtxRef.current.close();
      } catch { }
      audioCtxRef.current = null;
    }
    audioLevelRef.current = 0;
  };

  const stopAllAudioAndCapture = (releaseWarmMic: boolean = isMobileBrowser()) => {
    if (activeTtsQueueRef.current) {
      try { activeTtsQueueRef.current.cancel(); } catch {}
      activeTtsQueueRef.current = null;
    }
    stopSpeech();
    setIsBuddySpeaking(false);
    isListeningRef.current = false;
    setIsListening(false);
    setLiveFinalText('');
    setLiveInterimText('');
    cleanupMediaCapture(releaseWarmMic);
  };

  const speakBuddyMessage = (text: string, autoResumeAfter: boolean) => {
    if (isMobileBrowser()) {
      // Ensure Android/iOS releases voice-call mic focus so playback uses full Media Loudspeaker!
      cleanupMediaCapture(true);
    }
    if (!voiceOutputEnabledRef.current) {
      setOrbState('idle');
      setLifecyclePhase('PHASE_07_SAVED');
      if (autoResumeAfter && continuousModeRef.current && speechEngineRef.current === 'live-solo') {
        setTimeout(() => {
          if (!isListeningRef.current) startListeningTurn();
        }, 400);
      }
      return;
    }

    stopSpeech();
    if (activeTtsQueueRef.current) {
      try { activeTtsQueueRef.current.cancel(); } catch {}
      activeTtsQueueRef.current = null;
    }
    const pCfg = getPersonalityConfig(personalityRef.current);
    const vCfg = buddyVoiceConfigRef.current;
    setIsBuddySpeaking(true);
    setOrbState('speaking');
    setLifecyclePhase('PHASE_06_SPEAKING');

    const q = createRealtimeTtsQueue({
      voiceConfig: {
        ...vCfg,
        provider: 'gemini-tts',
        rate: vCfg.rate || pCfg.speechRate
      },
      apiKey: apiKey || loadApiKey(),
      onAudioLevel: (lvl) => {
        audioLevelRef.current = lvl;
      },
      onError: (err) => {
        setStatusNotice(err.message);
      },
      onFirstStart: () => {
        setIsBuddySpeaking(true);
        setOrbState('speaking');
      },
      onAllEnd: () => {
        activeTtsQueueRef.current = null;
        audioLevelRef.current = 0;
        setIsBuddySpeaking(false);
        setLifecyclePhase('PHASE_07_SAVED');
        if (autoResumeAfter && continuousModeRef.current) {
          setTimeout(() => {
            if (!isListeningRef.current) {
              void startListeningTurn();
            }
          }, 420);
        } else {
          setOrbState('idle');
        }
      }
    });
    activeTtsQueueRef.current = q;

    const sentences = (text.match(/[^.!?]+[.!?]?/g) || [text])
      .map(s => s.trim())
      .filter(Boolean);
    for (const s of sentences) {
      q.enqueue(s);
    }
    q.markStreamDone();
  };

  /** Strict Gemini 3.8 Flash-Lite TTS voice preview in Settings (Kokoro disabled) */
  const handleTestSelectedVoice = () => {
    unlockAudioOutput();
    stopSpeech();
    const vCfg = buddyVoiceConfigRef.current;
    const sample = "Hi there! I'm Lingo Buddy. How has your day been going so far?";
    const voiceId = vCfg.geminiVoice || 'Aoede';
    const vMeta = GEMINI_TTS_VOICES.find(v => v.id === voiceId);
    const label = vMeta?.label || voiceId;
    const activeKey = apiKey || loadApiKey();

    if (!activeKey) {
      setVoiceTestFeedback({
        tone: 'error',
        message: 'Connect your Gemini API key first (click API Key above) to play Gemini 3.8 Flash-Lite TTS.'
      });
      setIsApiModalOpen(true);
      return;
    }

    setVoiceTestFeedback({
      tone: 'loading',
      message: `Synthesizing ${GEMINI_TTS_PRIMARY_MODEL} · ${label}...`
    });
    void playGeminiTtsSpeech(sample, {
      voice: voiceId,
      apiKey: activeKey,
      rate: vCfg.rate,
      onAudioLevel: (lvl) => {
        audioLevelRef.current = lvl;
      },
      onStart: () => {
        setIsBuddySpeaking(true);
        setOrbState('speaking');
        setVoiceTestFeedback({
          tone: 'ok',
          message: `✓ Playing ${getActiveGeminiTtsModel()} · ${label}`
        });
      },
      onEnd: () => {
        audioLevelRef.current = 0;
        setIsBuddySpeaking(false);
        setOrbState('idle');
      },
      onError: (err) => {
        audioLevelRef.current = 0;
        setIsBuddySpeaking(false);
        setOrbState('idle');
        setVoiceTestFeedback({
          tone: 'error',
          message: `Gemini TTS error: ${err?.message || 'failed to synthesize audio.'}`
        });
      }
    });
  };

  // Phase 05B — Decoupled Asynchronous English Grammar, Vocab & Fluency Analyzer
  const runGrammarAnalysisForMessage = async (params: {
    sessionId: string;
    messageId: string;
    transcript: string;
    contextSnippet: string;
    uncertainWords?: string[];
    sttConfidence?: number;
    durationSec?: number;
  }) => {
    try {
      const coherence = validateTranscriptCoherence(
        params.transcript,
        params.uncertainWords,
        params.sttConfidence
      );
      const analysis = await analyzeBuddyGrammar({
        originalTranscript: params.transcript,
        conversationContext: params.contextSnippet,
        intensity: intensityRef.current,
        mode: modeRef.current,
        uncertainWords: params.uncertainWords,
        sttConfidence: params.sttConfidence,
        durationSec: params.durationSec,
        coherence,
        apiKey: apiKey || loadApiKey(),
        model: selectedModel || loadModel()
      });

      // Phase 3 P1.4, 5.4 & Phase 4 P2.2 — Record normalized error rate, 7-day daily bucket & knowledge base
      const updatedAnalytics = recordTurnAnalytics(analysis, params.durationSec);
      setLearningAnalytics(updatedAnalytics);
      if (analysis.transcriptQuality !== 'unclear' && analysis.mistakes.length > 0) {
        let nextLib = loadGrammarLibrary();
        for (const mk of analysis.mistakes) {
          if (mk.severity === 'GRAMMAR_ERROR' || mk.severity === 'UNNATURAL') {
            nextLib = saveMistakeToGrammarLibrary(mk, false);
          }
        }
        setGrammarLibrary(nextLib);
      }

      setSessions(prev =>
        prev.map(s =>
          s.id === params.sessionId
            ? {
                ...s,
                messages: s.messages.map(m =>
                  m.id === params.messageId
                    ? {
                        ...m,
                        analysis,
                        correctedSentence: analysis.corrected_sentence,
                        grammarMistakes: analysis.mistakes,
                        isAnalyzing: false
                      }
                    : m
                )
              }
            : s
        )
      );

      // Phase 5 — Expressive 14-State Living Orb feedback pulse when resting
      if (!isListeningRef.current) {
        if (analysis.utteranceCategory === 'incomplete_speech') {
          setOrbState(curr => (curr === 'idle' || curr === 'analyzing' ? 'encouraging' : curr));
          setTimeout(() => setOrbState(curr => (curr === 'encouraging' ? 'idle' : curr)), 1800);
        } else if (analysis.transcriptQuality === 'unclear') {
          setOrbState(curr => (curr === 'idle' ? 'confused' : curr));
          setTimeout(() => setOrbState(curr => (curr === 'confused' ? 'idle' : curr)), 1800);
        } else if (analysis.mistakes.length > 0) {
          setOrbState(curr => (curr === 'idle' || curr === 'analyzing' ? 'correcting' : curr));
          setTimeout(() => setOrbState(curr => (curr === 'correcting' ? 'idle' : curr)), 1900);
        } else {
          // Clean, natural English -> warm purple "happy" celebratory lift!
          setOrbState(curr => (curr === 'idle' || curr === 'analyzing' ? 'happy' : curr));
          setTimeout(() => setOrbState(curr => (curr === 'happy' ? 'idle' : curr)), 1800);
        }
      }
    } catch {
      // Never leave the orb frozen in "analyzing" when the grammar request fails or times out
      setOrbState(curr => (curr === 'analyzing' ? 'idle' : curr));
      setSessions(prev =>
        prev.map(s =>
          s.id === params.sessionId
            ? {
                ...s,
                messages: s.messages.map(m =>
                  m.id === params.messageId ? { ...m, isAnalyzing: false } : m
                )
              }
            : s
        )
      );
    }
  };

  const handleToggleMistakeLearned = (msgId: string, mistakeId: string) => {
    let toggledMistake: { mistake: any; nextLearned: boolean } | null = null;
    updateActiveSession(sess => ({
      ...sess,
      messages: sess.messages.map(m => {
        if (m.id !== msgId || !m.analysis) return m;
        return {
          ...m,
          analysis: {
            ...m.analysis,
            mistakes: m.analysis.mistakes.map(mk => {
              if (mk.id === mistakeId) {
                const nextLearned = !mk.learned;
                toggledMistake = { mistake: mk, nextLearned };
                return { ...mk, learned: nextLearned };
              }
              return mk;
            })
          }
        };
      })
    }));
    if (toggledMistake) {
      const tm = toggledMistake as { mistake: any; nextLearned: boolean };
      setGrammarLibrary(saveMistakeToGrammarLibrary(tm.mistake, tm.nextLearned));
    }
  };

  // Phase 3 Section 5.1 — Active Spoken "Try Again" Result Persistence
  const handleTryAgainComplete = (msgId: string, result: TryAgainAttemptResult) => {
    const targetMsg = activeSessionRef.current?.messages.find(m => m.id === msgId);
    const cats = (targetMsg?.analysis?.mistakes || [])
      .filter(m => m.severity === 'GRAMMAR_ERROR' || m.severity === 'UNNATURAL')
      .map(m => m.category);

    const updatedAnalytics = recordTryAgainOutcome(result.matched, cats);
    setLearningAnalytics(updatedAnalytics);

    updateActiveSession(sess => ({
      ...sess,
      messages: sess.messages.map(m => {
        if (m.id !== msgId || !m.analysis) return m;
        return {
          ...m,
          analysis: {
            ...m.analysis,
            tryAgainResult: result,
            mistakes: result.matched
              ? m.analysis.mistakes.map(mk => ({ ...mk, learned: true }))
              : m.analysis.mistakes
          }
        };
      })
    }));

    if (result.matched) {
      // Phase 5 — Trigger "encouraging" golden sparkle aura on "Try Again" mastery win!
      if (!isListeningRef.current && !isBuddySpeakingRef.current) {
        setOrbState('encouraging');
        setTimeout(() => {
          setOrbState(curr => (curr === 'encouraging' ? 'idle' : curr));
        }, 2600);
      }
      if (targetMsg?.analysis?.mistakes) {
        let nextLib = loadGrammarLibrary();
        for (const mk of targetMsg.analysis.mistakes) {
          if (mk.severity === 'GRAMMAR_ERROR' || mk.severity === 'UNNATURAL') {
            nextLib = saveMistakeToGrammarLibrary(mk, true);
          }
        }
        setGrammarLibrary(nextLib);
      }
    }
  };

  const handleTriggerDeepThinkingOrb = () => {
    if (!isListeningRef.current && !isBuddySpeakingRef.current) {
      setOrbState('deep_thinking');
      setTimeout(() => {
        setOrbState(curr => (curr === 'deep_thinking' ? 'idle' : curr));
      }, 2200);
    }
  };

  const handleSaveVocabItem = (item: Omit<SavedBuddyVocabItem, 'id' | 'savedAt'>) => {
    setSavedVocab(saveVocabItemToCollection(item));
  };

  const handlePracticeRecurringCategory = (category: GrammarCategoryCode) => {
    const prompt = getTargetedPracticePrompt(category);
    setRightTab('feedback');
    handleNewChat(prompt);
  };

  const processFinalizedUserTurn = async (params: {
    rawTranscript: string;
    engine: BuddySpeechEngine | 'typed';
    sttEngineDetail?: string;
    recordedAudioUrl?: string;
    uncertainWords?: string[];
    sttConfidence?: number;
    durationSec?: number;
    autoResumeAfter?: boolean;
    speechPerf?: {
      speechStart: number | null;
      firstPartialSTT: number | null;
      lastPartialSTT: number | null;
      speechEnd: number | null;
      finalTranscript: number | null;
    };
  }) => {
    const cleanRaw = params.rawTranscript.trim();
    if (!cleanRaw) {
      setOrbState('idle');
      setLifecyclePhase('PHASE_01_IDLE');
      return;
    }

    const nowPerf = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const targetSessionId = activeSessionRef.current.id;

    // Section 7 — Turn Idempotency Guard: never generate duplicate responses for the same finalized user turn!
    const dedupSig = `${targetSessionId}|${cleanRaw.toLowerCase()}|${Math.floor(Date.now() / 1800)}`;
    if (inFlightTurnSigRef.current === dedupSig) {
      return;
    }
    inFlightTurnSigRef.current = dedupSig;

    const speechEndAnchor = params.speechPerf?.speechEnd ?? nowPerf();
    const pMarks: BuddyTurnPerfTimestamps = {
      speechStart: params.speechPerf?.speechStart ?? speechEndAnchor,
      firstPartialSTT: params.speechPerf?.firstPartialSTT ?? null,
      lastPartialSTT: params.speechPerf?.lastPartialSTT ?? null,
      finalTranscript: params.speechPerf?.finalTranscript ?? nowPerf(),
      aiRequestStart: null,
      aiFirstToken: null,
      grammarStart: null,
      grammarComplete: null,
      ttsRequestStart: null,
      ttsFirstByte: null,
      playbackStart: null,
      turnComplete: null
    };
    let ttsDeliveryUsed: 'neural-stream' | 'neural-cache' | 'browser-speech' | 'muted' =
      voiceOutputEnabledRef.current ? 'neural-stream' : 'muted';
    let aiProviderUsed: 'gemini' | 'local' = apiKey || loadApiKey() ? 'gemini' : 'local';
    let perfFinalized = false;
    let latestPerfRecord: BuddyTurnPerfRecord | null = null;

    setOrbState('understanding');
    setLifecyclePhase('PHASE_04_UNDERSTANDING');

    const priorMessages = activeSessionRef.current?.messages || [];

    // Audit Section 3 — Single Immutable Turn Packet consumed identically by Friend Engine & Grammar Coach
    const packet = buildFinalizedTurnPacket({
      sessionId: targetSessionId,
      rawTranscript: cleanRaw,
      engine: params.engine,
      recordedAudioUrl: params.recordedAudioUrl,
      uncertainWords: params.uncertainWords,
      sttConfidence: params.sttConfidence,
      durationSec: params.durationSec,
      priorHistory: priorMessages
    });

    const syncPerfSnapshot = (opts?: { finalize?: boolean; bargeInInterrupted?: boolean }) => {
      if (opts?.finalize && !perfFinalized) {
        perfFinalized = true;
        if (pMarks.turnComplete === null) {
          pMarks.turnComplete = nowPerf();
        }
      }
      const diff = (b: number | null, a: number | null) =>
        b !== null && a !== null ? Math.max(0, Math.round(b - a)) : null;

      const record: BuddyTurnPerfRecord = {
        turnId: packet.turnId,
        sessionId: packet.sessionId,
        recordedAt: latestPerfRecord?.recordedAt ?? Date.now(),
        sttEngineUsed: params.sttEngineDetail || params.engine,
        aiProviderUsed,
        ttsProviderUsed: ttsDeliveryUsed,
        wordCount: packet.analysisTranscript.split(/\s+/).filter(Boolean).length,
        bargeInInterrupted:
          opts?.bargeInInterrupted !== undefined
            ? opts.bargeInInterrupted
            : latestPerfRecord?.bargeInInterrupted,
        timestamps: { ...pMarks },
        durations: {
          timeToFirstTranscriptMs: diff(pMarks.firstPartialSTT, pMarks.speechStart),
          partialWindowSpanMs: diff(pMarks.lastPartialSTT, pMarks.firstPartialSTT),
          finalTranscriptionLatencyMs: diff(pMarks.finalTranscript, speechEndAnchor),
          aiTimeToFirstTokenMs: diff(pMarks.aiFirstToken, pMarks.aiRequestStart),
          grammarAnalysisLatencyMs: diff(pMarks.grammarComplete, pMarks.grammarStart),
          ttsTimeToFirstAudioMs: diff(pMarks.ttsFirstByte, pMarks.ttsRequestStart),
          userEndToFirstAudioMs: diff(pMarks.playbackStart, speechEndAnchor),
          totalResponseCompletionMs: diff(pMarks.turnComplete, speechEndAnchor)
        }
      };

      latestPerfRecord = record;
      setPerfRecords(prev => {
        const idx = prev.findIndex(r => r.turnId === packet.turnId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = record;
          return next;
        }
        return [record, ...prev].slice(0, 30);
      });
      setTurnTraces(prev =>
        prev.map(t => (t.turnId === packet.turnId ? { ...t, perf: record } : t))
      );
    };

    // Record turn start immediately so telemetry is live even while AI/TTS is still in flight
    syncPerfSnapshot();

    const userMsg: BuddyMessage = {
      id: packet.messageId,
      role: 'user',
      timestamp: packet.timestamp,
      text: packet.analysisTranscript,
      originalRawTranscript: packet.rawTranscript,
      finalizedVerbatimTranscript: packet.finalizedVerbatimTranscript,
      punctuationNormalizedTranscript: packet.punctuationNormalizedTranscript,
      recordedAudioUrl: packet.recordedAudioUrl,
      isEdited: false,
      uncertainWords: packet.uncertainWords,
      sttConfidence: packet.sttConfidence,
      sttEngine: packet.sttEngine,
      audioDurationSec: packet.audioDurationSec,
      isAnalyzing: true
    };

    const isFirstUserMsg = !priorMessages.some(m => m.role === 'user');
    const derivedTitle = isFirstUserMsg
      ? packet.analysisTranscript.slice(0, 36) + (packet.analysisTranscript.length > 36 ? '...' : '')
      : activeSessionRef.current.title;

    const buddyPlaceholderId = `msg-buddy-${packet.timestamp + 1}`;
    const buddyPlaceholderMsg: BuddyMessage = {
      id: buddyPlaceholderId,
      role: 'buddy',
      timestamp: packet.timestamp + 1,
      text: '',
      responseSource: apiKey || loadApiKey() ? 'gemini' : 'local'
    };

    // Session-locked state mutation — show User message + instant Buddy streaming bubble in 0ms!
    setSessions(prev =>
      prev.map(s =>
        s.id === packet.sessionId
          ? {
              ...s,
              title: derivedTitle,
              updatedAt: packet.timestamp,
              messages: [...s.messages, userMsg, buddyPlaceholderMsg]
            }
          : s
      )
    );
    setStreamingBuddyMsgId(buddyPlaceholderId);

    setOrbState(packet.coherence.quality === 'unclear' ? 'confused' : 'thinking');
    setLifecyclePhase('PHASE_05_RESPONDING');

    // Create a progressive streaming TTS queue so Segment 0 plays while Segment 1+ streams & prefetches!
    let ttsQueue: RealtimeTtsQueue | null = null;
    let enqueuedSentenceCount = 0;

    if (voiceOutputEnabledRef.current && activeSessionRef.current?.id === packet.sessionId) {
      ttsQueue = createRealtimeTtsQueue({
        voiceConfig: {
          ...buddyVoiceConfigRef.current,
          provider: 'gemini-tts'
        },
        apiKey: apiKey || loadApiKey(),
        onError: (err) => {
          setStatusNotice(err.message);
        },
        onAudioLevel: (lvl) => {
          audioLevelRef.current = lvl;
        },
        onTtsRequestStart: () => {
          if (pMarks.ttsRequestStart === null) {
            pMarks.ttsRequestStart = nowPerf();
            syncPerfSnapshot();
          }
        },
        onTtsFirstAudio: (delivery) => {
          ttsDeliveryUsed = delivery;
          if (pMarks.ttsFirstByte === null) {
            pMarks.ttsFirstByte = nowPerf();
            syncPerfSnapshot();
          }
        },
        onFirstStart: () => {
          if (pMarks.playbackStart === null) {
            pMarks.playbackStart = nowPerf();
            syncPerfSnapshot();
          }
          setIsBuddySpeaking(true);
          setOrbState('speaking');
          setLifecyclePhase('PHASE_06_SPEAKING');
        },
        onCancel: () => {
          syncPerfSnapshot({ finalize: true, bargeInInterrupted: true });
        },
        onAllEnd: () => {
          activeTtsQueueRef.current = null;
          pMarks.turnComplete = nowPerf();
          syncPerfSnapshot({ finalize: true, bargeInInterrupted: false });
          audioLevelRef.current = 0;
          setIsBuddySpeaking(false);
          setLifecyclePhase('PHASE_07_SAVED');
          if (
            params.autoResumeAfter &&
            continuousModeRef.current &&
            activeSessionRef.current?.id === packet.sessionId
          ) {
            // Wait slightly longer on mobile so loudspeaker room echo dissipates before mic re-opens!
            const resumeDelayMs = isMobileBrowser() ? 580 : 320;
            setTimeout(() => {
              if (!isListeningRef.current && !isBuddySpeakingRef.current) {
                void startListeningTurn();
              }
            }, resumeDelayMs);
          } else {
            setOrbState('idle');
          }
        }
      });
      activeTtsQueueRef.current = ttsQueue;
    }

    try {
      await orchestrateBuddyTurn({
        packet,
        personality: personalityRef.current,
        mode: modeRef.current,
        intensity: intensityRef.current,
        explanationLangMode: explanationLangModeRef.current,
        memory: buddyMemoryRef.current,
        analytics: learningAnalyticsRef.current,
        apiKey: apiKey || loadApiKey(),
        model: selectedModel || loadModel(),
        callbacks: {
          onAiRequestStart: () => {
            pMarks.aiRequestStart = nowPerf();
            syncPerfSnapshot();
          },
          onAiFirstToken: () => {
            if (pMarks.aiFirstToken === null) {
              pMarks.aiFirstToken = nowPerf();
              syncPerfSnapshot();
            }
          },
          onGrammarStart: () => {
            pMarks.grammarStart = nowPerf();
          },
          onMemoryUpdated: (nextMem) => {
            setBuddyMemory(nextMem);
          },
          onFriendPartialReply: (partialText, pkt, meta) => {
            if (pMarks.aiFirstToken === null) {
              pMarks.aiFirstToken = nowPerf();
              syncPerfSnapshot();
            }
            if (meta?.spokenCorrection && !isBuddySpeakingRef.current && !isListeningRef.current) {
              setOrbState(curr => (curr === 'thinking' || curr === 'understanding' ? 'correcting' : curr));
            }
            setSessions(prev =>
              prev.map(s =>
                s.id === pkt.sessionId
                  ? {
                      ...s,
                      messages: s.messages.map(m =>
                        m.id === buddyPlaceholderId
                          ? {
                              ...m,
                              text: partialText,
                              spokenCorrection: meta?.spokenCorrection || undefined,
                              conversationalResponse: meta?.conversationalResponse || undefined,
                              correctionType: meta?.correctionType || undefined
                            }
                          : m
                      )
                    }
                  : s
              )
            );
          },
          onFriendSentenceReady: (sentence, pkt) => {
            if (ttsQueue && activeSessionRef.current?.id === pkt.sessionId) {
              enqueuedSentenceCount += 1;
              ttsQueue.enqueue(sentence);
            }
          },
          onFriendReplyReady: (friendResult, pkt) => {
            aiProviderUsed = friendResult.source;
            setStreamingBuddyMsgId(curr => (curr === buddyPlaceholderId ? null : curr));

            setSessions(prev =>
              prev.map(s =>
                s.id === pkt.sessionId
                  ? {
                      ...s,
                      updatedAt: Date.now(),
                      messages: s.messages.map(m =>
                        m.id === buddyPlaceholderId
                          ? {
                              ...m,
                              text: friendResult.reply,
                              spokenCorrection: friendResult.spokenCorrection || undefined,
                              conversationalResponse: friendResult.conversationalResponse || undefined,
                              correctionType: friendResult.correctionType,
                              structuredTurn: friendResult.structuredTurn,
                              responseSource: friendResult.source
                            }
                          : m
                      )
                    }
                  : s
              )
            );

            if (activeSessionRef.current?.id === pkt.sessionId && ttsQueue) {
              if (enqueuedSentenceCount === 0 && friendResult.reply.trim()) {
                enqueuedSentenceCount += 1;
                ttsQueue.enqueue(friendResult.reply);
              }
            }
          },
          onFriendReplyUpdated: (updatedFriendResult, pkt) => {
            setSessions(prev =>
              prev.map(s =>
                s.id === pkt.sessionId
                  ? {
                      ...s,
                      messages: s.messages.map(m =>
                        m.id === buddyPlaceholderId
                          ? {
                              ...m,
                              text: updatedFriendResult.reply,
                              spokenCorrection: updatedFriendResult.spokenCorrection || undefined,
                              conversationalResponse:
                                updatedFriendResult.conversationalResponse || undefined,
                              correctionType: updatedFriendResult.correctionType,
                              structuredTurn: updatedFriendResult.structuredTurn
                            }
                          : m
                      )
                    }
                  : s
              )
            );
          },
          onLateSpokenCorrection: (spokenSentence, pkt) => {
            if (ttsQueue && activeSessionRef.current?.id === pkt.sessionId && spokenSentence.trim()) {
              enqueuedSentenceCount += 1;
              ttsQueue.enqueue(spokenSentence);
            }
          },
          onGrammarAnalysisReady: (analysis, updatedAnalytics, updatedLib, pkt) => {
            pMarks.grammarComplete = nowPerf();
            syncPerfSnapshot();
            setLearningAnalytics(updatedAnalytics);
            setGrammarLibrary(updatedLib);

            setSessions(prev =>
              prev.map(s =>
                s.id === pkt.sessionId
                  ? {
                      ...s,
                      messages: s.messages.map(m =>
                        m.id === pkt.messageId
                          ? {
                              ...m,
                              analysis,
                              correctedSentence: analysis.corrected_sentence,
                              grammarMistakes: analysis.mistakes,
                              isAnalyzing: false
                            }
                          : m
                      )
                    }
                  : s
              )
            );

            if (activeSessionRef.current?.id === pkt.sessionId && !isListeningRef.current && !isBuddySpeakingRef.current) {
              if (analysis.utteranceCategory === 'incomplete_speech') {
                setOrbState(curr => (curr === 'idle' || curr === 'analyzing' ? 'encouraging' : curr));
                setTimeout(() => setOrbState(curr => (curr === 'encouraging' ? 'idle' : curr)), 1800);
              } else if (analysis.transcriptQuality === 'unclear') {
                setOrbState(curr => (curr === 'idle' ? 'confused' : curr));
                setTimeout(() => setOrbState(curr => (curr === 'confused' ? 'idle' : curr)), 1800);
              } else if (analysis.mistakes.length > 0) {
                setOrbState(curr => (curr === 'idle' || curr === 'analyzing' ? 'correcting' : curr));
                setTimeout(() => setOrbState(curr => (curr === 'correcting' ? 'idle' : curr)), 1900);
              } else {
                setOrbState(curr => (curr === 'idle' || curr === 'analyzing' ? 'happy' : curr));
                setTimeout(() => setOrbState(curr => (curr === 'happy' ? 'idle' : curr)), 1800);
              }
            }
          },
          onTraceReady: (trace) => {
            const enrichedTrace = latestPerfRecord ? { ...trace, perf: latestPerfRecord } : trace;
            setTurnTraces(prev => [enrichedTrace, ...prev].slice(0, 25));
          }
        }
      });
    } finally {
      if (ttsQueue) {
        ttsQueue.markStreamDone();
        if (enqueuedSentenceCount === 0) {
          syncPerfSnapshot({ finalize: true, bargeInInterrupted: false });
        }
      } else if (activeSessionRef.current?.id === packet.sessionId && !voiceOutputEnabledRef.current) {
        pMarks.turnComplete = nowPerf();
        syncPerfSnapshot({ finalize: true, bargeInInterrupted: false });
        setOrbState('idle');
        setLifecyclePhase('PHASE_07_SAVED');
        if (params.autoResumeAfter && continuousModeRef.current) {
          setTimeout(() => {
            if (!isListeningRef.current) void startListeningTurn();
          }, 260);
        }
      } else {
        syncPerfSnapshot({ finalize: true, bargeInInterrupted: false });
      }
    }
  };

  /**
   * Acquires or reuses a clean microphone MediaStream for Gemini 16kHz WAV mode.
   * Disables aggressive Windows echoCancellation/noiseSuppression APOs (matching SpeakingTutorView)
   * so neural ASR hears crisp consonant endings ("-ed", "-s", "t", "d") without muffling.
   */
  const acquireWarmMicStream = async (): Promise<MediaStream> => {
    const desiredDevice = selectedMicDeviceIdRef.current || 'default';
    if (
      mediaStreamRef.current &&
      warmMicDeviceRef.current === desiredDevice &&
      mediaStreamRef.current.getAudioTracks().some(t => t.readyState === 'live' && t.enabled)
    ) {
      return mediaStreamRef.current;
    }

    if (mediaStreamRef.current) {
      try { mediaStreamRef.current.getTracks().forEach(t => t.stop()); } catch {}
      mediaStreamRef.current = null;
    }

    // Desktop: raw capture (Windows APOs muffle "-ed"/"-s" endings). Mobile: hands-free loudspeaker
    // playback bleeds Buddy's own voice into the mic, so hardware AEC + NS must stay ON.
    const mobileCapture = isMobileBrowser();
    const constraints: MediaTrackConstraints = {
      echoCancellation: mobileCapture,
      noiseSuppression: mobileCapture,
      autoGainControl: true,
      channelCount: 1
    };
    if (selectedMicDeviceIdRef.current) {
      constraints.deviceId = { exact: selectedMicDeviceIdRef.current };
    }

    const stream = await requestMicrophoneStream(constraints);
    mediaStreamRef.current = stream;
    warmMicDeviceRef.current = desiredDevice;
    return stream;
  };

  const getCombinedLiveTranscript = (): string =>
    [
      lockedTurnPrefixRef.current.trim(),
      finalBufferRef.current.trim(),
      interimBufferRef.current.trim()
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

  const finalizeCapturedTurn = async (reason: 'vad' | 'manual' | 'stt-end') => {
    if (!isListeningRef.current) return;
    isListeningRef.current = false;
    setIsListening(false);

    const nowPerf = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const speechEndPerf = activeSpeechPerfRef.current.speechEnd ?? nowPerf();
    activeSpeechPerfRef.current.speechEnd = speechEndPerf;

    if (vadPauseTimerRef.current) {
      clearTimeout(vadPauseTimerRef.current);
      vadPauseTimerRef.current = null;
    }
    if (sttRestartTimerRef.current) {
      clearTimeout(sttRestartTimerRef.current);
      sttRestartTimerRef.current = null;
    }
    if (orbPulseDecayTimerRef.current) {
      clearTimeout(orbPulseDecayTimerRef.current);
      orbPulseDecayTimerRef.current = null;
    }
    if (rollingChunkTimerRef.current) {
      clearInterval(rollingChunkTimerRef.current);
      rollingChunkTimerRef.current = null;
    }

    // Grab any already in-flight speculative pause STT promise BEFORE cleanup!
    const inFlightSpeculativeStt = speculativeSttPromiseRef.current;
    const inFlightSpecAbort = speculativeSttAbortRef.current;
    speculativeSttPromiseRef.current = null;
    speculativeSttAbortRef.current = null;

    // Stop SpeechRecognition gracefully and ALWAYS release OS audio focus BEFORE TTS begins
    // (on Android/iOS, leaving SpeechRecognizer active locks speaker output into quiet call/earpiece mode!).
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      const mobileDevice = isMobileBrowser();
      const needsFinalFlush =
        reason === 'manual' || interimBufferRef.current.trim().length > 0;
      const maxStopWaitMs = mobileDevice
        ? needsFinalFlush
          ? 300
          : 240
        : needsFinalFlush
        ? 180
        : 40;

      if (!needsFinalFlush) {
        try {
          rec.onresult = null;
        } catch {}
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        const finishFlush = (timedOut: boolean = false) => {
          if (settled) return;
          settled = true;
          clearTimeout(flushGuard);
          if (timedOut) {
            // Force immediate OS mic/call-mode release if graceful stop() didn't complete in time
            try {
              rec.abort();
            } catch {}
          }
          try {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
          } catch {}
          resolve();
        };
        const flushGuard = setTimeout(() => finishFlush(true), maxStopWaitMs);
        rec.onend = () => finishFlush(false);
        rec.onerror = () => finishFlush(false);
        try {
          rec.stop();
        } catch {
          finishFlush(true);
        }
      });
    }

    // Snapshot complete live streaming transcript AFTER final SpeechRecognition flush!
    const liveStreamedTranscript = getCombinedLiveTranscript();
    const capturedUncertainWords = Array.from(uncertainWordsRef.current);
    const avgConf =
      confidenceSumRef.current.count > 0
        ? Number((confidenceSumRef.current.total / confidenceSumRef.current.count).toFixed(2))
        : undefined;

    // Finalize incremental 16kHz conditioned WAV in ~1ms (when Gemini/backup WebAudio capture was active)
    const conditionedPcmResult = livePcmCaptureRef.current
      ? livePcmCaptureRef.current.finalizeWav()
      : null;
    livePcmCaptureRef.current = null;

    // Collect MediaRecorder compressed blob for "My voice" replay if active
    let recordedAudioUrl: string | undefined;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      const rec = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      await new Promise<void>((resolve) => {
        const safety = setTimeout(resolve, 60);
        rec.onstop = () => {
          clearTimeout(safety);
          if (audioChunksRef.current.length > 0) {
            const rawBlob = new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' });
            if (rawBlob.size > 0) {
              recordedAudioUrl = URL.createObjectURL(rawBlob);
            }
          }
          resolve();
        };
        try { rec.stop(); } catch { clearTimeout(safety); resolve(); }
      });
    } else if (conditionedPcmResult?.wavBlob) {
      recordedAudioUrl = URL.createObjectURL(conditionedPcmResult.wavBlob);
    }

    // On mobile browsers, release any open getUserMedia mic tracks before TTS starts so iOS/Android
    // switches hardware routing from ducked `PlayAndRecord` earpiece mode back to full loudspeaker!
    cleanupMediaCapture(isMobileBrowser());
    setLiveFinalText('');
    setLiveInterimText('');

    const rawElapsedSec = (Date.now() - listenStartedAtRef.current) / 1000;
    const durationSec =
      conditionedPcmResult?.durationSec ||
      Math.max(1, Math.round(rawElapsedSec - (reason === 'vad' ? 5.0 : 0)));

    const activeEngine = speechEngineRef.current;
    const currentKey = apiKey || loadApiKey();

    // PATH A: Real-Time Live Web Speech ('live-solo') -> 0ms instant turn handoff with ZERO "Transcribing" delay!
    if (activeEngine === 'live-solo') {
      if (liveStreamedTranscript.length > 0) {
        const finalPerf = nowPerf();
        await processFinalizedUserTurn({
          rawTranscript: liveStreamedTranscript,
          engine: 'live-solo',
          sttEngineDetail: `live-streaming (${recognitionLangRef.current})`,
          recordedAudioUrl,
          uncertainWords: capturedUncertainWords,
          sttConfidence: avgConf,
          durationSec,
          autoResumeAfter: continuousModeRef.current,
          speechPerf: {
            speechStart: activeSpeechPerfRef.current.speechStart ?? speechEndPerf,
            firstPartialSTT: activeSpeechPerfRef.current.firstPartialSTT ?? finalPerf,
            lastPartialSTT: activeSpeechPerfRef.current.lastPartialSTT ?? finalPerf,
            speechEnd: speechEndPerf,
            finalTranscript: finalPerf
          }
        });
        return;
      }
      // If browser STT had to fall back to backup WAV capture (e.g. network block) and captured speech, allow Path B rescue; otherwise return cleanly to idle
      if (!conditionedPcmResult || !currentKey) {
        if (recordedAudioUrl) { try { URL.revokeObjectURL(recordedAudioUrl); } catch {} }
        setOrbState('idle');
        setLifecyclePhase('PHASE_01_IDLE');
        return;
      }
    }

    // PATH B: Reuse Speculative Pause STT ONLY if no extra audio was spoken after the snapshot,
    // otherwise transcribe the complete final 16kHz studio WAV verbatim via Gemini!
    if ((inFlightSpeculativeStt || conditionedPcmResult) && currentKey) {
      setOrbState('transcribing');
      setLifecyclePhase('PHASE_03_TRANSCRIBING');
      if (liveStreamedTranscript) {
        setLiveInterimText(liveStreamedTranscript);
      }
      const canReuseSpeculative = Boolean(
        inFlightSpeculativeStt &&
          (!conditionedPcmResult ||
            Math.abs(conditionedPcmResult.wavBlob.size - inFlightSpeculativeStt.wavBytes) <= 9600)
      );
      if (!canReuseSpeculative && inFlightSpecAbort) {
        try { inFlightSpecAbort.abort(); } catch {}
      }
      try {
        const geminiText = canReuseSpeculative && inFlightSpeculativeStt
          ? await inFlightSpeculativeStt.promise
          : await transcribeAudioBlobWithGemini(
              currentKey,
              selectedModel || loadModel(),
              conditionedPcmResult!.wavBlob,
              recognitionLangRef.current,
              {
                isPreConditionedWav: true,
                timeoutMs: 7500,
                onPartialTranscript: (partial) => {
                  const ts = nowPerf();
                  if (activeSpeechPerfRef.current.firstPartialSTT === null) {
                    activeSpeechPerfRef.current.firstPartialSTT = ts;
                  }
                  activeSpeechPerfRef.current.lastPartialSTT = ts;
                  setLiveInterimText(partial);
                }
              }
            );
        setLiveInterimText('');
        const resolvedText = (geminiText && geminiText.trim()) || liveStreamedTranscript;
        if (!resolvedText) {
          if (recordedAudioUrl) { try { URL.revokeObjectURL(recordedAudioUrl); } catch {} }
          setOrbState('idle');
          setLifecyclePhase('PHASE_01_IDLE');
          setStatusNotice('No clear speech detected — speak naturally near your microphone.');
          return;
        }
        const finalPerf = nowPerf();
        await processFinalizedUserTurn({
          rawTranscript: resolvedText,
          engine: activeEngine === 'gemini-cloud' ? 'gemini-cloud' : 'live-solo',
          sttEngineDetail: canReuseSpeculative
            ? 'speculative-verbatim-16k-wav'
            : activeEngine === 'gemini-cloud'
            ? 'gemini-verbatim-16k-wav'
            : 'gemini-fallback-16k-wav',
          recordedAudioUrl,
          durationSec,
          autoResumeAfter: continuousModeRef.current,
          speechPerf: {
            speechStart: activeSpeechPerfRef.current.speechStart ?? speechEndPerf,
            firstPartialSTT: activeSpeechPerfRef.current.firstPartialSTT ?? finalPerf,
            lastPartialSTT: activeSpeechPerfRef.current.lastPartialSTT ?? finalPerf,
            speechEnd: speechEndPerf,
            finalTranscript: finalPerf
          }
        });
        return;
      } catch (err: any) {
        setLiveInterimText('');
        if (liveStreamedTranscript) {
          const finalPerf = nowPerf();
          await processFinalizedUserTurn({
            rawTranscript: liveStreamedTranscript,
            engine: 'live-solo',
            sttEngineDetail: 'live-streaming (gemini-timeout-fallback)',
            recordedAudioUrl,
            uncertainWords: capturedUncertainWords,
            sttConfidence: avgConf,
            durationSec,
            autoResumeAfter: continuousModeRef.current,
            speechPerf: {
              speechStart: activeSpeechPerfRef.current.speechStart ?? speechEndPerf,
              firstPartialSTT: activeSpeechPerfRef.current.firstPartialSTT ?? finalPerf,
              lastPartialSTT: activeSpeechPerfRef.current.lastPartialSTT ?? finalPerf,
              speechEnd: speechEndPerf,
              finalTranscript: finalPerf
            }
          });
          return;
        }
        if (recordedAudioUrl) { try { URL.revokeObjectURL(recordedAudioUrl); } catch {} }
        setOrbState('error');
        setStatusNotice(err?.message || 'Speech transcription failed. Check your network or API key.');
        return;
      }
    }

    // If neither live speech nor conditioned PCM detected real voice (e.g. pure silence)
    if (recordedAudioUrl) { try { URL.revokeObjectURL(recordedAudioUrl); } catch {} }
    setOrbState('idle');
    setLifecyclePhase('PHASE_01_IDLE');
  };

  const startListeningTurn = async (initialNotice?: string) => {
    // Immediate Barge-In: cancel AI voice playback in 0ms
    if (activeTtsQueueRef.current) {
      try { activeTtsQueueRef.current.cancel(); } catch {}
      activeTtsQueueRef.current = null;
    }
    stopSpeech();
    setIsBuddySpeaking(false);
    setStatusNotice(initialNotice || null);

    const SpeechRecognition =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    // Early guard on mobile LAN plain HTTP (`http://192.168.x.x:3000`) where browsers disable all mic APIs
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      const insecureReason = getMicrophoneUnavailableReason();
      setOrbState('error');
      setStatusNotice(
        insecureReason ||
          'Mobile browsers require HTTPS (or localhost) for microphone access. Run "npm run dev:https" or type below.'
      );
      setTimeout(() => typedInputRef.current?.focus(), 60);
      return;
    }

    if (speechEngineRef.current === 'gemini-cloud' && !(apiKey || loadApiKey())) {
      if (SpeechRecognition) {
        handleSelectEngine('live-solo');
      } else {
        setStatusNotice('Connect a Gemini API key for Gemini Verbatim Audio.');
        setIsApiModalOpen(true);
        return;
      }
    }

    // In 'live-solo' mode, release any open getUserMedia tracks so browser SpeechRecognition has
    // 100% exclusive, distortion-free access to the microphone (eliminates Windows APO contention!).
    const usePureSoloBrowserStt =
      speechEngineRef.current === 'live-solo' && Boolean(SpeechRecognition);
    cleanupMediaCapture(usePureSoloBrowserStt);

    const nowPerf = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const currentKeyForTurn = apiKey || loadApiKey();
    if (currentKeyForTurn) {
      warmUpGeminiVoiceConnection(currentKeyForTurn);
    }

    lockedTurnPrefixRef.current = '';
    finalBufferRef.current = '';
    interimBufferRef.current = '';
    lastSttActivityMsRef.current = 0;
    uncertainWordsRef.current = new Set();
    confidenceSumRef.current = { total: 0, count: 0 };
    listenStartedAtRef.current = Date.now();
    activeSpeechPerfRef.current = {
      speechStart: null,
      firstPartialSTT: null,
      lastPartialSTT: null,
      speechEnd: null
    };

    let browserSttAlive = false;
    let sttFatalError = false;
    let backupCaptureStarted = false;

    isListeningRef.current = true;
    setIsListening(true);
    setLiveFinalText('');
    setLiveInterimText('');
    setOrbState('listening');
    setLifecyclePhase('PHASE_02_LISTENING');

    const DANGLING_PAUSE_WORDS =
      /\b(and|but|because|so|or|to|the|a|an|my|your|our|his|her|their|this|that|in|on|at|with|about|for|if|when|while|although|thinking|wondering|planning|trying|going|wanting|talking|was|were|am|is|are|have|has|had|will|would|can|could|should|um|uh|well|like)[\s,.…-]*$/i;

    const pulseOrbForSoloStt = (level: number) => {
      if (!usePureSoloBrowserStt || backupCaptureStarted) return;
      audioLevelRef.current = level;
      if (orbPulseDecayTimerRef.current) clearTimeout(orbPulseDecayTimerRef.current);
      orbPulseDecayTimerRef.current = setTimeout(() => {
        if (isListeningRef.current && usePureSoloBrowserStt && !backupCaptureStarted) {
          audioLevelRef.current = 12;
        }
      }, 280);
    };

    const scheduleSmartVadCommit = () => {
      if (vadPauseTimerRef.current) clearTimeout(vadPauseTimerRef.current);
      if (!continuousModeRef.current || !isListeningRef.current) return;
      const preview = getCombinedLiveTranscript();
      if (!preview) return;
      // Generous 5-second thinking/speaking pause window (5.8s if trailing on a connector like "and", "because", "um")
      // so learners never get cut off mid-thought; user can also tap Done anytime to send immediately!
      const waitMs = DANGLING_PAUSE_WORDS.test(preview) ? 5800 : 5000;
      vadPauseTimerRef.current = setTimeout(() => {
        if (!isListeningRef.current) return;
        activeSpeechPerfRef.current.speechEnd = nowPerf();
        void finalizeCapturedTurn('vad');
      }, waitMs);
    };

    // Helper: starts clean WebAudio 16kHz PCM + MediaRecorder capture (used in 'gemini-cloud' mode,
    // or as automatic fallback if browser SpeechRecognition is unavailable / blocked by network).
    const startWebAudioCapture = async (enable16kPcm: boolean) => {
      if (backupCaptureStarted || !isListeningRef.current) return;
      backupCaptureStarted = true;
      try {
        const stream = await acquireWarmMicStream();
        if (!isListeningRef.current) return;

        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => {});
          }
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);

          if (enable16kPcm) {
            livePcmCaptureRef.current = createLive16kPcmCapture(ctx, source);
          }

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          const buf = new Uint8Array(analyser.frequencyBinCount);

          const vadStartMs = Date.now();
          let lastFrameMs = vadStartMs;
          let noiseSum = 0;
          let noiseCount = 0;
          let noiseFloor = 5;
          let activeSpeechMs = 0;
          let hasSpokenInTurn = false;
          let silenceStartedAt = 0;
          let rollingChunkInFlight = false;
          let lastRollingSentAt = 0;

          const triggerRollingLivePartial = () => {
            if (
              rollingChunkInFlight ||
              browserSttAlive ||
              !currentKeyForTurn ||
              !isListeningRef.current ||
              !livePcmCaptureRef.current
            ) {
              return;
            }
            const snap = livePcmCaptureRef.current.peekWav(5.5);
            if (!snap) return;
            rollingChunkInFlight = true;
            lastRollingSentAt = nowPerf();
            transcribeAudioBlobWithGemini(
              currentKeyForTurn,
              selectedModel || loadModel(),
              snap.wavBlob,
              recognitionLangRef.current,
              {
                isPreConditionedWav: true,
                isLiveRollingChunk: true,
                timeoutMs: 2200,
                onPartialTranscript: (partial) => {
                  if (!isListeningRef.current || browserSttAlive || !partial) return;
                  const ts = nowPerf();
                  if (activeSpeechPerfRef.current.firstPartialSTT === null) {
                    activeSpeechPerfRef.current.firstPartialSTT = ts;
                  }
                  activeSpeechPerfRef.current.lastPartialSTT = ts;
                  interimBufferRef.current = partial;
                  setLiveInterimText(partial);
                }
              }
            )
              .then(txt => {
                if (isListeningRef.current && !browserSttAlive && txt) {
                  const ts = nowPerf();
                  if (activeSpeechPerfRef.current.firstPartialSTT === null) {
                    activeSpeechPerfRef.current.firstPartialSTT = ts;
                  }
                  activeSpeechPerfRef.current.lastPartialSTT = ts;
                  interimBufferRef.current = txt;
                  setLiveInterimText(txt);
                }
              })
              .catch(() => {})
              .finally(() => {
                rollingChunkInFlight = false;
              });
          };

          const tick = () => {
            if (!isListeningRef.current) return;
            analyser.getByteFrequencyData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) sum += buf[i];
            const level = Math.min(100, Math.round((sum / buf.length / 128) * 100));
            audioLevelRef.current = level;

            const now = Date.now();
            const dt = Math.min(80, Math.max(0, now - lastFrameMs));
            lastFrameMs = now;

            if (now - vadStartMs < 200 && !hasSpokenInTurn) {
              noiseSum += level;
              noiseCount += 1;
              noiseFloor = Math.min(24, Math.round(noiseSum / Math.max(1, noiseCount)));
            } else {
              const speechThreshold = Math.max(13, noiseFloor + 8);
              const silenceThreshold = Math.max(7, noiseFloor + 3);
              if (level >= speechThreshold) {
                if (speculativeSttAbortRef.current) {
                  try { speculativeSttAbortRef.current.abort(); } catch {}
                  speculativeSttAbortRef.current = null;
                  speculativeSttPromiseRef.current = null;
                }
                if (activeSpeechPerfRef.current.speechStart === null) {
                  activeSpeechPerfRef.current.speechStart = Math.max(0, nowPerf() - 90);
                }
                activeSpeechMs += dt;
                if (activeSpeechMs >= 220) {
                  hasSpokenInTurn = true;
                }
                silenceStartedAt = 0;

                const sinceSpeechStart =
                  nowPerf() - (activeSpeechPerfRef.current.speechStart ?? nowPerf());
                if (
                  enable16kPcm &&
                  !browserSttAlive &&
                  hasSpokenInTurn &&
                  sinceSpeechStart >= 350 &&
                  nowPerf() - lastRollingSentAt >= 950
                ) {
                  triggerRollingLivePartial();
                }
              } else if (hasSpokenInTurn && level <= silenceThreshold) {
                if (!silenceStartedAt) {
                  silenceStartedAt = now;
                  activeSpeechPerfRef.current.speechEnd = nowPerf();
                } else if (continuousModeRef.current && !browserSttAlive) {
                  // Only drive turn cutoff from acoustic volume when browser SpeechRecognition is NOT active
                  const silenceMs = now - silenceStartedAt;
                  if (
                    enable16kPcm &&
                    silenceMs >= 1600 &&
                    !speculativeSttPromiseRef.current &&
                    currentKeyForTurn &&
                    livePcmCaptureRef.current
                  ) {
                    const snap = livePcmCaptureRef.current.peekWav();
                    if (snap) {
                      const specAbort = new AbortController();
                      speculativeSttAbortRef.current = specAbort;
                      speculativeSttPromiseRef.current = {
                        wavBytes: snap.wavBlob.size,
                        promise: transcribeAudioBlobWithGemini(
                          currentKeyForTurn,
                          selectedModel || loadModel(),
                          snap.wavBlob,
                          recognitionLangRef.current,
                          {
                            isPreConditionedWav: true,
                            signal: specAbort.signal,
                            timeoutMs: 6500,
                            onPartialTranscript: (partial) => {
                              if (!partial) return;
                              const ts = nowPerf();
                              if (activeSpeechPerfRef.current.firstPartialSTT === null) {
                                activeSpeechPerfRef.current.firstPartialSTT = ts;
                              }
                              activeSpeechPerfRef.current.lastPartialSTT = ts;
                              if (isListeningRef.current) setLiveInterimText(partial);
                            }
                          }
                        )
                      };
                    }
                  }

                  const liveText = getCombinedLiveTranscript();
                  const silenceBudget =
                    liveText && DANGLING_PAUSE_WORDS.test(liveText) ? 5800 : 5000;
                  if (silenceMs >= silenceBudget) {
                    void finalizeCapturedTurn('vad');
                    return;
                  }
                }
              }
            }

            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }

        if (typeof MediaRecorder !== 'undefined') {
          try {
            const recorder = new MediaRecorder(stream);
            audioChunksRef.current = [];
            recorder.ondataavailable = (e) => {
              if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
            };
            recorder.start(250);
            mediaRecorderRef.current = recorder;
          } catch {
            // Non-fatal on mobile WebViews where MediaRecorder codecs differ; 16kHz PCM capture still runs
          }
        }
      } catch (err: any) {
        if (!recognitionRef.current) {
          isListeningRef.current = false;
          setIsListening(false);
          setOrbState('error');
          setStatusNotice(err?.message || 'Microphone access denied.');
        }
      }
    };

    // 1. Start Live Browser SpeechRecognition (with automatic restart on `no-speech` & prefix locking)
    const launchRecognitionInstance = () => {
      if (!SpeechRecognition || !isListeningRef.current || sttFatalError) return;

      try {
        if (recognitionRef.current) {
          try {
            recognitionRef.current.onstart = null;
            recognitionRef.current.onresult = null;
            recognitionRef.current.onerror = null;
            recognitionRef.current.onend = null;
            recognitionRef.current.abort();
          } catch {}
          recognitionRef.current = null;
        }

        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.lang = recognitionLangRef.current || 'en-GB';

        rec.onspeechstart = () => {
          if (activeSpeechPerfRef.current.speechStart === null) {
            activeSpeechPerfRef.current.speechStart = nowPerf();
          }
          pulseOrbForSoloStt(52);
        };

        rec.onresult = (event: any) => {
          if (!isListeningRef.current) return;
          browserSttAlive = true;
          lastSttActivityMsRef.current = Date.now();
          const ts = nowPerf();
          if (activeSpeechPerfRef.current.speechStart === null) {
            activeSpeechPerfRef.current.speechStart = Math.max(0, ts - 180);
          }
          if (activeSpeechPerfRef.current.firstPartialSTT === null) {
            activeSpeechPerfRef.current.firstPartialSTT = ts;
          }
          activeSpeechPerfRef.current.lastPartialSTT = ts;

          let fin = '';
          let inter = '';
          for (let i = 0; i < event.results.length; i++) {
            const item = event.results[i];
            if (item && item.length > 0) {
              // Always use item[0] (Google's #1 contextual LM hypothesis) so interim confidence=0
              // never overrides the primary transcript with lower-ranked homophone alternatives!
              const primaryAlt = item[0];
              const txt = primaryAlt?.transcript || '';
              if (item.isFinal) {
                fin = mergeTranscriptSegments(fin, txt) + ' ';
                if (typeof primaryAlt?.confidence === 'number' && primaryAlt.confidence > 0) {
                  confidenceSumRef.current.total += primaryAlt.confidence;
                  confidenceSumRef.current.count += 1;
                  if (primaryAlt.confidence < 0.72) {
                    txt
                      .split(/\s+/)
                      .map((w: string) => w.replace(/[^a-zA-Z0-9']/g, ''))
                      .filter((w: string) => w.length >= 3)
                      .forEach((w: string) => uncertainWordsRef.current.add(w));
                  }
                }
              } else {
                inter += txt;
              }
            }
          }

          finalBufferRef.current = fin;
          interimBufferRef.current = inter;

          const fullLockedFinal = [lockedTurnPrefixRef.current.trim(), fin.trim()]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();

          setLiveFinalText(fullLockedFinal);
          setLiveInterimText(inter.trim());
          pulseOrbForSoloStt(inter.trim() ? 66 : 44);
          scheduleSmartVadCommit();
        };

        rec.onerror = (e: any) => {
          if (!isListeningRef.current) return;
          if (e.error === 'no-speech' || e.error === 'aborted') {
            // Normal pause while learner thinks before/between sentences — `onend` will keep listening alive!
            return;
          }
          if (e.error === 'language-not-supported') {
            if (recognitionLangRef.current !== 'en-GB') {
              recognitionLangRef.current = 'en-GB';
              setRecognitionLang('en-GB');
              setStatusNotice('Switched accent profile to British English (en-GB) for browser compatibility.');
              return;
            }
          }
          if (e.error === 'not-allowed') {
            sttFatalError = true;
            if (!backupCaptureStarted) {
              isListeningRef.current = false;
              setIsListening(false);
              setOrbState('error');
              setStatusNotice('Microphone access blocked. Allow microphone permission in your browser bar.');
            }
            return;
          }
          if (e.error === 'audio-capture') {
            sttFatalError = true;
            if (!backupCaptureStarted) {
              isListeningRef.current = false;
              setIsListening(false);
              setOrbState('error');
              setStatusNotice('Could not access your default microphone. Check your mic or open Test Mic in Audio Settings.');
            }
            return;
          }
          if (e.error === 'network' || e.error === 'service-not-allowed') {
            sttFatalError = true;
            browserSttAlive = false;
            recognitionRef.current = null;
            const unavailableReason = getMicrophoneUnavailableReason();
            if (currentKeyForTurn && !unavailableReason) {
              setStatusNotice('Browser Live Speech unavailable on this network — using Gemini 16kHz Audio automatically.');
              void startWebAudioCapture(true);
            } else {
              isListeningRef.current = false;
              setIsListening(false);
              setOrbState('error');
              setStatusNotice(
                unavailableReason ||
                  'Browser Speech-to-Text hit a network/permission block. Connect a Gemini API key in Audio Settings or type below.'
              );
            }
            return;
          }
          browserSttAlive = false;
        };

        rec.onend = () => {
          if (!isListeningRef.current || sttFatalError || recognitionRef.current !== rec) return;

          // Lock any spoken words from this recognition burst into `lockedTurnPrefixRef`
          // BEFORE restarting so a mid-turn restart NEVER erases earlier words!
          const burstWords = [finalBufferRef.current.trim(), interimBufferRef.current.trim()]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (burstWords) {
            lockedTurnPrefixRef.current = mergeTranscriptSegments(
              lockedTurnPrefixRef.current,
              burstWords
            );
            finalBufferRef.current = '';
            interimBufferRef.current = '';
            setLiveFinalText(lockedTurnPrefixRef.current);
            setLiveInterimText('');
          }

          const totalWordsSoFar = getCombinedLiveTranscript();
          const silentSinceLastWordMs =
            lastSttActivityMsRef.current > 0 ? Date.now() - lastSttActivityMsRef.current : 0;

          if (
            totalWordsSoFar.length > 0 &&
            continuousModeRef.current &&
            speechEngineRef.current === 'live-solo' &&
            silentSinceLastWordMs >= 4800 &&
            !DANGLING_PAUSE_WORDS.test(totalWordsSoFar)
          ) {
            void finalizeCapturedTurn('stt-end');
            return;
          }

          // Keep SpeechRecognition continuously alive (even after ~5s of pre-speech thinking silence!)
          if (sttRestartTimerRef.current) clearTimeout(sttRestartTimerRef.current);
          sttRestartTimerRef.current = setTimeout(() => {
            if (isListeningRef.current && !sttFatalError) {
              launchRecognitionInstance();
            }
          }, 80);
        };

        rec.start();
        recognitionRef.current = rec;
      } catch {
        sttFatalError = true;
        if (currentKeyForTurn) {
          void startWebAudioCapture(true);
        } else {
          isListeningRef.current = false;
          setIsListening(false);
          setOrbState('error');
          setStatusNotice('Could not start browser Speech-to-Text. Check microphone permissions or connect a Gemini API key.');
        }
      }
    };

    // Zero-Conflict Recording Starter (matches SpeakingTutorView): STRICTLY runs ONE mic engine at a time!
    // - 'live-solo': Pure browser SpeechRecognition ONLY (zero getUserMedia contention).
    // - 'gemini-cloud': Exclusive 16kHz raw WAV acoustic capture + Gemini 0%-autocorrect verbatim transcription
    //   (NEVER runs browser SpeechRecognition concurrently so Android/iOS/Windows mic streams stay 100% clean!).
    if (usePureSoloBrowserStt) {
      launchRecognitionInstance();
    } else {
      await startWebAudioCapture(true);
    }
  };

  const stopListeningAndSend = () => {
    if (!isListeningRef.current) return;
    void finalizeCapturedTurn('manual');
  };

  const handleOrbOrMicClick = () => {
    unlockAudioOutput();
    if (isBuddySpeaking) {
      if (activeTtsQueueRef.current) {
        try { activeTtsQueueRef.current.cancel(); } catch {}
        activeTtsQueueRef.current = null;
      }
      stopSpeech();
      setIsBuddySpeaking(false);
      setOrbState('interrupted');
      // Immediate 0-delay barge-in straight into active listening!
      void startListeningTurn();
      return;
    }
    if (isListening) {
      stopListeningAndSend();
    } else {
      void startListeningTurn();
    }
  };

  const handleSendTyped = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudioOutput();
    const trimmed = typedInput.trim();
    if (!trimmed) return;
    stopAllAudioAndCapture();
    setTypedInput('');
    processFinalizedUserTurn({
      rawTranscript: trimmed,
      engine: 'typed',
      autoResumeAfter: false
    });
  };

  const handleNewChat = (customPrompt?: string) => {
    unlockAudioOutput();
    stopAllAudioAndCapture();
    setOrbState('idle');
    setLifecyclePhase('PHASE_01_IDLE');
    setIsHistoryOpen(false);
    const recentOpeners = sessions
      .slice(0, 10)
      .map(s => s.messages[0]?.text || '')
      .filter(Boolean);
    const memoryGreeting =
      customPrompt ||
      generateMemoryAwareGreeting(
        buddyMemoryRef.current,
        learningAnalyticsRef.current,
        personality,
        recentOpeners
      );
    const fresh = createFreshBuddySession(personality, mode, memoryGreeting, recentOpeners);
    setSessions(prev => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    if (voiceOutputEnabled && fresh.messages[0]) {
      speakBuddyMessage(fresh.messages[0].text, false);
    }
  };

  const handleDeleteSession = (id: string) => {
    if (sessions.length <= 1) {
      handleNewChat();
      return;
    }
    const remaining = sessions.filter(s => s.id !== id);
    setSessions(remaining);
    if (activeSessionId === id && remaining[0]) {
      setActiveSessionId(remaining[0].id);
    }
  };

  const handleSaveEditedTranscript = (msgId: string) => {
    const clean = editingDraft.trim();
    if (!clean) return;
    const formatted = processBuddyTranscript(clean);
    const targetSessionId = activeSessionRef.current.id;
    // Never overwrite originalRawTranscript or finalizedVerbatimTranscript!
    updateActiveSession(sess => ({
      ...sess,
      messages: sess.messages.map(m =>
        m.id === msgId
          ? {
              ...m,
              text: formatted,
              userEditedTranscript: clean,
              punctuationNormalizedTranscript: formatted,
              isEdited: true,
              uncertainWords: undefined,
              isAnalyzing: true
            }
          : m
      )
    }));
    setEditingMsgId(null);
    setEditingDraft('');

    // Re-run Phase 2 Grammar Analysis on the user-verified transcript!
    void runGrammarAnalysisForMessage({
      sessionId: targetSessionId,
      messageId: msgId,
      transcript: formatted,
      contextSnippet: 'User manually verified and edited their spoken transcript.'
    });
  };

  const handleSelectEngine = (eng: BuddySpeechEngine) => {
    setSpeechEngine(eng);
    setStatusNotice(null);
    try {
      localStorage.setItem('lingo_buddy_stt_engine_v5', eng);
      localStorage.setItem('lingo_buddy_stt_engine_v4', eng);
      localStorage.setItem('lingo_buddy_stt_engine_v3', eng);
      localStorage.setItem('lingo_buddy_stt_engine_v2', eng);
      localStorage.setItem('ielts_speaking_stt_engine', eng);
    } catch { }
  };

  const handleSelectAccent = (lang: string) => {
    setRecognitionLang(lang);
    try {
      localStorage.setItem('lingo_buddy_accent_v2', lang);
      localStorage.setItem('ielts_speaking_accent', lang);
    } catch { }
  };

  const latestBuddyMessage = [...(activeSession?.messages || [])]
    .reverse()
    .find(m => m.role === 'buddy');

  const hasUserMessages = (activeSession?.messages || []).some(m => m.role === 'user');
  const currentPersonalityCfg = getPersonalityConfig(personality);
  const currentModeCfg = BUDDY_MODES.find(m => m.id === mode) || BUDDY_MODES[0];

  const engineLabel =
    speechEngine === 'gemini-cloud'
      ? 'Gemini Verbatim + Live'
      : `Live Stream · ${recognitionLang}`;

  const latestPerf = perfRecords[0] || null;

  const currentOrbDesc = getOrbStateDescriptor(orbState);

  const orbStatusSubtitle =
    orbState === 'listening'
      ? continuousMode
        ? 'Listening — speak freely, pause ~5s to send or tap Done'
        : 'Listening — tap Stop & Send when finished'
      : orbState === 'transcribing'
        ? 'Converting voice to text...'
        : orbState === 'confused'
          ? "Didn't quite catch that — asking to clarify..."
          : orbState === 'happy'
            ? 'Clean, natural English — nice job!'
            : orbState === 'encouraging'
              ? 'Mastered! Awesome spoken practice!'
              : orbState === 'analyzing'
                ? 'Analyzing grammar & fluency...'
                : orbState === 'correcting'
                  ? 'Helpful feedback ready on the right'
                  : orbState === 'deep_thinking'
                    ? 'Breaking down the grammar rule...'
                    : orbState === 'understanding' || orbState === 'thinking'
                      ? 'Thinking of a reply...'
                      : orbState === 'interrupted'
                        ? 'Interrupted — listening to you now...'
                        : orbState === 'speaking'
                        ? 'Speaking — tap orb to interrupt'
                        : orbState === 'sleeping'
                          ? 'Session paused'
                          : 'Tap the orb to start talking';

  return (
    <div
      ref={pageContainerRef}
      className="relative w-full h-dvh max-h-dvh overflow-hidden bg-[#EEF3FD] text-slate-900 font-sans flex flex-col"
      style={{
        backgroundImage: `
          radial-gradient(circle at 12% 16%, rgba(59, 130, 246, 0.14) 0%, transparent 42%),
          radial-gradient(circle at 88% 14%, rgba(147, 51, 234, 0.12) 0%, transparent 40%),
          radial-gradient(circle at 78% 88%, rgba(14, 165, 233, 0.11) 0%, transparent 40%),
          radial-gradient(circle at 16% 86%, rgba(217, 70, 239, 0.10) 0%, transparent 38%),
          linear-gradient(to right, rgba(99, 102, 241, 0.035) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(99, 102, 241, 0.035) 1px, transparent 1px)
        `,
        backgroundSize: '100% 100%, 100% 100%, 100% 100%, 100% 100%, 32px 32px, 32px 32px'
      }}
    >
      {/* Unified Glassmorphism Three-Column Sanctuary (Desktop) / Native App Tabbed Workspace (Mobile & Tablet) */}
      <div className="relative flex-1 flex flex-col min-h-0 w-full overflow-hidden">
        {/* 1. Frosted Glass Top Header */}
        <BuddyTopHeader
          hasBack={Boolean(onBack)}
          onBack={handleBackToApp}
          onOpenHistory={() => setIsHistoryOpen(true)}
          mode={mode}
          onChangeMode={(next) => {
            setMode(next);
            updateActiveSession(s => ({ ...s, mode: next }));
          }}
          personality={personality}
          onChangePersonality={(next) => {
            setPersonality(next);
            updateActiveSession(s => ({ ...s, personality: next }));
          }}
          intensity={intensity}
          onChangeIntensity={(next) => {
            setIntensity(next);
            updateActiveSession(s => ({ ...s, intensity: next }));
          }}
          explanationLangMode={explanationLangMode}
          onChangeExplanationLangMode={handleChangeExplanationLangMode}
          onNewChat={() => handleNewChat()}
          latestPerf={latestPerf}
          onOpenPerfModal={() => {
            setSystemModalInitialTab('perf');
            setIsSystemModalOpen(true);
          }}
          onOpenOrbLabModal={() => {
            setSystemModalInitialTab('orb');
            setIsSystemModalOpen(true);
          }}
          hasApiKey={Boolean(apiKey)}
          onOpenApiModal={() => setIsApiModalOpen(true)}
          isAudioSettingsOpen={isAudioSettingsOpen}
          onToggleAudioSettings={() => setIsAudioSettingsOpen(prev => !prev)}
          engineLabel={engineLabel}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
        />

        {/* 2. Dropdown Audio & 3-Engine Voice Picker Sheet */}
        {isAudioSettingsOpen && (
          <BuddyAudioSettingsDrawer
            speechEngine={speechEngine}
            isListening={isListening}
            onSelectEngine={handleSelectEngine}
            recognitionLang={recognitionLang}
            onSelectAccent={handleSelectAccent}
            continuousMode={continuousMode}
            onToggleContinuousMode={() => setContinuousMode(prev => !prev)}
            onOpenMicDiagnostic={() => {
              setIsAudioSettingsOpen(false);
              setIsMicDiagnosticOpen(true);
            }}
            apiKey={apiKey}
            onOpenApiModal={() => {
              setIsAudioSettingsOpen(false);
              setIsApiModalOpen(true);
            }}
            buddyVoiceConfig={buddyVoiceConfig}
            onUpdateBuddyVoiceConfig={updateBuddyVoiceConfig}
            kokoroStatus={kokoroStatus}
            osVoiceOptions={osVoiceOptions}
            onTestSelectedVoice={handleTestSelectedVoice}
            voiceTestFeedback={voiceTestFeedback}
            onClearVoiceTestFeedback={() => setVoiceTestFeedback(null)}
          />
        )}

        {/* 3. Three-Column Workspace (Orb Sanctuary | Friend Chat | Coaching & Hub) */}
        {(() => {
          const analyzedUserTurns = (activeSession?.messages || []).filter(
            m => m.role === 'user' && m.analysis
          );
          const totalFindings = analyzedUserTurns.reduce(
            (acc, m) => acc + (m.analysis?.mistakes.length || 0),
            0
          );
          const lastUserMsgId = [...(activeSession?.messages || [])]
            .reverse()
            .find(m => m.role === 'user')?.id;
          const focusedFeedbackId =
            selectedFeedbackMsgId &&
            analyzedUserTurns.some(t => t.id === selectedFeedbackMsgId)
              ? selectedFeedbackMsgId
              : lastUserMsgId || null;

          const categoryCountsMap: Record<string, number> = {};
          for (const rec of Object.values(learningAnalytics.categoryStats)) {
            categoryCountsMap[rec.category] = rec.count;
          }
          const savedVocabSet = new Set(savedVocab.map(v => v.phrase.toLowerCase()));
          const latestFluency =
            [...analyzedUserTurns].reverse().find(t => t.analysis?.fluency)?.analysis?.fluency ||
            null;
          const recentPronunciationSpotlights: PronunciationSpotlight[] = [];
          for (const t of [...analyzedUserTurns].reverse()) {
            for (const sp of t.analysis?.pronunciationSpotlights || []) {
              if (!recentPronunciationSpotlights.some(x => x.word === sp.word)) {
                recentPronunciationSpotlights.push(sp);
              }
            }
            if (recentPronunciationSpotlights.length >= 6) break;
          }

          return (
            <div className="relative z-10 flex-1 min-h-0 flex flex-col w-full max-w-[1680px] mx-auto overflow-hidden">
              {/* Mobile & Tablet (< lg) Segmented Workspace Tab Bar */}
              <div className="lg:hidden shrink-0 px-2.5 pt-2 pb-0.5">
                <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white/85 backdrop-blur-md border border-indigo-100/90 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setMobileTab('speak')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mobileTab === 'speak'
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5 shrink-0" />
                    <span>Speak</span>
                    {(isListening || isBuddySpeaking) && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                          mobileTab === 'speak'
                            ? 'bg-amber-300'
                            : isListening
                            ? 'bg-sky-500'
                            : 'bg-purple-500'
                        }`}
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileTab('chat')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mobileTab === 'chat'
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    <span>Chat</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                        mobileTab === 'chat'
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {activeSession?.messages.length || 0}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileTab('feedback')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mobileTab === 'feedback'
                        ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Feedback</span>
                    {totalFindings > 0 && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                          mobileTab === 'feedback'
                            ? 'bg-white/20 text-white'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {totalFindings}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-3 lg:gap-4 p-2.5 sm:p-4 w-full overflow-hidden">
              <BuddyOrbSanctuaryColumn
                mobileVisible={mobileTab === 'speak'}
                currentPersonalityCfg={currentPersonalityCfg}
                currentModeCfg={currentModeCfg}
                apiKey={apiKey}
                onOpenApiModal={() => setIsApiModalOpen(true)}
                buddyVoiceConfig={buddyVoiceConfig}
                onToggleAudioSettings={() => setIsAudioSettingsOpen(prev => !prev)}
                explanationLangMode={explanationLangMode}
                onChangeExplanationLangMode={handleChangeExplanationLangMode}
                speechEngine={speechEngine}
                engineLabel={engineLabel}
                buddyMemory={buddyMemory}
                onOpenHubTab={() => {
                  setRightTab('hub');
                  setMobileTab('feedback');
                }}
                orbState={orbState}
                currentOrbDesc={currentOrbDesc}
                audioLevelRef={audioLevelRef}
                isFullscreen={isFullscreen}
                onOrbOrMicClick={handleOrbOrMicClick}
                onOpenSystemModal={() => {
                  setSystemModalInitialTab('orb');
                  setIsSystemModalOpen(true);
                }}
                isListening={isListening}
                isBuddySpeaking={isBuddySpeaking}
                liveFinalText={liveFinalText}
                liveInterimText={liveInterimText}
                latestBuddyMessage={latestBuddyMessage}
                hasUserMessages={hasUserMessages}
                orbStatusSubtitle={orbStatusSubtitle}
                showSinhala={showSinhala}
                statusNotice={statusNotice}
                onClearStatusNotice={() => setStatusNotice(null)}
                voiceOutputEnabled={voiceOutputEnabled}
                onToggleVoiceOutput={() => {
                  if (voiceOutputEnabled) {
                    if (activeTtsQueueRef.current) {
                      try { activeTtsQueueRef.current.cancel(); } catch {}
                      activeTtsQueueRef.current = null;
                    }
                    stopSpeech();
                    setIsBuddySpeaking(false);
                  }
                  setVoiceOutputEnabled(prev => !prev);
                }}
                onPauseSession={() => {
                  stopAllAudioAndCapture();
                  setOrbState('sleeping');
                  setLifecyclePhase('PHASE_01_IDLE');
                }}
                onFocusKeyboardInput={() => {
                  setMobileTab('chat');
                  setTimeout(() => typedInputRef.current?.focus(), 60);
                }}
              />

              <BuddyChatStreamColumn
                mobileVisible={mobileTab === 'chat'}
                activeSession={activeSession}
                chatScrollRef={chatScrollRef}
                chatEndRef={chatEndRef}
                typedInputRef={typedInputRef}
                editingMsgId={editingMsgId}
                editingDraft={editingDraft}
                onChangeEditingDraft={setEditingDraft}
                onCancelEditing={() => {
                  setEditingMsgId(null);
                  setEditingDraft('');
                }}
                onSaveEditedTranscript={handleSaveEditedTranscript}
                onStartEditingMsg={(msgId, currentText) => {
                  setEditingMsgId(msgId);
                  setEditingDraft(currentText);
                }}
                streamingBuddyMsgId={streamingBuddyMsgId}
                focusedFeedbackId={focusedFeedbackId}
                onSelectFeedbackMsg={(msgId) => {
                  setSelectedFeedbackMsgId(msgId);
                  setRightTab('feedback');
                  setMobileTab('feedback');
                }}
                showRawForMsgId={showRawForMsgId}
                onToggleShowRaw={(msgId) =>
                  setShowRawForMsgId(prev => (prev === msgId ? null : msgId))
                }
                onSpeakBuddyAgain={(text) => speakBuddyMessage(text, false)}
                isListening={isListening}
                orbState={orbState}
                liveFinalText={liveFinalText}
                liveInterimText={liveInterimText}
                hasUserMessages={hasUserMessages}
                onStartTopicChat={(prompt) => handleNewChat(prompt)}
                typedInput={typedInput}
                onChangeTypedInput={setTypedInput}
                onSendTyped={handleSendTyped}
                onToggleMicFromChat={handleOrbOrMicClick}
              />

              <BuddyCoachingRailColumn
                mobileVisible={mobileTab === 'feedback'}
                rightTab={rightTab}
                onChangeRightTab={setRightTab}
                totalFindings={totalFindings}
                analyzedUserTurns={analyzedUserTurns}
                focusedFeedbackId={focusedFeedbackId}
                lastUserMsgId={lastUserMsgId}
                onSelectFeedbackMsg={setSelectedFeedbackMsgId}
                showSinhala={showSinhala}
                explanationLangMode={explanationLangMode}
                recognitionLang={recognitionLang}
                categoryCountsMap={categoryCountsMap}
                savedVocabSet={savedVocabSet}
                onToggleMistakeLearned={handleToggleMistakeLearned}
                onRequestEditTurn={(msgId, currentText) => {
                  setEditingMsgId(msgId);
                  setEditingDraft(currentText);
                  setMobileTab('chat');
                }}
                onSaveVocab={handleSaveVocabItem}
                onTryAgainComplete={handleTryAgainComplete}
                onBeforeStartTryAgain={() => {
                  stopAllAudioAndCapture();
                  setOrbState('idle');
                }}
                onInspectRule={handleTriggerDeepThinkingOrb}
                learningAnalytics={learningAnalytics}
                buddyMemory={buddyMemory}
                savedVocab={savedVocab}
                grammarLibrary={grammarLibrary}
                sessionsCount={sessions.length}
                latestFluency={latestFluency}
                recentPronunciationSpotlights={recentPronunciationSpotlights}
                onChangeExplanationLangMode={handleChangeExplanationLangMode}
                onPracticeCategory={handlePracticeRecurringCategory}
                onRemoveVocab={(id) => setSavedVocab(removeVocabItemFromCollection(id))}
                onToggleMemoryEnabled={(enabled) =>
                  setBuddyMemory(setMemoryPersonalizationEnabled(enabled))
                }
                onAddManualMemory={(label, detail, category) =>
                  setBuddyMemory(addManualBuddyMemory(label, detail, category))
                }
                onDeleteMemoryItem={(id) => setBuddyMemory(deleteBuddyMemoryItem(id))}
                onClearAllMemories={() => setBuddyMemory(clearAllBuddyMemories())}
                onRemoveGrammarNote={(id) => setGrammarLibrary(removeGrammarLibraryItem(id))}
                onResetAnalytics={() => setLearningAnalytics(resetBuddyAnalytics())}
              />
              </div>
            </div>
          );
        })()}

        {/* 4. Slide-Over Conversation History Drawer */}
        <BuddyHistoryDrawer
          isOpen={isHistoryOpen}
          onClose={() => setIsHistoryOpen(false)}
          sessions={sessions}
          activeSessionId={activeSession?.id}
          onNewChat={() => handleNewChat()}
          onSelectSession={(sess) => {
            stopAllAudioAndCapture();
            setActiveSessionId(sess.id);
            setSelectedFeedbackMsgId(null);
            setPersonality(sess.personality);
            setMode(sess.mode);
            setIntensity(sess.intensity || 'gentle');
            setOrbState('idle');
            setIsHistoryOpen(false);
          }}
          onDeleteSession={handleDeleteSession}
          mode={mode}
          onChangeMode={(next) => {
            setMode(next);
            updateActiveSession(s => ({ ...s, mode: next }));
          }}
          personality={personality}
          onChangePersonality={(next) => {
            setPersonality(next);
            updateActiveSession(s => ({ ...s, personality: next }));
          }}
          intensity={intensity}
          onChangeIntensity={(next) => {
            setIntensity(next);
            updateActiveSession(s => ({ ...s, intensity: next }));
          }}
          explanationLangMode={explanationLangMode}
          onChangeExplanationLangMode={handleChangeExplanationLangMode}
        />
      </div>

      {/* Physical Microphone & Accuracy Self-Test Modal */}
      <MicDiagnosticModal
        isOpen={isMicDiagnosticOpen}
        onClose={() => setIsMicDiagnosticOpen(false)}
        selectedDeviceId={selectedMicDeviceId}
        onSelectDeviceId={(id) => {
          setSelectedMicDeviceId(id);
          try { localStorage.setItem('ielts_speaking_mic_device_id', id); } catch { }
        }}
        speechEngine={speechEngine}
        onSelectSpeechEngine={handleSelectEngine}
        recognitionLang={recognitionLang}
        onAccentChange={handleSelectAccent}
        apiKey={apiKey}
        selectedModel={selectedModel}
        showSinhala={showSinhala}
      />

      {/* Phase 5 — 14-State Living Orb Lab, 40-Scenario QA, Voice Latency Diagnostics & Immutable Audit Modal */}
      <BuddySystemModal
        isOpen={isSystemModalOpen}
        onClose={() => setIsSystemModalOpen(false)}
        initialTab={systemModalInitialTab}
        currentOrbState={orbState}
        onPreviewOrbState={(nextState) => {
          setOrbState(nextState);
          if (nextState !== 'idle' && nextState !== 'sleeping') {
            setTimeout(() => {
              setOrbState(curr => (curr === nextState ? 'idle' : curr));
            }, 4500);
          }
        }}
        sessions={sessions}
        analytics={learningAnalytics}
        memory={buddyMemory}
        savedVocab={savedVocab}
        grammarLibrary={grammarLibrary}
        turnTraces={turnTraces}
        perfRecords={perfRecords}
        onClearPerfRecords={() => setPerfRecords([])}
      />

      {/* Gemini API Settings Modal */}
      <ApiSettingsModal
        isOpen={isApiModalOpen}
        onClose={() => {
          setIsApiModalOpen(false);
          setApiKey(loadApiKey());
          setSelectedModel(loadModel());
        }}
        onKeyUpdated={(newKey, newModel) => {
          setApiKey(newKey);
          setSelectedModel(newModel);
          if (newKey.trim() && speechEngineRef.current !== 'gemini-cloud') {
            handleSelectEngine('gemini-cloud');
          }
        }}
      />
    </div>
  );
};
