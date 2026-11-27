import { useState, useEffect, useCallback, useRef, type ChangeEvent } from 'react';
import {
  ArrowLeft, Send, Loader2, MessageCircle, Link2, Reply, X, ImagePlus,
  Smile, Mic, MicOff, Play, Pause, Square, Trash2, CheckCheck, Check, Clock,
  MoreVertical, Ban, ShieldOff, AlertTriangle, Phone
} from 'lucide-react';
import type { Message, MessageReaction, Post, Profile, Story } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  getMessages, sendMessage, sendFirstMessage, getPostById,
  getProfileByUsername, toggleReaction, uploadChatImage, uploadVoiceMessage,
  getUserPresence, markMessagesDeliveredBatch,
  blockUser, unblockUser, isUserBlocked, deleteConversation, clearCallSignals,
} from '@/lib/api';
import { validateImageFile } from '@/lib/image';
import { formatHHMM, formatLastSeen, isOnline } from '@/lib/format';
import { Avatar, Spinner, Badges } from '@/components/ui';
import { CallOverlay, useIncomingCall } from '@/components/CallOverlay';
import { supabase } from '@/lib/supabase';

interface ChatPageProps {
  conversationId?: string;
  recipientUsername?: string;
  navigate: (path: string) => void;
}

interface MessageGroup {
  senderId: string;
  sender: Profile | null;
  messages: Message[];
  date: string;
}

const REACTION_EMOJIS = ['❤️', '😂', '👍', '😮', '😢', '🔥'];

const BG_COLORS = ['#1C1C22', '#1a1a2e', '#0d2137', '#1a2e1a', '#2e1a1a', '#2e2a0d', '#1a1a1a'];

function ChatPhotoGallery({ images, onPhotoClick }: { images: string[]; onPhotoClick: (index: number) => void }) {
  if (images.length === 1) {
    return (
      <button onClick={() => onPhotoClick(0)} className="block">
        <img src={images[0]} alt="" className="max-w-[240px] max-h-[300px] object-cover rounded-xl" loading="lazy" />
      </button>
    );
  }
  const visible = images.slice(0, 4);
  const remaining = images.length - 4;
  return (
    <div className="grid gap-0.5 rounded-xl overflow-hidden" style={{ gridTemplateColumns: images.length === 2 ? 'repeat(2, 120px)' : 'repeat(2, 120px)', maxWidth: '244px' }}>
      {visible.map((src, i) => (
        <button key={i} onClick={() => onPhotoClick(i)} className="relative aspect-square overflow-hidden">
          <img src={src} alt="" className="w-full h-full object-cover" loading="lazy" />
          {i === 3 && remaining > 0 && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <span className="text-white text-lg font-bold">+{remaining}</span>
            </div>
          )}
        </button>
      ))}
    </div>
  );
}

