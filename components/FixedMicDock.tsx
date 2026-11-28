import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Loader2, Mic, Square } from 'lucide-react';
import { VOICE_PROMPT_SAMPLES } from '../data/seedData';
import type { SupportedLanguage } from '../types/ledger';
import { convertAudioBlobToWavBase64 } from '../utils/audioWav';

export interface FixedMicDockHandle {
  triggerMic: () => void;
}

interface FixedMicDockProps {
  selectedLanguage: SupportedLanguage;
  isProcessing: boolean;
  onSubmitTextCommand: (text: string) => void;
  onSubmitAudioCommand: (audioBase64: string, mimeType: string, browserTranscript?: string) => void;
  onMicError: (message: string) => void;
  onClearError: () => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const MAX_RECORDING_SECONDS = 15;

function getSpeechLocale(lang: SupportedLanguage): string {
  switch (lang) {
    case 'hi':
      return 'hi-IN';
    case 'te':
      return 'te-IN';
    case 'kn':
      return 'kn-IN';
    case 'en':
      return 'en-IN';
    case 'ta':
    case 'auto':
    default:
      return 'ta-IN';
  }
}

function getInputPlaceholder(lang: SupportedLanguage): string {
  switch (lang) {
    case 'ta':
      return 'தமிழ்-ல பேசுங்க: "ரமேஷ் 500 ரூபாய் அரிசி கடன் போடுங்க"';
    case 'hi':
      return 'बोलें या लिखें: "Ramesh 500 rupay chawal udhaar likh do"';
    case 'te':
      return 'చెప్పండి: "Ramesh 500 roopayalu biyyam appu raayi"';
    case 'en':
      return 'Speak or type: "Ramesh bought 500 rupees of rice on credit"';
    default:
      return 'தமிழ் / Tanglish / English: "Ramesh 500 rooba arisi kadan podu"';
  }
}

export const FixedMicDock = forwardRef<FixedMicDockHandle, FixedMicDockProps>(
  function FixedMicDock(
    {
      selectedLanguage,
      isProcessing,
      onSubmitTextCommand,
      onSubmitAudioCommand,
      onMicError,
      onClearError,
    },
    ref,
  ) {
    const [isRecording, setIsRecording] = useState(false);
    const [recordingSeconds, setRecordingSeconds] = useState(0);
    const [voiceDetected, setVoiceDetected] = useState(false);
    const [liveTranscript, setLiveTranscript] = useState('');
    const [micLevels, setMicLevels] = useState<number[]>([0.25, 0.4, 0.6, 0.4, 0.25]);
    const [commandInput, setCommandInput] = useState('');
    const [samplesOpen, setSamplesOpen] = useState(false);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
    const liveTranscriptRef = useRef('');
    const chunksRef = useRef<Blob[]>([]);
    const streamRef = useRef<MediaStream | null>(null);
    const audioCtxRef = useRef<AudioContext | null>(null);
    const rafRef = useRef<number | null>(null);

    const cleanupAudioVisuals = useCallback(() => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // Ignore already stopped recognition
        }
        speechRecRef.current = null;
      }
    }, []);

    const stopRecording = useCallback(() => {
      cleanupAudioVisuals();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.requestData();
        } catch {
          // Ignore unsupported requestData
        }
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
    }, [cleanupAudioVisuals]);

    useEffect(() => {
      if (!isRecording) {
        setRecordingSeconds(0);
        return;
      }
      const timer = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
      return () => window.clearInterval(timer);
    }, [isRecording]);

    useEffect(() => {
      if (isRecording && recordingSeconds >= MAX_RECORDING_SECONDS) {
        stopRecording();
      }
    }, [isRecording, recordingSeconds, stopRecording]);

    useEffect(() => {
      return () => {
        cleanupAudioVisuals();
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
        }
      };
    }, [cleanupAudioVisuals]);

    const startLevelMeter = (stream: MediaStream) => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        audioCtxRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        let lastUpdate = 0;
        const sample = (ts: number) => {
          if (ts - lastUpdate > 80) {
            analyser.getByteFrequencyData(data);
            let peak = 0;
            const buckets = [2, 6, 11, 17, 24].map((bin) => {
              const normalized = (data[bin] || 0) / 255;
              if (normalized > peak) peak = normalized;
              return Math.max(0.2, Math.min(1, normalized * 1.7 + 0.16));
            });
            setMicLevels(buckets);
            if (peak > 0.08) setVoiceDetected(true);
            lastUpdate = ts;
          }
          rafRef.current = window.requestAnimationFrame(sample);
        };
        rafRef.current = window.requestAnimationFrame(sample);
      } catch {
        // Fallback silently
      }
    };

    const startLiveSpeechPreview = () => {
      try {
        const w = window as unknown as {
          SpeechRecognition?: SpeechRecognitionCtor;
          webkitSpeechRecognition?: SpeechRecognitionCtor;
        };
        const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
        if (!Ctor) return;

        const rec = new Ctor();
        rec.lang = getSpeechLocale(selectedLanguage);
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          const parts: string[] = [];
          for (let i = 0; i < event.results.length; i += 1) {
            const phrase = event.results[i]?.[0]?.transcript?.trim();
            if (phrase) parts.push(phrase);
          }
          const combined = parts.join(' ').trim();
          if (combined) {
            liveTranscriptRef.current = combined;
            setLiveTranscript(combined);
            setVoiceDetected(true);
          }
        };
        rec.onerror = () => {
          // Silently rely on 16kHz WAV Gemini transcription
        };
        rec.start();
        speechRecRef.current = rec;
      } catch {
        // Silently rely on 16kHz WAV Gemini transcription
      }
    };

    const startRecording = async () => {
      setVoiceDetected(false);
      setLiveTranscript('');
      liveTranscriptRef.current = '';
      setSamplesOpen(false);
      onClearError();

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        onMicError(
          'Microphone capture is unavailable in this browser. Type your Tamil command or pick a 1-tap sample below.',
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        const preferredTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg;codecs=opus',
        ];
        const supportedMime = preferredTypes.find(
          (type) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type),
        );

        const recorder = supportedMime
          ? new MediaRecorder(stream, { mimeType: supportedMime })
          : new MediaRecorder(stream);

        mediaRecorderRef.current = recorder;
        chunksRef.current = [];

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
          const capturedHint = liveTranscriptRef.current.trim();
          setLiveTranscript('');
          liveTranscriptRef.current = '';

          const rawMime = recorder.mimeType || supportedMime || 'audio/webm';
          const audioBlob = new Blob(chunksRef.current, { type: rawMime });

          if (audioBlob.size < 300) {
            onMicError(
              selectedLanguage === 'ta'
                ? 'குரல் பதிவு மிகவும் குறைவாக உள்ளது. மைக்கை அழுத்தி தெளிவாகப் பேசி நிறுத்துங்கள்.'
                : 'Recording was too short. Tap the mic, speak your transaction clearly, then tap stop.',
            );
            return;
          }

          try {
            const { audioBase64, mimeType } = await convertAudioBlobToWavBase64(audioBlob);
            onSubmitAudioCommand(audioBase64, mimeType, capturedHint || undefined);
          } catch {
            onMicError('Could not process the recorded audio clip. Please try again.');
          }
        };

        recorder.start(250);
        setIsRecording(true);
        startLevelMeter(stream);
        startLiveSpeechPreview();
      } catch {
        onMicError(
          'Microphone access was blocked by browser permissions. Allow microphone access or type a Tamil voice command below.',
        );
      }
    };

    const handleToggleMic = () => {
      if (isProcessing) return;
      if (isRecording) {
        stopRecording();
      } else {
        void startRecording();
      }
    };

    useImperativeHandle(ref, () => ({
      triggerMic: handleToggleMic,
    }));

    const handleFormSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const cleaned = commandInput.trim();
      if (!cleaned || isProcessing) return;
      setSamplesOpen(false);
      onClearError();
      onSubmitTextCommand(cleaned);
      setCommandInput('');
    };

    const isTamil = selectedLanguage === 'ta';
    const inputPlaceholder = isRecording
      ? liveTranscript
        ? `“${liveTranscript}”`
        : voiceDetected
          ? isTamil
            ? `கேட்கிறேன்… 0:${String(recordingSeconds).padStart(2, '0')} (நிறுத்த தட்டவும்)`
            : `Hearing you… 0:${String(recordingSeconds).padStart(2, '0')} (Tap stop)`
          : isTamil
            ? `தமிழ்-ல பேசுங்க… 0:${String(recordingSeconds).padStart(2, '0')}`
            : `Listening… 0:${String(recordingSeconds).padStart(2, '0')}`
      : isProcessing
        ? isTamil
          ? 'தமிழ் குரல் கட்டளையைப் புரிந்துகொள்கிறேன்…'
          : 'Understanding speech…'
        : getInputPlaceholder(selectedLanguage);

    return (
      <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
        {/* Optional collapsible 1-tap Tamil & multilingual sample phrases drawer */}
        {samplesOpen && (
          <div className="max-w-3xl mx-auto px-3 sm:px-6 mb-2 pointer-events-auto">
            <div className="bg-white border border-slate-300 rounded-2xl shadow-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">
                  {isTamil
                    ? 'தமிழ் & இந்திய மொழி குரல் கட்டளைகள் (1-tap test)'
                    : 'Test Tamil & Multilingual Voice Commands (1-tap)'}
                </p>
                <button
                  type="button"
                  onClick={() => setSamplesOpen(false)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Close
                </button>
              </div>
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {VOICE_PROMPT_SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={isProcessing}
                    onClick={() => {
                      setSamplesOpen(false);
                      onClearError();
                      onSubmitTextCommand(sample.utterance);
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        &ldquo;{sample.utterance}&rdquo;
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {sample.languageLabel} · {sample.intentTag} — {sample.translation}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Fixed bottom bar with prominent microphone button */}
        <div className="bg-white/95 backdrop-blur-md border-t-2 border-slate-200 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.18)] pointer-events-auto">
          <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center gap-3 sm:gap-4">
            {/* Voice text fallback / quick test input */}
            <form
              onSubmit={handleFormSubmit}
              className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2"
            >
              <label htmlFor="voice-command-input" className="sr-only">
                Speak or type a voice command in Tamil, Hindi, Telugu, or English
              </label>
              <input
                id="voice-command-input"
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                disabled={isProcessing || isRecording}
                placeholder={inputPlaceholder}
                className="flex-1 min-w-0 min-h-[46px] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 bg-slate-100 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
              />
              {commandInput.trim() ? (
                <button
                  type="submit"
                  disabled={isProcessing}
                  aria-label="Run voice command"
                  className="min-h-[46px] px-3.5 sm:px-4 py-2 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>Run</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSamplesOpen((v) => !v)}
                  aria-expanded={samplesOpen}
                  aria-label="Toggle sample voice commands"
                  className="min-h-[46px] px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                >
                  <span className="hidden sm:inline">{isTamil ? 'மாதிரி' : 'Samples'}</span>
                  {samplesOpen ? (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </form>

            {/* Live recording wave indicator */}
            {isRecording && (
              <div className="hidden sm:flex items-center gap-1 h-7 px-2" aria-hidden="true">
                {micLevels.map((level, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 h-full bg-red-600 rounded-full transition-transform duration-100"
                    style={{ transform: `scaleY(${level})` }}
                  />
                ))}
              </div>
            )}

            {/* Single large fixed bottom Microphone button */}
            <button
              type="button"
              data-testid="fixed-mic-button"
              onClick={handleToggleMic}
              disabled={isProcessing}
              aria-label={
                isRecording
                  ? 'Stop recording and process voice command'
                  : 'Tap microphone to speak a Tamil transaction or balance query'
              }
              className={`relative -mt-6 sm:-mt-5 w-16 h-16 sm:w-[68px] sm:h-[68px] rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-700/35 disabled:opacity-60 border-4 border-white ${
                isRecording
                  ? 'bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/30'
                  : 'bg-blue-700 hover:bg-blue-800 text-white shadow-lg shadow-blue-700/30'
              }`}
            >
              {isProcessing ? (
                <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
              ) : isRecording ? (
                <Square className="w-6 h-6 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="w-7 h-7" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    );
  },
);
