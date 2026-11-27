import { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, Trash2, Send, Square } from 'lucide-react';

// Format seconds as M:SS, guarding against NaN/Infinity
export function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || isNaN(seconds) || seconds < 0) return '--:--';
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, '0')}`;
}

// Fix for WebM files that report Infinity duration: seek to end to force metadata load
async function fixWebmDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.src = url;
    audio.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);

    audio.addEventListener('loadedmetadata', () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        cleanup();
        resolve(audio.duration);
      } else {
        // Seek to very large time to force browser to calculate duration
        audio.currentTime = 1e9;
      }
    });

    audio.addEventListener('timeupdate', () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        cleanup();
        resolve(audio.duration);
      }
    });

    audio.addEventListener('error', () => { cleanup(); resolve(0); });
    // Fallback after 3s
    setTimeout(() => { cleanup(); resolve(0); }, 3000);
  });
}

// ─── Audio Player ─────────────────────────────────────────────────────────────
interface AudioPlayerProps {
  audioUrl: string;
  duration?: number | null;
  compact?: boolean;
}

export function AudioPlayer({ audioUrl, duration, compact = false }: AudioPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState<number>(
    duration && isFinite(duration) && duration > 0 ? duration : 0
  );
  const [speed, setSpeed] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speeds = [1, 1.5, 2];

  useEffect(() => {
    const audio = new Audio();
    // Prevent microphone activation — only set src, never connect to stream
    audio.preload = 'metadata';
    audio.src = audioUrl;
    audioRef.current = audio;

    const onMetadata = () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        setTotalDuration(audio.duration);
      }
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onEnded = () => { setPlaying(false); setCurrentTime(0); };

    audio.addEventListener('loadedmetadata', onMetadata);
    audio.addEventListener('durationchange', onMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onMetadata);
      audio.removeEventListener('durationchange', onMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.src = '';
    };
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.play().catch(() => {});
      setPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const t = parseFloat(e.target.value);
    setCurrentTime(t);
    if (audioRef.current) audioRef.current.currentTime = t;
  };

  const cycleSpeed = () => {
    const idx = speeds.indexOf(speed);
    setSpeed(speeds[(idx + 1) % speeds.length]);
  };

  const dur = totalDuration > 0 ? totalDuration : (duration && isFinite(duration) ? duration : 0);
  const progress = dur > 0 ? currentTime / dur : 0;

  if (compact) {
    return (
      <div className="flex items-center gap-2 min-w-[160px]">
        <button
          onClick={(e) => { e.stopPropagation(); togglePlay(); }}
          className="w-7 h-7 rounded-full bg-brand-violet/30 hover:bg-brand-violet/50 flex items-center justify-center flex-shrink-0 transition-all"
        >
          {playing ? <Pause size={12} className="text-white" /> : <Play size={12} className="text-white ml-0.5" />}
        </button>
        <div className="flex-1 min-w-0">
          <div className="relative h-1 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-brand-violet/70 rounded-full transition-all" style={{ width: `${progress * 100}%` }} />
            <input type="range" min={0} max={dur || 1} step={0.1} value={currentTime}
              onChange={handleSeek} className="absolute inset-0 w-full opacity-0 cursor-pointer" onClick={(e) => e.stopPropagation()} />
          </div>
          <div className="flex justify-between text-[9px] text-gray-500 mt-0.5">
            <span>{formatDuration(currentTime)}</span>
            <span>{dur > 0 ? formatDuration(dur) : '--:--'}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/[0.06]">
      <button
        onClick={togglePlay}
        className="w-10 h-10 rounded-full bg-brand-violet/20 hover:bg-brand-violet/40 flex items-center justify-center flex-shrink-0 transition-all"
      >
        {playing ? <Pause size={18} className="text-brand-violet" /> : <Play size={18} className="text-brand-violet ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="relative h-1.5 rounded-full bg-white/10 overflow-hidden mb-1 cursor-pointer">
          <div className="h-full bg-brand-violet rounded-full transition-all" style={{ width: `${progress * 100}%` }} />
          <input type="range" min={0} max={dur || 1} step={0.1} value={currentTime}
            onChange={handleSeek} className="absolute inset-0 w-full opacity-0 cursor-pointer" />
        </div>
        <div className="flex justify-between text-[11px] text-gray-500">
          <span>{formatDuration(currentTime)}</span>
          <span>{dur > 0 ? formatDuration(dur) : '--:--'}</span>
        </div>
      </div>
      <button onClick={cycleSpeed}
        className="text-[11px] font-bold w-8 h-6 rounded bg-white/[0.06] hover:bg-white/[0.1] text-gray-400 flex items-center justify-center flex-shrink-0 transition-all">
        {speed}x
      </button>
    </div>
  );
}

// ─── Recording state machine ──────────────────────────────────────────────────
type RecordPhase = 'idle' | 'requesting' | 'recording' | 'processing' | 'preview';

interface VoiceRecorderProps {
  onSend: (blob: Blob, duration: number) => void;
  onCancel: () => void;
  compact?: boolean;
}

export function VoiceRecorder({ onSend, onCancel, compact = false }: VoiceRecorderProps) {
  const [phase, setPhase] = useState<RecordPhase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [previewDuration, setPreviewDuration] = useState(0);
  const [level, setLevel] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [permError, setPermError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const animRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const acRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const elapsedRef = useRef(0);

  // Stop all mic tracks and close audio context
  const releaseMic = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (acRef.current && acRef.current.state !== 'closed') {
      acRef.current.close();
      acRef.current = null;
    }
    analyserRef.current = null;
    mediaRecorderRef.current = null;
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      releaseMic();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const startRecording = useCallback(async () => {
    // Don't allow multiple sessions
    if (phase !== 'idle') return;
    setPermError(null);
    setPhase('requesting');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000,
          channelCount: 1,
        }
      });
    } catch {
      setPhase('idle');
      setPermError('Нет доступа к микрофону. Разрешите доступ в настройках браузера.');
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];
    elapsedRef.current = 0;
    setElapsed(0);

    // AudioContext only for the visualizer analyser — recording uses the raw stream directly
    const ac = new AudioContext();
    acRef.current = ac;
    const src = ac.createMediaStreamSource(stream);

    // Analyser for visualizer (connected from raw source)
    const analyser = ac.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    analyserRef.current = analyser;

    // Record directly from the raw getUserMedia stream — no gain/compressor/destination chain.
    // The browser's built-in echoCancellation, noiseSuppression, and autoGainControl
    // (set in getUserMedia constraints above) already handle audio cleanup.
    // Adding a Web Audio processing chain caused hollow, muffled, overly loud audio.
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

    const mr = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 128000 } : { audioBitsPerSecond: 128000 });
    mediaRecorderRef.current = mr;

    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    mr.onstop = async () => {
      // Mic is already released by stopRecording() before onstop fires
      const recordedDuration = elapsedRef.current;
      const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
      setPhase('processing');

      // Fix webm duration metadata
      const actualDuration = await fixWebmDuration(blob);
      const finalDuration = actualDuration > 0 ? actualDuration : recordedDuration;

      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setAudioBlob(blob);
      setPreviewDuration(finalDuration);
      setPreviewTime(0);
      setPreviewPlaying(false);
      setPhase('preview');
    };

    mr.start(100);

    timerRef.current = setInterval(() => {
      elapsedRef.current += 1;
      setElapsed((e) => e + 1);
    }, 1000);

    const tick = () => {
      const analyser = analyserRef.current;
      if (!analyser) return;
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length;
      setLevel(avg / 128);
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);

    setPhase('recording');
  }, [phase]);

  const stopRecording = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
    // Stop mic tracks FIRST (before stopping recorder)
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (acRef.current && acRef.current.state !== 'closed') {
      acRef.current.close();
      acRef.current = null;
    }
    // Then stop recorder (triggers onstop → blob assembly)
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const handleCancel = useCallback(() => {
    releaseMic();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      // Suppress onstop by clearing chunks
      chunksRef.current = [];
      mediaRecorderRef.current.stop();
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = '';
      previewAudioRef.current = null;
    }
    if (previewUrl) { URL.revokeObjectURL(previewUrl); setPreviewUrl(null); }
    setAudioBlob(null);
    setPhase('idle');
    onCancel();
  }, [releaseMic, previewUrl, onCancel]);

  // Setup preview audio when preview URL is ready
  useEffect(() => {
    if (phase !== 'preview' || !previewUrl) return;

    // Clean up old instance
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = '';
    }

    const audio = new Audio();
    audio.preload = 'metadata';
    audio.src = previewUrl;
    previewAudioRef.current = audio;

    const onMeta = () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        setPreviewDuration(audio.duration);
      }
    };
    const onTime = () => setPreviewTime(audio.currentTime);
    const onEnded = () => { setPreviewPlaying(false); setPreviewTime(0); };

    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
    };
  }, [phase, previewUrl]);

  const togglePreview = () => {
    const a = previewAudioRef.current;
    if (!a) return;
    if (previewPlaying) {
      a.pause();
      setPreviewPlaying(false);
    } else {
      a.play().catch(() => {});
      setPreviewPlaying(true);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const t = parseFloat(e.target.value);
    setPreviewTime(t);
    if (previewAudioRef.current) previewAudioRef.current.currentTime = t;
  };

  const handleSend = () => {
    if (!audioBlob) return;
    onSend(audioBlob, previewDuration || elapsed);
  };

  const barCount = compact ? 16 : 24;

  // Idle: show start button
  if (phase === 'idle') {
    return (
      <div className={`flex items-center gap-3 ${compact ? 'py-2 px-2' : 'py-3 px-3'} bg-white/[0.04] border border-white/[0.08] rounded-xl`}>
        {permError && <p className="text-xs text-red-400 flex-1">{permError}</p>}
        {!permError && <p className="text-xs text-gray-500 flex-1">Нажмите, чтобы начать запись</p>}
        <button onClick={handleCancel} className="p-1.5 rounded-lg text-gray-500 hover:text-gray-300 transition-all flex-shrink-0">
          <Trash2 size={16} />
        </button>
        <button
          onClick={startRecording}
          className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 text-xs font-medium transition-all flex-shrink-0"
        >
          Запись
        </button>
      </div>
    );
  }

  // Requesting permission
  if (phase === 'requesting') {
    return (
      <div className={`flex items-center gap-3 ${compact ? 'py-2 px-2' : 'py-3 px-3'} bg-white/[0.04] border border-white/[0.08] rounded-xl`}>
        <p className="text-xs text-gray-400 flex-1">Запрос доступа к микрофону...</p>
      </div>
    );
  }

  // Processing (assembling blob + fixing duration)
  if (phase === 'processing') {
    return (
      <div className={`flex items-center gap-3 ${compact ? 'py-2 px-2' : 'py-3 px-3'} bg-white/[0.04] border border-white/[0.08] rounded-xl`}>
        <p className="text-xs text-gray-400 flex-1">Обработка записи...</p>
      </div>
    );
  }

  // Recording
  if (phase === 'recording') {
    return (
      <div className={`flex items-center gap-3 ${compact ? 'py-2 px-2' : 'py-3 px-3'} bg-red-500/[0.08] border border-red-500/20 rounded-xl`}>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
          <span className="text-sm text-red-400 font-medium tabular-nums flex-shrink-0">{formatDuration(elapsed)}</span>
          <div className="flex items-end gap-0.5 flex-1 overflow-hidden" style={{ height: 20 }}>
            {Array.from({ length: barCount }).map((_, i) => (
              <div
                key={i}
                className="flex-1 rounded-full bg-red-400/50 transition-all duration-75"
                style={{ height: `${Math.max(3, Math.abs(Math.sin(i * 0.8)) * level * 18 + 3)}px` }}
              />
            ))}
          </div>
        </div>
        <button onClick={handleCancel} className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-500/10 transition-all flex-shrink-0">
          <Trash2 size={16} />
        </button>
        <button onClick={stopRecording} className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-400 transition-all flex-shrink-0">
          <Square size={16} />
        </button>
      </div>
    );
  }

  // Preview
  const dur = previewDuration > 0 ? previewDuration : elapsed;
  const progress = dur > 0 ? previewTime / dur : 0;

  return (
    <div className={`flex items-center gap-3 ${compact ? 'py-2 px-2' : 'py-3 px-3'} bg-white/[0.04] border border-white/[0.08] rounded-xl`}>
      <button
        onClick={togglePreview}
        className="w-8 h-8 rounded-full bg-brand-violet/30 hover:bg-brand-violet/50 flex items-center justify-center flex-shrink-0 transition-all"
      >
        {previewPlaying ? <Pause size={14} className="text-white" /> : <Play size={14} className="text-white ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="relative h-1.5 rounded-full bg-white/10 overflow-hidden mb-1">
          <div className="h-full bg-brand-violet rounded-full transition-all" style={{ width: `${progress * 100}%` }} />
          <input type="range" min={0} max={dur || 1} step={0.1} value={previewTime}
            onChange={handleSeek} className="absolute inset-0 w-full opacity-0 cursor-pointer" />
        </div>
        <div className="flex justify-between text-[10px] text-gray-500">
          <span>{formatDuration(previewTime)}</span>
          <span>{formatDuration(dur)}</span>
        </div>
      </div>
      <button onClick={handleCancel} className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 transition-all flex-shrink-0">
        <Trash2 size={16} />
      </button>
      <button onClick={handleSend} className="p-1.5 rounded-lg bg-brand-violet/20 hover:bg-brand-violet/30 text-brand-violet transition-all flex-shrink-0">
        <Send size={16} />
      </button>
    </div>
  );
}