function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || isNaN(seconds) || seconds < 0) return '--:--';
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, '0')}`;
}

async function fixWebmDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.src = url;
    audio.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    audio.addEventListener('loadedmetadata', () => {
      if (isFinite(audio.duration) && audio.duration > 0) { cleanup(); resolve(audio.duration); }
      else { audio.currentTime = 1e9; }
    });
    audio.addEventListener('timeupdate', () => {
      if (isFinite(audio.duration) && audio.duration > 0) { cleanup(); resolve(audio.duration); }
    });
    audio.addEventListener('error', () => { cleanup(); resolve(0); });
    setTimeout(() => { cleanup(); resolve(0); }, 3000);
  });
}

function groupMessages(messages: Message[]): Array<{ date: string; groups: MessageGroup[] }> {
  const byDate: Record<string, MessageGroup[]> = {};
  const dateOrder: string[] = [];

  for (const msg of messages) {
    const date = new Date(msg.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    if (!byDate[date]) { byDate[date] = []; dateOrder.push(date); }
    const groups = byDate[date];
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.senderId === msg.sender_id) {
      lastGroup.messages.push(msg);
    } else {
      groups.push({ senderId: msg.sender_id, sender: msg.sender ?? null, messages: [msg], date });
    }
  }

  return dateOrder.map((date) => ({ date, groups: byDate[date] }));
}

function aggregateReactions(reactions: MessageReaction[]) {
  const map = new Map<string, { emoji: string; count: number; userIds: string[] }>();
  for (const r of reactions) {
    const existing = map.get(r.emoji);
    if (existing) { existing.count++; existing.userIds.push(r.user_id); }
    else { map.set(r.emoji, { emoji: r.emoji, count: 1, userIds: [r.user_id] }); }
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

// ─── Voice Player ────────────────────────────────────────────────────────────
function VoicePlayer({ audioUrl, duration, isMine }: { audioUrl: string; duration?: number | null; isMine: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState<number>(duration && isFinite(duration) && duration > 0 ? duration : 0);
  const [speed, setSpeed] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speeds = [1, 1.5, 2];

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.src = audioUrl;
    audioRef.current = audio;
    const onMeta = () => {
      if (isFinite(audio.duration) && audio.duration > 0) setTotalDuration(audio.duration);
    };
    const onTime = () => setCurrentTime(audio.currentTime);
    const onEnded = () => { setPlaying(false); setCurrentTime(0); };
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('timeupdate', onTime);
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
    if (playing) { audio.pause(); setPlaying(false); }
    else { audio.play(); setPlaying(true); }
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

  const progress = totalDuration > 0 ? currentTime / totalDuration : 0;

  return (
    <div className={`flex items-center gap-2.5 min-w-[200px] max-w-[280px] ${isMine ? 'text-white/90' : 'text-gray-200'}`}>
      <button
        onClick={togglePlay}
        className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
          isMine ? 'bg-white/20 hover:bg-white/30' : 'bg-brand-violet/30 hover:bg-brand-violet/50'
        }`}
      >
        {playing ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="relative h-1.5 rounded-full overflow-hidden mb-1 cursor-pointer"
          style={{ background: isMine ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)' }}>
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${progress * 100}%`, background: isMine ? 'rgba(255,255,255,0.8)' : '#7C3AED' }}
          />
          <input
            type="range" min={0} max={totalDuration || 1} step={0.1}
            value={currentTime} onChange={handleSeek}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>
        <div className="flex items-center justify-between text-[10px] opacity-60">
          <span>{formatDuration(currentTime)}</span>
          <span>{totalDuration > 0 ? formatDuration(totalDuration) : '--:--'}</span>
        </div>
      </div>
      <button
        onClick={cycleSpeed}
        className={`text-[11px] font-bold w-8 h-6 rounded flex items-center justify-center flex-shrink-0 transition-all ${
          isMine ? 'bg-white/20 hover:bg-white/30' : 'bg-white/[0.08] hover:bg-white/[0.15]'
        }`}
      >
        {speed}x
      </button>
    </div>
  );
}

// ─── Voice Recorder ──────────────────────────────────────────────────────────
interface VoiceRecorderProps {
  onSend: (blob: Blob, duration: number) => void;
  onCancel: () => void;
}

function VoiceRecorder({ onSend, onCancel }: VoiceRecorderProps) {
  type RecPhase = 'idle' | 'requesting' | 'recording' | 'processing' | 'preview';
  const [phase, setPhase] = useState<RecPhase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [previewDuration, setPreviewDuration] = useState(0);
  const [level, setLevel] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const acRef = useRef<AudioContext | null>(null);

  const elapsedRef = useRef(0);

  const releaseMic = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    if (acRef.current && acRef.current.state !== 'closed') { acRef.current.close(); acRef.current = null; }
    analyserRef.current = null;
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      releaseMic();
      if (previewAudioRef.current) { previewAudioRef.current.pause(); previewAudioRef.current.src = ''; }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const startRecording = useCallback(async () => {
    if (phase !== 'idle') return;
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
    const analyser = ac.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    analyserRef.current = analyser;

    // Record directly from the raw getUserMedia stream — no gain/compressor/destination chain.
    // The browser's built-in echoCancellation, noiseSuppression, and autoGainControl
    // (set in getUserMedia constraints above) already handle audio cleanup.
    // Adding a Web Audio processing chain caused hollow, muffled, overly loud audio.
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
    const mr = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 128000 } : { audioBitsPerSecond: 128000 });
    mediaRecorderRef.current = mr;
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.onstop = async () => {
      const rec = elapsedRef.current;
      const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
      setPhase('processing');
      const actualDur = await fixWebmDuration(blob);
      const finalDur = actualDur > 0 ? actualDur : rec;
      const url = URL.createObjectURL(blob);
      setAudioBlob(blob);
      setPreviewDuration(finalDur);
      if (previewAudioRef.current) { previewAudioRef.current.pause(); previewAudioRef.current.src = ''; }
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.src = url;
      previewAudioRef.current = audio;
      audio.addEventListener('loadedmetadata', () => {
        if (isFinite(audio.duration) && audio.duration > 0) setPreviewDuration(audio.duration);
      });
      audio.addEventListener('durationchange', () => {
        if (isFinite(audio.duration) && audio.duration > 0) setPreviewDuration(audio.duration);
      });
      audio.addEventListener('timeupdate', () => setPreviewTime(audio.currentTime));
      audio.addEventListener('ended', () => { setPreviewPlaying(false); setPreviewTime(0); });
      setPhase('preview');
    };
    mr.start(100);
    timerRef.current = setInterval(() => { elapsedRef.current += 1; setElapsed((e) => e + 1); }, 1000);
    const tick = () => {
      const a = analyserRef.current;
      if (!a) return;
      const data = new Uint8Array(a.frequencyBinCount);
      a.getByteFrequencyData(data);
      setLevel(data.reduce((s, b) => s + b, 0) / data.length / 128);
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
    setPhase('recording');
  }, [phase]);

  const stopRecording = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    if (acRef.current && acRef.current.state !== 'closed') { acRef.current.close(); acRef.current = null; }
    if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop();
  }, []);

  const togglePreview = useCallback(() => {
    const a = previewAudioRef.current;
    if (!a) return;
    if (previewPlaying) { a.pause(); setPreviewPlaying(false); }
    else { a.play().catch(() => {}); setPreviewPlaying(true); }
  }, [previewPlaying]);

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const t = parseFloat(e.target.value);
    setPreviewTime(t);
    if (previewAudioRef.current) previewAudioRef.current.currentTime = t;
  };

  const handleSend = () => {
    if (audioBlob) onSend(audioBlob, previewDuration || elapsed);
  };

  const handleCancelVoice = useCallback(() => {
    releaseMic();
    if (mediaRecorderRef.current?.state === 'recording') {
      chunksRef.current = [];
      mediaRecorderRef.current.stop();
    }
    if (previewAudioRef.current) { previewAudioRef.current.pause(); previewAudioRef.current.src = ''; previewAudioRef.current = null; }
    setAudioBlob(null);
    setPhase('idle');
    onCancel();
  }, [releaseMic, onCancel]);

  if (phase === 'idle' || phase === 'requesting' || phase === 'processing') {
    return (
      <div className="flex items-center gap-3 px-3 py-3 bg-white/[0.04] border-t border-white/[0.06]">
        {phase === 'idle' && <p className="text-xs text-gray-400 flex-1">Нажмите «Запись», чтобы начать</p>}
        {phase === 'requesting' && <p className="text-xs text-gray-400 flex-1">Запрос микрофона...</p>}
        {phase === 'processing' && <p className="text-xs text-gray-400 flex-1">Обработка...</p>}
        {phase === 'idle' && (
          <>
            <button onClick={handleCancelVoice} className="p-2 rounded-xl text-gray-400 hover:bg-white/[0.06] transition-all"><Trash2 size={18} /></button>
            <button onClick={startRecording} className="btn-primary !px-3 !py-2 text-xs">Запись</button>
          </>
        )}
      </div>
    );
  }

  if (phase === 'recording') {
    return (
      <div className="flex items-center gap-3 px-3 py-3 bg-red-500/10 border-t border-red-500/20">
        <div className="flex items-center gap-2 flex-1">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-sm text-red-400 font-medium">{formatDuration(elapsed)}</span>
          <div className="flex-1 flex items-center gap-0.5 h-6 overflow-hidden">
            {Array.from({ length: 24 }).map((_, i) => (
              <div
                key={i}
                className="w-1 rounded-full bg-red-400/60 transition-all duration-75"
                style={{ height: `${Math.max(4, Math.abs(Math.sin(i * 0.8)) * level * 24 + 4)}px` }}
              />
            ))}
          </div>
        </div>
        <button onClick={handleCancelVoice} className="p-2 rounded-xl text-gray-400 hover:bg-white/[0.06] hover:text-gray-200 transition-all">
          <Trash2 size={18} />
        </button>
        <button onClick={stopRecording} className="p-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 transition-all">
          <Square size={18} />
        </button>
      </div>
    );
  }

  const prevDur = previewDuration > 0 ? previewDuration : elapsed;
  return (
    <div className="flex items-center gap-3 px-3 py-3 bg-white/[0.04] border-t border-white/[0.06]">
      <button
        onClick={togglePreview}
        className="w-9 h-9 rounded-full bg-brand-violet/30 hover:bg-brand-violet/50 flex items-center justify-center flex-shrink-0 transition-all"
      >
        {previewPlaying ? <Pause size={16} className="text-white" /> : <Play size={16} className="text-white ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="relative h-1.5 rounded-full overflow-hidden mb-1 bg-white/10 cursor-pointer">
          <div
            className="h-full rounded-full bg-brand-violet transition-all"
            style={{ width: `${prevDur > 0 ? (previewTime / prevDur) * 100 : 0}%` }}
          />
          <input
            type="range" min={0} max={prevDur || 1} step={0.1}
            value={previewTime} onChange={handleSeek}
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-gray-500">
          <span>{formatDuration(previewTime)}</span>
          <span>{formatDuration(prevDur)}</span>
        </div>
      </div>
      <button onClick={handleCancelVoice} className="p-2 rounded-xl text-gray-400 hover:bg-white/[0.06] transition-all">
        <Trash2 size={18} />
      </button>
      <button onClick={handleSend} className="btn-primary !px-3 !py-2">
        <Send size={16} />
      </button>
    </div>
  );
}

// ─── Main ChatPage ────────────────────────────────────────────────────────────
export function ChatPage({ conversationId, recipientUsername, navigate }: ChatPageProps) {
  const { user, profile } = useAuth();
  const { t } = useI18n();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sharedPosts, setSharedPosts] = useState<Record<string, Post | null>>({});
  const [recipient, setRecipient] = useState<Profile | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(conversationId ?? null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [photoViewer, setPhotoViewer] = useState<string | null>(null);
  const [photoViewerImages, setPhotoViewerImages] = useState<string[] | null>(null);
  const [showReactionPicker, setShowReactionPicker] = useState<string | null>(null);
  const [voiceMode, setVoiceMode] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [recipientLastSeen, setRecipientLastSeen] = useState<string | null>(null);
  const [recipientOnline, setRecipientOnline] = useState(false);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showUnblockConfirm, setShowUnblockConfirm] = useState(false);
  const [chatMenuError, setChatMenuError] = useState<string | null>(null);
  const [callOpen, setCallOpen] = useState(false);
  const incomingSignal = useIncomingCall(activeConversationId);
  const [incomingCall, setIncomingCall] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const blockedCheckRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isNewChat = !conversationId && !!recipientUsername;

  const loadRecipient = useCallback(async () => {
    if (!recipientUsername) return;
    const p = await getProfileByUsername(recipientUsername);
    setRecipient(p);
    setLoading(false);
  }, [recipientUsername]);

  const loadMessages = useCallback(async () => {
    if (!conversationId) return;
    const msgs = await getMessages(conversationId);
    setMessages(msgs);
    setLoading(false);
    const postIds = [...new Set(msgs.map((m) => m.shared_post_id).filter(Boolean))] as string[];
    if (postIds.length > 0) {
      const entries = await Promise.all(postIds.map(async (id) => [id, await getPostById(id, user?.id)] as [string, Post | null]));
      setSharedPosts((prev) => { const next = { ...prev }; for (const [id, post] of entries) next[id] = post; return next; });
    }
  }, [conversationId, user]);

  // Scroll-to-bottom logic
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAtBottom(distFromBottom < 80);
  }, []);

  // Realtime subscription
  useEffect(() => {
    if (isNewChat) { loadRecipient(); return; }
    if (!conversationId) return;
    loadMessages();

    const channel = supabase.channel(`chat:${conversationId}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      }, async (payload) => {
        const newMsg = payload.new as Record<string, unknown>;
        const msgId = newMsg.id as string;
        const senderId = newMsg.sender_id as string;

        const [{ data: reactions }, { data: senderProfile }] = await Promise.all([
          supabase.from('message_reactions').select('message_id, user_id, emoji, created_at').eq('message_id', msgId),
          supabase.from('profiles').select('id, username, display_name, avatar_url, frame_style, badges').eq('id', senderId).maybeSingle(),
        ]);

        let replyToData: Message | null = null;
        const replyToId = newMsg.reply_to_id as string | null;
        if (replyToId) {
          const { data: replyMsg } = await supabase.from('messages').select('id, content, sender_id, image_url, audio_url, audio_duration, sender:profiles!messages_sender_id_fkey(id, username, display_name, avatar_url, frame_style, badges)').eq('id', replyToId).maybeSingle();
          if (replyMsg) replyToData = replyMsg as unknown as Message;
        }

        const fullMsg: Message = {
          id: msgId,
          conversation_id: newMsg.conversation_id as string,
          sender_id: senderId,
          content: newMsg.content as string,
          read: newMsg.read as boolean,
          created_at: newMsg.created_at as string,
          shared_post_id: (newMsg.shared_post_id as string | null) ?? null,
          reply_to_id: replyToId,
          image_url: (newMsg.image_url as string | null) ?? null,
          image_urls: (newMsg.image_urls as string[] | null) ?? null,
          audio_url: (newMsg.audio_url as string | null) ?? null,
          audio_duration: (newMsg.audio_duration as number | null) ?? null,
          delivered_at: (newMsg.delivered_at as string | null) ?? null,
          story_reply_to_id: (newMsg.story_reply_to_id as string | null) ?? null,
          story_reply: (newMsg.story_reply as Story | null) ?? null,
          sender: (senderProfile as Profile) ?? undefined,
          reply_to: replyToData,
          reactions: (reactions as MessageReaction[]) ?? [],
        };

        setMessages((prev) => {
          if (prev.some((m) => m.id === msgId)) return prev;
          return [...prev, fullMsg];
        });
      })
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'message_reactions',
      }, async (payload) => {
        const reactionMsgId =
          ((payload.new as Record<string, unknown>)?.message_id as string | undefined) ||
          ((payload.old as Record<string, unknown>)?.message_id as string | undefined);
        if (!reactionMsgId) return;
        const { data: freshReactions } = await supabase.from('message_reactions').select('message_id, user_id, emoji, created_at').eq('message_id', reactionMsgId);
        setMessages((prev) => prev.map((m) => m.id === reactionMsgId ? { ...m, reactions: (freshReactions as MessageReaction[]) ?? [] } : m));
      })
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      }, (payload) => {
        const updated = payload.new as Record<string, unknown>;
        const msgId = updated.id as string;
        const deliveredAt = (updated.delivered_at as string | null) ?? null;
        const read = (updated.read as boolean) ?? false;
        setMessages((prev) => prev.map((m) =>
          m.id === msgId ? { ...m, delivered_at: deliveredAt, read } : m
        ));
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [conversationId, isNewChat, loadRecipient, loadMessages]);

  // Scroll to bottom when new messages arrive (only if already at bottom)
  useEffect(() => {
    if (atBottom) scrollToBottom('smooth');
  }, [messages, atBottom, scrollToBottom]);

  // Initial scroll
  useEffect(() => {
    if (!loading) setTimeout(() => scrollToBottom('instant'), 50);
  }, [loading, scrollToBottom]);

  // Close reaction picker on outside click
  useEffect(() => {
    if (!showReactionPicker) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-reaction-picker]')) setShowReactionPicker(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showReactionPicker]);

  const scrollToMessage = useCallback((msgId: string) => {
    const el = messageRefs.current[msgId];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.style.transition = 'background 0.3s';
    el.style.background = 'rgba(124, 58, 237, 0.15)';
    setTimeout(() => { el.style.background = ''; }, 1500);
  }, []);

  const MAX_CHAT_PHOTOS = 10;

  const handleImageSelect = (files: FileList) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;
    setImageError(null);
    const remaining = MAX_CHAT_PHOTOS - selectedImages.length;
    if (remaining <= 0) {
      setImageError(`Максимум ${MAX_CHAT_PHOTOS} фото`);
      return;
    }
    const toAdd = arr.slice(0, remaining);
    const validFiles: File[] = [];
    const validPreviews: string[] = [];
    for (const file of toAdd) {
      const err = validateImageFile(file, t);
      if (err) { setImageError(err); continue; }
      validFiles.push(file);
      const reader = new FileReader();
      reader.onload = (e) => {
        validPreviews.push(e.target?.result as string);
        if (validPreviews.length === validFiles.length) {
          setSelectedImages((prev) => [...prev, ...validFiles]);
          setImagePreviews((prev) => [...prev, ...validPreviews]);
        }
      };
      reader.readAsDataURL(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeImage = (index: number) => {
    setSelectedImages((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const cancelImages = () => {
    setSelectedImages([]);
    setImagePreviews([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const doSend = async (opts: { content?: string; imageUrl?: string; imageUrls?: string[]; audioUrl?: string; audioDuration?: number; replyToId?: string }) => {
    const { content = '', imageUrl, imageUrls, audioUrl, audioDuration, replyToId } = opts;
    if (activeConversationId) {
      const msg = await sendMessage(activeConversationId, content, undefined, replyToId, imageUrl, audioUrl, audioDuration, undefined, imageUrls);
      if (msg) {
        setMessages((prev) => prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]);
        setReplyTo(null);
      }
    } else if (recipientUsername) {
      const result = await sendFirstMessage(recipientUsername, content, undefined, replyToId, imageUrl, audioUrl, audioDuration, undefined, imageUrls);
      if (result.success && result.conversationId && result.message) {
        setActiveConversationId(result.conversationId);
        setMessages((prev) => prev.some((m) => m.id === result.message!.id) ? prev : [...prev, result.message!]);
        setReplyTo(null);
        // Update URL to use conversationId now
        navigate(`/chat/${result.conversationId}`);
      }
    }
  };

  const handleSend = async () => {
    if (sending || uploadingImage) return;
    if (!text.trim() && selectedImages.length === 0) return;
    setSending(true);
    const replyToId = replyTo?.id;

    if (selectedImages.length > 0) {
      setUploadingImage(true);
      setImageError(null);
      const uploadedUrls: string[] = [];
      for (const file of selectedImages) {
        const url = await uploadChatImage(file, user!.id);
        if (url) uploadedUrls.push(url);
      }
      setUploadingImage(false);
      if (uploadedUrls.length === 0) { setImageError(t('chat.photoError')); setSending(false); return; }
      const firstUrl = uploadedUrls[0];
      const extraUrls = uploadedUrls.length > 1 ? uploadedUrls : undefined;
      await doSend({ content: text, imageUrl: firstUrl, imageUrls: extraUrls, replyToId });
      cancelImages();
    } else {
      await doSend({ content: text, replyToId });
    }

    setText('');
    setSending(false);
    inputRef.current?.focus();
  };

  const handleVoiceSend = async (blob: Blob, duration: number) => {
    setVoiceMode(false);
    setUploadingVoice(true);
    setVoiceError(null);
    const replyToId = replyTo?.id;
    const url = await uploadVoiceMessage(blob, user!.id);
    setUploadingVoice(false);
    if (!url) { setVoiceError(t('chat.voiceError')); return; }
    await doSend({ audioUrl: url, audioDuration: Math.round(duration), replyToId });
  };

  const handleReaction = async (messageId: string, emoji: string) => {
    setShowReactionPicker(null);
    setMessages((prev) => prev.map((m) => {
      if (m.id !== messageId) return m;
      const existing = m.reactions ?? [];
      const mine = existing.find((r) => r.user_id === user?.id && r.emoji === emoji);
      if (mine) return { ...m, reactions: existing.filter((r) => !(r.user_id === user?.id && r.emoji === emoji)) };
      const withoutMine = existing.filter((r) => r.user_id !== user?.id);
      return { ...m, reactions: [...withoutMine, { message_id: messageId, user_id: user!.id, emoji, created_at: new Date().toISOString() }] };
    }));
    await toggleReaction(messageId, emoji);
  };

  const startVoice = () => {
    if (!navigator.mediaDevices?.getUserMedia) { setVoiceError(t('chat.voiceNotSupported')); return; }
    setVoiceError(null);
    setVoiceMode(true);
    // Recording starts inside VoiceRecorder when user clicks the record button
  };

  const otherUser = recipient ?? messages.find((m) => m.sender_id !== user?.id)?.sender ?? null;

  // Show incoming call UI when someone signals an offer in this conversation
  useEffect(() => {
    if (incomingSignal && otherUser && incomingSignal.fromUserId === otherUser.id && !callOpen) {
      setIncomingCall(true);
    }
  }, [incomingSignal, otherUser, callOpen]);

  // Check if the other user is blocked by the current user
  useEffect(() => {
    if (!otherUser || blockedCheckRef.current) return;
    blockedCheckRef.current = true;
    isUserBlocked(otherUser.id).then(setIsBlocked);
  }, [otherUser]);

  // Close menu on outside click
  useEffect(() => {
    if (!showChatMenu) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowChatMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showChatMenu]);

  const handleBlock = async () => {
    if (!otherUser) return;
    setShowBlockConfirm(false);
    setChatMenuError(null);
    const ok = await blockUser(otherUser.id);
    if (ok) { setIsBlocked(true); setShowChatMenu(false); }
    else { setChatMenuError(t('chat.blockError')); }
  };

  const handleUnblock = async () => {
    if (!otherUser) return;
    setShowUnblockConfirm(false);
    setChatMenuError(null);
    const ok = await unblockUser(otherUser.id);
    if (ok) { setIsBlocked(false); setShowChatMenu(false); }
    else { setChatMenuError(t('chat.blockError')); }
  };

  const handleDeleteChat = async () => {
    if (!activeConversationId) return;
    setShowDeleteConfirm(false);
    setChatMenuError(null);
    const ok = await deleteConversation(activeConversationId);
    if (ok) { navigate('/messages'); }
    else { setChatMenuError(t('chat.deleteError')); }
  };

  // Track recipient presence
  useEffect(() => {
    if (!otherUser) return;
    let active = true;
    const loadPresence = async () => {
      const ls = await getUserPresence(otherUser.id);
      if (!active) return;
      setRecipientLastSeen(ls);
      setRecipientOnline(isOnline(ls));
    };
    loadPresence();
    // Subscribe to presence changes for the recipient
    const presenceChannel = supabase.channel(`presence:${otherUser.id}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'user_presence',
        filter: `user_id=eq.${otherUser.id}`,
      }, (payload) => {
        const newLastSeen = (payload.new as Record<string, unknown>).last_seen as string | null;
        setRecipientLastSeen(newLastSeen);
        setRecipientOnline(isOnline(newLastSeen));
      })
      .subscribe();
    // Poll every 30s to catch stale sessions (online → offline transition)
    const pollInterval = setInterval(loadPresence, 30000);
    return () => {
      active = false;
      clearInterval(pollInterval);
      supabase.removeChannel(presenceChannel);
    };
  }, [otherUser]);

  // Mark incoming (non-self) messages as delivered when they arrive
  useEffect(() => {
    if (!user || messages.length === 0) return;
    const incomingUndelivered = messages
      .filter((m) => m.sender_id !== user.id && !m.delivered_at)
      .map((m) => m.id);
    if (incomingUndelivered.length > 0) {
      markMessagesDeliveredBatch(incomingUndelivered);
    }
  }, [user, messages]);

  if (loading) {
    return (
      <div className="flex flex-col h-screen items-center justify-center">
        <Spinner className="w-10 h-10" />
      </div>
    );
  }

  const dateGroups = groupMessages(messages);
  const canSend = !!(text.trim() || selectedImages.length > 0);

  return (
    <div className="flex flex-col animate-fade-in" style={{ height: 'calc(100dvh - 3.5rem)', minHeight: 0 }}>
      {/* Header */}
      <div className="flex items-center gap-3 px-3 py-3 glass-strong border-b border-white/[0.06] flex-shrink-0 relative z-20 overflow-visible">
        <button
          onClick={() => navigate('/messages')}
          className="p-2 rounded-xl hover:bg-white/[0.06] transition-colors text-gray-400 hover:text-white flex-shrink-0"
        >
          <ArrowLeft size={20} />
        </button>
        {otherUser ? (
          <button
            onClick={() => navigate(`/profile/${otherUser.username}`)}
            className="flex items-center gap-2.5 flex-1 min-w-0 text-left hover:opacity-80 transition-opacity"
          >
            <div className="relative flex-shrink-0">
              <Avatar src={otherUser.avatar_url} username={otherUser.username} size="sm" frameStyle={otherUser.frame_style} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-sm text-white truncate">{otherUser.display_name}</span>
                {otherUser.badges?.length > 0 && <Badges badges={otherUser.badges} size={12} />}
              </div>
              <p className={`text-[11px] truncate ${recipientOnline ? 'text-green-400' : 'text-gray-500'}`}>
                {recipientOnline ? t('chat.online') : formatLastSeen(recipientLastSeen)}
              </p>
            </div>
          </button>
        ) : <div className="flex-1" />}

        {otherUser && (
          <button
            onClick={() => setCallOpen(true)}
            disabled={callOpen || incomingCall}
            className="p-2 rounded-xl hover:bg-white/[0.06] transition-colors text-gray-400 hover:text-green-400 flex-shrink-0 disabled:opacity-50"
            aria-label="Call"
          >
            <Phone size={20} />
          </button>
        )}

        {/* 3-dot settings menu */}
        {otherUser && (
          <div className="relative flex-shrink-0" ref={menuRef}>
            <button
              onClick={() => setShowChatMenu(!showChatMenu)}
              className="p-2 rounded-xl hover:bg-white/[0.06] transition-colors text-gray-400 hover:text-white"
              aria-label="Chat settings"
            >
              <MoreVertical size={20} />
            </button>
            {showChatMenu && (
              <div className="absolute right-0 top-full mt-1 w-48 rounded-xl bg-ink-700 ring-1 ring-white/10 shadow-2xl z-50 overflow-hidden">
                {isBlocked ? (
                  <button
                    onClick={() => { setShowChatMenu(false); setShowUnblockConfirm(true); }}
                    className="w-full flex items-center gap-2.5 px-4 py-3 text-sm text-gray-200 hover:bg-white/[0.06] transition-colors text-left"
                  >
                    <ShieldOff size={16} className="text-gray-400" />
                    {t('chat.unblock')}
                  </button>
                ) : (
                  <button
                    onClick={() => { setShowChatMenu(false); setShowBlockConfirm(true); }}
                    className="w-full flex items-center gap-2.5 px-4 py-3 text-sm text-gray-200 hover:bg-white/[0.06] transition-colors text-left"
                  >
                    <Ban size={16} className="text-gray-400" />
                    {t('chat.blockUser')}
                  </button>
                )}
                <div className="h-px bg-white/[0.06]" />
                <button
                  onClick={() => { setShowChatMenu(false); setShowDeleteConfirm(true); }}
                  className="w-full flex items-center gap-2.5 px-4 py-3 text-sm text-red-400 hover:bg-red-500/10 transition-colors text-left"
                >
                  <Trash2 size={16} />
                  {t('chat.deleteChat')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Messages area */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
        style={{ scrollBehavior: 'auto' }}
      >
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-12">
            <div className="w-16 h-16 rounded-full bg-white/[0.04] flex items-center justify-center mb-4">
              <MessageCircle size={28} className="text-gray-600" />
            </div>
            <p className="text-sm font-medium text-gray-400 mb-1">{t('chat.emptyMessages')}</p>
            <p className="text-xs text-gray-600 max-w-[200px]">{t('chat.emptyMessagesHint')}</p>
          </div>
        ) : (
          dateGroups.map(({ date, groups }) => (
            <div key={date}>
              {/* Date separator */}
              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-white/[0.06]" />
                <span className="text-[10px] text-gray-600 font-medium px-2 py-1 rounded-full bg-white/[0.04]">{date}</span>
                <div className="flex-1 h-px bg-white/[0.06]" />
              </div>
              {groups.map((group, gi) => {
                const isMine = group.senderId === user?.id;
                return (
                  <div key={gi} className={`flex gap-2 mb-1 ${isMine ? 'flex-row-reverse' : ''}`}>
                    {/* Avatar */}
                    <div className="w-8 flex-shrink-0 self-end mb-1">
                      {!isMine && group.messages[group.messages.length - 1] === group.messages[0] && group.sender && (
                        <Avatar src={group.sender.avatar_url} username={group.sender.username} size="sm" frameStyle={group.sender.frame_style} />
                      )}
                      {!isMine && group.messages.length > 1 && group.sender && (
                        <Avatar src={group.sender.avatar_url} username={group.sender.username} size="sm" frameStyle={group.sender.frame_style} />
                      )}
                    </div>

                    {/* Bubble column */}
                    <div className={`flex flex-col gap-0.5 max-w-[72%] sm:max-w-[65%] ${isMine ? 'items-end' : 'items-start'}`}>
                      {group.messages.map((msg, mi) => {
                        const sharedPost = msg.shared_post_id ? sharedPosts[msg.shared_post_id] : undefined;
                        const hasSharedPost = msg.shared_post_id && sharedPost !== undefined;
                        const isLast = mi === group.messages.length - 1;
                        const reactions = aggregateReactions(msg.reactions ?? []);
                        const hasContent = !!msg.content;
                        const hasImage = !!msg.image_url;
                        const hasAudio = !!msg.audio_url;

                        return (
                          <div
                            key={msg.id}
                            ref={(el) => { messageRefs.current[msg.id] = el; }}
                            className={`group relative flex flex-col ${isMine ? 'items-end' : 'items-start'} animate-slide-up`}
                          >
                            {/* Reply quote */}
                            {msg.reply_to && (
                              <button
                                onClick={() => scrollToMessage(msg.reply_to!.id)}
                                className={`flex items-center gap-2 px-2.5 py-1.5 mb-0.5 rounded-xl text-xs transition-all max-w-full ${
                                  isMine ? 'bg-white/[0.08] self-end' : 'bg-white/[0.05] self-start'
                                } hover:bg-white/[0.12]`}
                              >
                                <div className="w-0.5 h-7 rounded-full bg-brand-violet flex-shrink-0" />
                                <div className="min-w-0">
                                  <span className="font-semibold text-brand-violet text-[10px] block truncate">
                                    {msg.reply_to.sender_id === user?.id ? (profile?.display_name ?? t('chat.you')) : (msg.reply_to.sender?.display_name ?? '')}
                                  </span>
                                  <span className="text-gray-400 truncate block max-w-[180px]">
                                    {msg.reply_to.audio_url ? '🎤' : msg.reply_to.image_url ? '📷' : msg.reply_to.content || '🔗'}
                                  </span>
                                </div>
                              </button>
                            )}

                            {/* Bubble */}
                            <div className={`relative ${isMine ? 'ml-8' : 'mr-8'}`}>
                              <div className={`
                                px-3.5 py-2.5 text-sm leading-relaxed select-text
                                ${isMine
                                  ? 'bg-gradient-to-br from-brand-violet to-brand-purple text-white'
                                  : 'bg-white/[0.07] text-gray-100'}
                                ${mi === 0 && isMine ? 'rounded-t-2xl rounded-bl-2xl rounded-br-md' : ''}
                                ${mi === 0 && !isMine ? 'rounded-t-2xl rounded-br-2xl rounded-bl-md' : ''}
                                ${mi > 0 && mi < group.messages.length - 1 && isMine ? 'rounded-l-2xl rounded-r-md' : ''}
                                ${mi > 0 && mi < group.messages.length - 1 && !isMine ? 'rounded-r-2xl rounded-l-md' : ''}
                                ${isLast && mi > 0 && isMine ? 'rounded-t-md rounded-bl-2xl rounded-br-md rounded-tl-2xl' : ''}
                                ${isLast && mi > 0 && !isMine ? 'rounded-t-md rounded-br-2xl rounded-bl-md rounded-tr-2xl' : ''}
                              `}>
                                {/* Voice message */}
                                {hasAudio && (
                                  <VoicePlayer audioUrl={msg.audio_url!} duration={msg.audio_duration} isMine={isMine} />
                                )}
                                {/* Text */}
                                {hasContent && <span>{msg.content}</span>}
                                {/* Image(s) */}
                                {msg.image_urls && msg.image_urls.length > 0 ? (
                                  <div className={`overflow-hidden rounded-xl transition-all hover:opacity-90 ${hasContent ? 'mt-2' : ''}`}>
                                    <ChatPhotoGallery images={msg.image_urls} onPhotoClick={(idx) => { setPhotoViewerImages(msg.image_urls!); setPhotoViewer(msg.image_urls![idx]); }} />
                                  </div>
                                ) : hasImage ? (
                                  <button
                                    onClick={() => setPhotoViewer(msg.image_url!)}
                                    className={`block overflow-hidden rounded-xl transition-all hover:opacity-90 ${hasContent ? 'mt-2' : ''}`}
                                  >
                                    <img src={msg.image_url!} alt="" className="max-w-[240px] max-h-[300px] object-cover rounded-xl" loading="lazy" />
                                  </button>
                                ) : null}
                                {/* Shared post */}
                                {hasSharedPost && sharedPost && (
                                  <button
                                    onClick={() => navigate(`/post/${sharedPost.id}`)}
                                    className={`mt-1 flex gap-2.5 p-2.5 rounded-xl text-left transition-all w-full ${
                                      isMine ? 'bg-white/[0.12] hover:bg-white/[0.18]' : 'bg-white/[0.06] hover:bg-white/[0.1]'
                                    }`}
                                  >
                                    {sharedPost.image_url && (
                                      <img src={sharedPost.image_url} alt="" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" loading="lazy" />
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-1 text-[10px] text-gray-400 mb-0.5">
                                        <Link2 size={10} /><span className="truncate">{sharedPost.author?.display_name}</span>
                                      </div>
                                      <p className="text-xs line-clamp-2 leading-relaxed text-gray-300">{sharedPost.content}</p>
                                    </div>
                                  </button>
                                )}
                                {hasSharedPost && !sharedPost && (
                                  <span className="text-xs italic opacity-50">{t('share.postUnavailable')}</span>
                                )}
                                {/* Story reply preview */}
                                {msg.story_reply_to_id && (
                                  <div className={`mt-1.5 flex gap-2.5 p-2 rounded-xl ${isMine ? 'bg-white/[0.12]' : 'bg-white/[0.06]'}`}>
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-1 text-[10px] text-brand-violet mb-1 font-semibold">
                                        <span>Ответ на историю</span>
                                      </div>
                                      {msg.story_reply ? (
                                        <>
                                          {msg.story_reply.type === 'photo' && msg.story_reply.media_url && (
                                            <img src={msg.story_reply.media_url} alt="" className="w-full max-w-[160px] h-24 rounded-lg object-cover mb-1" loading="lazy" />
                                          )}
                                          {msg.story_reply.type === 'video' && msg.story_reply.media_url && (
                                            <div className="relative w-full max-w-[160px] h-24 rounded-lg overflow-hidden mb-1 bg-black/40">
                                              <img src={msg.story_reply.media_url} alt="" className="w-full h-full object-cover opacity-60" loading="lazy" />
                                              <div className="absolute inset-0 flex items-center justify-center text-white/80"><Play size={20} /></div>
                                            </div>
                                          )}
                                          {msg.story_reply.type === 'text' && msg.story_reply.text_content && (
                                            <p className="text-xs line-clamp-2 leading-relaxed text-gray-300 mb-1">{msg.story_reply.text_content}</p>
                                          )}
                                        </>
                                      ) : (
                                        <p className="text-xs italic text-gray-500">История больше недоступна</p>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Hover actions */}
                              <div className={`absolute top-1/2 -translate-y-1/2 ${isMine ? '-left-16' : '-right-16'} flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-hover:pointer-events-auto z-10`}>
                                <button
                                  data-reaction-picker
                                  onClick={() => setShowReactionPicker(showReactionPicker === msg.id ? null : msg.id)}
                                  className="p-1.5 rounded-lg bg-ink-700/80 hover:bg-ink-600 text-gray-400 hover:text-gray-200 transition-all backdrop-blur-sm"
                                >
                                  <Smile size={14} />
                                </button>
                                <button
                                  onClick={() => { setReplyTo(msg); inputRef.current?.focus(); }}
                                  className="p-1.5 rounded-lg bg-ink-700/80 hover:bg-ink-600 text-gray-400 hover:text-gray-200 transition-all backdrop-blur-sm"
                                >
                                  <Reply size={14} />
                                </button>
                                {/* Reaction picker */}
                                {showReactionPicker === msg.id && (
                                  <div
                                    data-reaction-picker
                                    className={`absolute z-30 flex items-center gap-0.5 p-1.5 rounded-2xl bg-ink-700 ring-1 ring-white/10 shadow-2xl ${
                                      isMine ? 'right-0 -top-11' : 'left-0 -top-11'
                                    }`}
                                  >
                                    {REACTION_EMOJIS.map((emoji) => (
                                      <button
                                        key={emoji}
                                        data-reaction-picker
                                        onClick={() => handleReaction(msg.id, emoji)}
                                        className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-white/[0.1] transition-all hover:scale-125 text-base"
                                      >
                                        {emoji}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Reactions */}
                            {reactions.length > 0 && (
                              <div className={`flex flex-wrap gap-1 mt-1 ${isMine ? 'justify-end' : 'justify-start'}`}>
                                {reactions.map((r) => {
                                  const mine = r.userIds.includes(user?.id ?? '');
                                  return (
                                    <button
                                      key={r.emoji}
                                      onClick={() => handleReaction(msg.id, r.emoji)}
                                      className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs transition-all ${
                                        mine ? 'bg-brand-violet/30 ring-1 ring-brand-violet/50' : 'bg-white/[0.06] hover:bg-white/[0.1]'
                                      }`}
                                    >
                                      <span>{r.emoji}</span>
                                      <span className="text-gray-400 font-medium text-[10px]">{r.count}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* Timestamp + delivery status */}
                            {isLast && (
                              <div className={`flex items-center gap-1 mt-0.5 px-0.5 ${isMine ? 'flex-row-reverse' : ''}`}>
                                <span className="text-[10px] text-gray-600 tabular-nums">{formatHHMM(msg.created_at)}</span>
                                {isMine && (
                                  msg.read
                                    ? <CheckCheck size={13} className="text-brand-violet" />
                                    : msg.delivered_at
                                      ? <CheckCheck size={13} className="text-gray-500" />
                                      : <Clock size={11} className="text-gray-700" />
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Scroll-to-bottom button */}
      {!atBottom && (
        <button
          onClick={() => scrollToBottom()}
          className="absolute bottom-24 right-4 z-10 w-9 h-9 rounded-full bg-brand-violet shadow-lg shadow-brand-violet/30 flex items-center justify-center text-white transition-all hover:brightness-110 animate-scale-in"
        >
          <ArrowLeft size={16} className="-rotate-90" />
        </button>
      )}

      {/* Bottom area */}
      <div className="flex-shrink-0 border-t border-white/[0.06]">
        {/* Reply bar */}
        {replyTo && !voiceMode && (
          <div className="flex items-center gap-2.5 px-4 py-2 bg-white/[0.03]">
            <div className="w-0.5 h-8 rounded-full bg-brand-violet flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-semibold text-brand-violet block">
                {replyTo.sender_id === user?.id ? (profile?.display_name ?? t('chat.you')) : replyTo.sender?.display_name}
              </span>
              <span className="text-xs text-gray-400 truncate block">
                {replyTo.audio_url ? '🎤' : replyTo.image_url ? '📷' : replyTo.content}
              </span>
            </div>
            <button onClick={() => setReplyTo(null)} className="p-1 text-gray-500 hover:text-gray-300 transition-colors">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Image previews bar */}
        {imagePreviews.length > 0 && !voiceMode && (
          <div className="flex items-center gap-2 px-4 py-2 bg-white/[0.03] flex-wrap">
            {imagePreviews.map((src, i) => (
              <div key={i} className="relative">
                <img src={src} alt="" className="w-12 h-12 rounded-lg object-cover border border-white/[0.08]" />
                <button
                  onClick={() => removeImage(i)}
                  disabled={uploadingImage}
                  className="absolute -top-1 -right-1 p-0.5 rounded-full bg-red-500 text-white opacity-80 hover:opacity-100 transition-opacity disabled:opacity-50"
                >
                  <X size={10} />
                </button>
              </div>
            ))}
            {uploadingImage && <span className="text-[10px] text-brand-violet">{t('chat.uploading')}</span>}
            <button onClick={cancelImages} disabled={uploadingImage} className="ml-auto p-1 text-gray-500 hover:text-gray-300 transition-colors disabled:opacity-50">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Error bar */}
        {(imageError || voiceError) && (
          <div className="px-4 py-2 bg-red-500/10 flex items-center gap-2">
            <span className="text-xs text-red-400">{imageError || voiceError}</span>
            <button onClick={() => { setImageError(null); setVoiceError(null); }} className="ml-auto text-red-400 hover:text-red-300">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Blocked state banner */}
        {isBlocked && otherUser && (
          <div className="px-4 py-3 bg-amber-500/10 border-t border-amber-500/20 flex items-center gap-2">
            <ShieldOff size={16} className="text-amber-400 flex-shrink-0" />
            <span className="text-xs text-amber-400 flex-1">{t('chat.blockedDesc')}</span>
            <button
              onClick={() => setShowUnblockConfirm(true)}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors"
            >
              {t('chat.unblock')}
            </button>
          </div>
        )}

        {/* Chat menu error */}
        {chatMenuError && (
          <div className="px-4 py-2 bg-red-500/10 flex items-center gap-2">
            <span className="text-xs text-red-400 flex-1">{chatMenuError}</span>
            <button onClick={() => setChatMenuError(null)} className="text-red-400 hover:text-red-300">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Voice recorder */}
        {isBlocked ? (
          <div className="px-4 py-4 text-center">
            <p className="text-sm text-gray-500">{t('chat.blocked')}</p>
          </div>
        ) : voiceMode ? (
          <VoiceRecorder onSend={handleVoiceSend} onCancel={() => setVoiceMode(false)} />
        ) : (
          /* Text input bar */
          <div className="flex items-end gap-2 px-3 py-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              multiple
              className="hidden"
              onChange={(e) => { if (e.target.files) handleImageSelect(e.target.files); }}
            />
            {/* Image button */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={sending || uploadingImage}
              className="p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-gray-400 hover:text-white transition-all disabled:opacity-50 flex-shrink-0"
            >
              <ImagePlus size={20} />
            </button>

            {/* Text input */}
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
              placeholder={t('chat.placeholder')}
              className="input-field flex-1 !py-2.5"
              disabled={sending || uploadingImage || uploadingVoice}
              maxLength={1000}
            />

            {/* Mic or Send */}
            {canSend ? (
              <button
                onClick={handleSend}
                disabled={sending || uploadingImage}
                className="btn-primary !px-3 !py-2.5 flex-shrink-0"
              >
                {sending || uploadingImage ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            ) : (
              <button
                onClick={startVoice}
                disabled={uploadingVoice}
                className="p-2.5 rounded-xl bg-white/[0.06] hover:bg-brand-violet/20 text-gray-400 hover:text-brand-violet transition-all flex-shrink-0 disabled:opacity-50"
              >
                {uploadingVoice ? <Loader2 size={20} className="animate-spin" /> : <Mic size={20} />}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Block confirmation dialog */}
      {showBlockConfirm && otherUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setShowBlockConfirm(false)}>
          <div className="card p-5 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-red-500/15 flex items-center justify-center flex-shrink-0">
                <Ban size={20} className="text-red-400" />
              </div>
              <h3 className="text-base font-semibold text-white">{t('chat.blockConfirm', { name: otherUser.display_name })}</h3>
            </div>
            <p className="text-sm text-gray-400 mb-5 leading-relaxed">{t('chat.blockConfirmDesc')}</p>
            <div className="flex gap-2.5">
              <button onClick={() => setShowBlockConfirm(false)} className="btn-ghost flex-1 !py-2.5 text-sm">{t('chat.cancel')}</button>
              <button onClick={handleBlock} className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-medium transition-colors">{t('chat.blockUser')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Unblock confirmation dialog */}
      {showUnblockConfirm && otherUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setShowUnblockConfirm(false)}>
          <div className="card p-5 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-green-500/15 flex items-center justify-center flex-shrink-0">
                <ShieldOff size={20} className="text-green-400" />
              </div>
              <h3 className="text-base font-semibold text-white">{t('chat.unblock')}</h3>
            </div>
            <p className="text-sm text-gray-400 mb-5 leading-relaxed">{t('chat.unblockDesc', { name: otherUser.display_name })}</p>
            <div className="flex gap-2.5">
              <button onClick={() => setShowUnblockConfirm(false)} className="btn-ghost flex-1 !py-2.5 text-sm">{t('chat.cancel')}</button>
              <button onClick={handleUnblock} className="flex-1 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-medium transition-colors">{t('chat.unblock')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete chat confirmation dialog */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setShowDeleteConfirm(false)}>
          <div className="card p-5 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-red-500/15 flex items-center justify-center flex-shrink-0">
                <Trash2 size={20} className="text-red-400" />
              </div>
              <h3 className="text-base font-semibold text-white">{t('chat.deleteChatConfirm')}</h3>
            </div>
            <p className="text-sm text-gray-400 mb-5 leading-relaxed">{t('chat.deleteChatDesc')}</p>
            <div className="flex gap-2.5">
              <button onClick={() => setShowDeleteConfirm(false)} className="btn-ghost flex-1 !py-2.5 text-sm">{t('chat.cancel')}</button>
              <button onClick={handleDeleteChat} className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-medium transition-colors">{t('chat.delete')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Photo viewer */}
      {photoViewer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4"
          onClick={() => { setPhotoViewer(null); setPhotoViewerImages(null); }}
        >
          <button
            onClick={() => { setPhotoViewer(null); setPhotoViewerImages(null); }}
            className="absolute top-4 right-4 p-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.2] transition-colors"
          >
            <X size={20} />
          </button>
          {photoViewerImages && photoViewerImages.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const idx = photoViewerImages.indexOf(photoViewer);
                  const next = (idx - 1 + photoViewerImages.length) % photoViewerImages.length;
                  setPhotoViewer(photoViewerImages[next]);
                }}
                className="absolute left-4 p-2 rounded-xl bg-white/[0.1] hover:bg-white/[0.2] transition-colors"
              >
                <ArrowLeft size={24} className="text-white" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  const idx = photoViewerImages.indexOf(photoViewer);
                  const next = (idx + 1) % photoViewerImages.length;
                  setPhotoViewer(photoViewerImages[next]);
                }}
                className="absolute right-4 p-2 rounded-xl bg-white/[0.1] hover:bg-white/[0.2] transition-colors"
              >
                <ArrowLeft size={24} className="text-white rotate-180" />
              </button>
            </>
          )}
          <img
            src={photoViewer}
            alt=""
            className="max-w-full max-h-full rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Call overlays */}
      {callOpen && otherUser && activeConversationId && (
        <CallOverlay
          conversationId={activeConversationId}
          otherUser={otherUser}
          startCall
          onClose={() => setCallOpen(false)}
        />
      )}
      {!callOpen && incomingCall && otherUser && activeConversationId && (
        <CallOverlay
          key={`incoming-${incomingSignal?.fromUserId ?? 'x'}`}
          conversationId={activeConversationId}
          otherUser={otherUser}
          startCall={false}
          onClose={() => { setIncomingCall(false); clearCallSignals(activeConversationId); }}
        />
      )}
    </div>
  );
}
