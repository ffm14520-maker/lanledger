import { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Trash2, Upload, UserRound, Volume2, X } from 'lucide-react';
import type { SupportedLanguage } from '../types/ledger';
import {
  HUMAN_VOCAL_SLOTS,
  countCustomHumanVoices,
  type CustomHumanVoiceMap,
  type HumanVocalSlot,
} from '../utils/customHumanVoices';
import {
  getVoicePreviewGreeting,
  resolveVocalLanguage,
  type TamilVocalGender,
} from '../utils/tamilVocal';

interface PureHumanVocalModalProps {
  isOpen: boolean;
  selectedLanguage: SupportedLanguage;
  voiceGender: TamilVocalGender;
  customVoices: CustomHumanVoiceMap;
  isSpeaking: boolean;
  onSelectGender: (gender: TamilVocalGender) => void;
  onPreviewVocal: (text: string, gender: TamilVocalGender) => void;
  onSaveCustomClip: (slot: HumanVocalSlot, audioDataUrl: string) => void;
  onRemoveCustomClip: (slot: HumanVocalSlot) => void;
  onClose: () => void;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read audio file.'));
    };
    reader.onerror = () => reject(new Error('Could not read audio file.'));
    reader.readAsDataURL(blob);
  });
}

export function PureHumanVocalModal({
  isOpen,
  selectedLanguage,
  voiceGender,
  customVoices,
  isSpeaking,
  onSelectGender,
  onPreviewVocal,
  onSaveCustomClip,
  onRemoveCustomClip,
  onClose,
}: PureHumanVocalModalProps) {
  const [recordingSlot, setRecordingSlot] = useState<HumanVocalSlot | null>(null);
  const [playingSlot, setPlayingSlot] = useState<HumanVocalSlot | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      previewAudioRef.current?.pause();
      setRecordingSlot(null);
      setPlayingSlot(null);
      setStudioError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeVocalLang = resolveVocalLanguage(selectedLanguage);
  const customCount = countCustomHumanVoices(customVoices);

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const startRecording = async (slot: HumanVocalSlot) => {
    setStudioError(null);
    if (recordingSlot === slot) {
      stopRecording();
      return;
    }
    if (recordingSlot) {
      stopRecording();
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStudioError('Microphone recording is unavailable here. You can upload a human voice audio file instead.');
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
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setRecordingSlot(null);

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 300) {
          setStudioError('Recording was too short. Hold and speak your Tamil phrase clearly.');
          return;
        }
        if (blob.size > 650_000) {
          setStudioError('Recording is too long. Please keep each vocal clip under 8 seconds.');
          return;
        }
        try {
          const dataUrl = await blobToDataUrl(blob);
          onSaveCustomClip(slot, dataUrl);
        } catch {
          setStudioError('Could not save your vocal clip. Please try again.');
        }
      };

      recorder.start();
      setRecordingSlot(slot);
    } catch {
      setStudioError('Microphone access was blocked. Allow microphone permission or upload a WAV/MP3 clip.');
    }
  };

  const handleUploadFile = async (slot: HumanVocalSlot, file?: File | null) => {
    if (!file) return;
    setStudioError(null);
    if (!file.type.startsWith('audio/')) {
      setStudioError('Please select a valid audio file (WAV, MP3, M4A, or WebM).');
      return;
    }
    if (file.size > 850_000) {
      setStudioError('Audio file must be under 850 KB for fast local playback.');
      return;
    }
    try {
      const dataUrl = await blobToDataUrl(file);
      onSaveCustomClip(slot, dataUrl);
    } catch {
      setStudioError('Could not read the uploaded audio file.');
    }
  };

  const handlePlayCustomClip = (slot: HumanVocalSlot) => {
    const dataUrl = customVoices[slot];
    if (!dataUrl) return;
    previewAudioRef.current?.pause();
    const audio = new Audio(dataUrl);
    previewAudioRef.current = audio;
    setPlayingSlot(slot);
    audio.onended = () => setPlayingSlot(null);
    audio.onerror = () => setPlayingSlot(null);
    void audio.play().catch(() => setPlayingSlot(null));
  };

  const langLabel =
    activeVocalLang === 'ta'
      ? 'தமிழ் (Tamil)'
      : activeVocalLang === 'hi'
        ? 'हिन्दी (Hindi)'
        : activeVocalLang === 'te'
          ? 'తెలుగు (Telugu)'
          : 'Indian English';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pure-vocal-studio-title"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl border border-slate-200 shadow-xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <h2
              id="pure-vocal-studio-title"
              className="font-display text-lg font-bold text-slate-950"
            >
              Pure Human Vocal Studio
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Natural human Tamil vocal · No robotic browser AI voice
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vocal studio"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-5">
          {/* Section 1: Pure Natural Human Vocal Persona */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Active Voice · {langLabel}
              </p>
              <button
                type="button"
                disabled={isSpeaking}
                onClick={() =>
                  onPreviewVocal(
                    getVoicePreviewGreeting(activeVocalLang, voiceGender),
                    voiceGender,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors disabled:opacity-50"
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isSpeaking ? 'Speaking...' : 'Preview Pure Vocal'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onSelectGender('female')}
                aria-pressed={voiceGender === 'female'}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  voiceGender === 'female'
                    ? 'border-blue-700 bg-blue-50/70 text-slate-950'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <UserRound className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-bold">Human Female</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {activeVocalLang === 'ta'
                    ? 'தமிழ் பெண் குரல் (Warm Natural)'
                    : 'Warm natural female vocal'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onSelectGender('male')}
                aria-pressed={voiceGender === 'male'}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  voiceGender === 'male'
                    ? 'border-blue-700 bg-blue-50/70 text-slate-950'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <UserRound className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-bold">Human Male</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {activeVocalLang === 'ta'
                    ? 'தமிழ் ஆண் குரல் (Warm Baritone)'
                    : 'Warm natural male vocal'}
                </p>
              </button>
            </div>
          </section>

          {/* Section 2: 100% Real Human Tamil Voice Recordings */}
          <section className="flex flex-col gap-2.5 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-950">
                  My Real Human Tamil Voice
                </p>
                <p className="text-xs text-slate-500">
                  Record or upload your own real Tamil human voice clips (plays directly with zero AI synthesis)
                </p>
              </div>
              {customCount > 0 && (
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                  {customCount} active
                </span>
              )}
            </div>

            {studioError && (
              <p className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {studioError}
              </p>
            )}

            <div className="flex flex-col gap-2">
              {HUMAN_VOCAL_SLOTS.map((item) => {
                const hasClip = Boolean(customVoices[item.slot]);
                const isRec = recordingSlot === item.slot;
                const isPlay = playingSlot === item.slot;

                return (
                  <div
                    key={item.slot}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        {item.tamilTitle}{' '}
                        <span className="font-normal text-slate-500">· {item.title}</span>
                      </p>
                      <p className="text-xs text-slate-600 truncate mt-0.5">
                        “{item.suggestedScript}”
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void startRecording(item.slot)}
                        className={`min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-lg inline-flex items-center gap-1 transition-colors ${
                          isRec
                            ? 'bg-red-600 text-white hover:bg-red-700'
                            : 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        {isRec ? (
                          <>
                            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                            <span>{hasClip ? 'Redo' : 'Record'}</span>
                          </>
                        )}
                      </button>

                      <label
                        title={`Upload human voice audio for ${item.title}`}
                        className="min-h-[34px] px-2 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="sr-only">Upload {item.title} audio</span>
                        <input
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadFile(item.slot, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {hasClip && (
                        <>
                          <button
                            type="button"
                            onClick={() => handlePlayCustomClip(item.slot)}
                            aria-label={`Play recorded ${item.title} voice`}
                            className={`min-h-[34px] px-2 py-1 rounded-lg border transition-colors ${
                              isPlay
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveCustomClip(item.slot)}
                            aria-label={`Remove recorded ${item.title} voice`}
                            className="min-h-[34px] px-2 py-1 text-slate-500 hover:text-red-600 bg-white border border-slate-200 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
