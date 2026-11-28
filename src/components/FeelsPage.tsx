import { useState, useEffect, useRef, useCallback } from 'react';
import { Heart, MessageCircle, Play, Upload, Loader2, X, Eye, Film, Trash2, AlertCircle, Repeat2, Share2, Copy, Send, Check } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  getFeels, getUserFeels, uploadFeelVideo, createFeel, deleteFeel,
  toggleFeelLike, getFeelComments, addFeelComment, incrementFeelViews, toggleFeelRepost, getFriends, createConversation, sendMessage,
} from '@/lib/api';
import { Avatar, HashtagText } from '@/components/ui';
import type { Feel, FeelComment } from '@/lib/types';

const MAX_DURATION_SECONDS = 180; // 3 minutes

function formatViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// ─── Upload modal ────────────────────────────────────────────────────────────
function FeelUploadModal({ onClose, onUploaded }: { onClose: () => void; onUploaded: () => void }) {
  const { user, profile } = useAuth();
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [isVertical, setIsVertical] = useState(true);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSelect = (f: File | undefined) => {
    if (!f) return;
    setError(null);
    if (!f.type.startsWith('video/')) { setError(t('feels.errFormat')); return; }
    const url = URL.createObjectURL(f);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      if (probe.duration > MAX_DURATION_SECONDS) {
        setError(t('feels.errTooLong', { max: '3:00' }));
        return;
      }
      // Reject horizontal 16:9 and wider videos: Feels must be vertical or square
      const ratio = probe.videoWidth / probe.videoHeight;
      if (ratio > 1.05) {
        setError(t('feels.errNotVertical'));
        return;
      }
      setDuration(probe.duration);
      setIsVertical(ratio <= 1.05);
      setFile(f);
      setVideoUrl(url);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setError(t('feels.errFormat'));
    };
    probe.src = url;
  };

  const handleSubmit = async () => {
    if (!file || !user) return;
    setUploading(true);
    setError(null);
    const url = await uploadFeelVideo(file, user.id);
    if (!url) { setError(t('feels.errUpload')); setUploading(false); return; }
    const feel = await createFeel(user.id, url, caption.trim() || null, duration ? Math.round(duration) : null);
    setUploading(false);
    if (!feel) { setError(t('feels.errUpload')); return; }
    onUploaded();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="card p-5 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Film size={18} className="text-brand-violet" /> {t('feels.addTitle')}
          </h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={20} /></button>
        </div>

        {!videoUrl ? (
          <button
            onClick={() => inputRef.current?.click()}
            className="w-full flex flex-col items-center justify-center gap-2 py-10 rounded-xl border-2 border-dashed border-white/15 hover:border-brand-violet/50 hover:bg-white/[0.03] transition-all text-gray-400 hover:text-brand-violet"
          >
            <Upload size={28} />
            <span className="text-sm font-medium">{t('feels.chooseVideo')}</span>
            <span className="text-xs text-gray-600">{t('feels.chooseVideoHint')}</span>
          </button>
        ) : (
          <div className="space-y-3">
            <div className="relative rounded-xl overflow-hidden bg-black flex justify-center">
              <video
                src={videoUrl}
                controls
                playsInline
                className={isVertical ? 'max-h-[320px]' : 'max-h-[320px] w-full object-contain'}
                style={{ aspectRatio: isVertical ? '9/16' : undefined }}
              />
            </div>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={150}
              placeholder={t('feels.captionPlaceholder')}
              className="input-field"
            />
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => { handleSelect(e.target.files?.[0]); e.target.value = ''; }}
        />

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 mt-3 animate-fade-in">
            <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="btn-ghost flex-1">{t('feels.cancel')}</button>
          <button onClick={handleSubmit} disabled={!file || uploading} className="btn-primary flex-1">
            {uploading ? <Loader2 size={16} className="animate-spin" /> : null}
            {t('feels.publish')}
          </button>
        </div>
        {!profile && <p className="text-xs text-gray-500 mt-2 text-center">{t('feels.signInRequired')}</p>}
      </div>
    </div>
  );
}

// ─── Comments panel ──────────────────────────────────────────────────────────
function FeelComments({ feelId }: { feelId: string }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [comments, setComments] = useState<FeelComment[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getFeelComments(feelId).then(setComments);
  }, [feelId]);

  const handleSend = async () => {
    if (!text.trim() || !user || sending) return;
    setSending(true);
    const ok = await addFeelComment(feelId, user.id, text.trim());
    if (ok) {
      setText('');
      const fresh = await getFeelComments(feelId);
      setComments(fresh);
    }
    setSending(false);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {comments.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">{t('feels.noComments')}</p>
        ) : comments.map((c) => (
          <div key={c.id} className="flex gap-2">
            <Avatar src={c.author?.avatar_url} username={c.author?.username ?? '?'} size="xs" frameStyle={c.author?.frame_style} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-white">{c.author?.display_name ?? '@user'}</p>
              <p className="text-sm text-gray-300 break-words">{c.content}</p>
            </div>
          </div>
        ))}
      </div>
      {user && (
        <div className="p-3 border-t border-white/[0.06] flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={t('feels.commentPlaceholder')}
            className="input-field flex-1 text-sm"
            maxLength={300}
          />
          <button onClick={handleSend} disabled={sending || !text.trim()} className="btn-primary px-4 text-sm">
            {sending ? <Loader2 size={14} className="animate-spin" /> : t('feels.send')}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Single full-screen feel ─────────────────────────────────────────────────
function FeelViewer({
  feel, active, onLike, onDelete, navigate,
}: {
  feel: Feel;
  active: boolean;
  onLike: (feel: Feel) => void;
  onDelete?: (feel: Feel) => void;
  navigate: (path: string) => void;
}) {
  const { user, profile } = useAuth();
  const { t } = useI18n();
  const [showComments, setShowComments] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reposted, setReposted] = useState(feel.reposted_by_me ?? false);
  const [repostCount, setRepostCount] = useState(feel.repost_count ?? 0);
  const [friends, setFriends] = useState<import('@/lib/types').Profile[]>([]);
  const [sentTo, setSentTo] = useState<Set<string>>(new Set());
  const lastTapRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewCountedRef = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (active) {
      video.play().catch(() => {});
      if (!viewCountedRef.current) {
        viewCountedRef.current = true;
        incrementFeelViews(feel.id);
      }
    } else {
      video.pause();
      video.currentTime = 0;
    }
  }, [active, feel.id]);

  const isMine = user?.id === feel.user_id;
  const handleShare = async () => { if (!user) return; setShareOpen(true); setFriends(await getFriends(user.id)); };
  const handleShareToFriend = async (friend: import('@/lib/types').Profile) => {
    const conv = await createConversation(friend.username);
    if (!conv.conversationId) return;
    const link = `${window.location.origin}${window.location.pathname}#/feels`;
    const sent = await sendMessage(conv.conversationId, `Feel: ${link}`);
    if (sent) setSentTo((prev) => new Set(prev).add(friend.id));
  };
  const handleDoubleTap = () => { const now = Date.now(); if (now - lastTapRef.current < 280 && !feel.liked_by_me) onLike(feel); lastTapRef.current = now; };

  return (
    <div className="relative h-full w-full flex-shrink-0 snap-start snap-always flex items-center justify-center bg-black">
      <video
        ref={videoRef}
        src={feel.video_url}
        loop
        playsInline
        muted={false}
        className="h-full object-contain"
        onClick={() => { handleDoubleTap(); const v = videoRef.current; if (v) { v.paused ? v.play() : v.pause(); } }}
      />
      {/* Overlay controls */}
      <div className="absolute right-3 bottom-24 flex flex-col items-center gap-5 z-10">
        <button onClick={() => onLike(feel)} className="flex flex-col items-center gap-1">
          <span className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-sm transition-all ${
            feel.liked_by_me ? 'bg-red-500/30' : 'bg-white/10 hover:bg-white/20'
          }`}>
            <Heart size={22} className={feel.liked_by_me ? 'text-red-500 fill-red-500' : 'text-white'} />
          </span>
          <span className="text-[11px] font-semibold text-white drop-shadow">{formatViews(feel.likes_count ?? 0)}</span>
        </button>
        <button onClick={() => setShowComments(!showComments)} className="flex flex-col items-center gap-1">
          <span className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center backdrop-blur-sm transition-all">
            <MessageCircle size={22} className="text-white" />
          </span>
          <span className="text-[11px] font-semibold text-white drop-shadow">{formatViews(feel.comments_count ?? 0)}</span>
        </button>
        <button onClick={async () => { if (!user) return; const next = !reposted; setReposted(next); setRepostCount((c) => c + (next ? 1 : -1)); await toggleFeelRepost(feel.id, user.id, !next); }} className="flex flex-col items-center gap-1">
          <span className="w-11 h-11 rounded-full bg-white/10 hover:bg-emerald-500/20 flex items-center justify-center backdrop-blur-sm"><Repeat2 size={22} className={reposted ? 'text-emerald-400' : 'text-white'} /></span>
          <span className="text-[11px] font-semibold text-white drop-shadow">{formatViews(repostCount)}</span>
        </button>
        <button onClick={handleShare} className="flex flex-col items-center gap-1"><span className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center backdrop-blur-sm"><Share2 size={22} className="text-white" /></span></button>
        <div className="flex flex-col items-center gap-1"><span className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center backdrop-blur-sm"><Eye size={22} className="text-white" /></span><span className="text-[11px] font-semibold text-white drop-shadow">{formatViews(feel.views_count)}</span></div>
        {isMine && onDelete && (
          <button onClick={() => onDelete(feel)} className="flex flex-col items-center gap-1">
            <span className="w-11 h-11 rounded-full bg-white/10 hover:bg-red-500/30 flex items-center justify-center backdrop-blur-sm transition-all">
              <Trash2 size={20} className="text-white" />
            </span>
          </button>
        )}
      </div>
      {/* Bottom info */}
      <div className="absolute left-3 bottom-24 right-20 z-10">
        <div className="flex items-center gap-2 mb-1.5">
          <Avatar src={feel.author?.avatar_url} username={feel.author?.username ?? '?'} size="xs" frameStyle={feel.author?.frame_style} />
          <div><span className="block text-sm font-semibold text-white drop-shadow">{feel.author?.display_name ?? '@user'}</span><span className="block text-xs text-gray-300 drop-shadow">@{feel.author?.username ?? 'user'}</span></div>
          {isMine && profile && <span className="text-[10px] text-gray-400">{t('feels.you')}</span>}
        </div>
        {feel.caption && <p className="text-sm text-gray-200 drop-shadow line-clamp-2"><HashtagText text={feel.caption} onHashtagClick={(tag) => navigate(`/hashtag/${tag}`)} /></p>}
      </div>
      {shareOpen && <div className="absolute inset-0 z-30 bg-black/85 backdrop-blur-sm p-4 flex items-end sm:items-center justify-center" onClick={() => setShareOpen(false)}><div className="card w-full max-w-sm p-4" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-between mb-3"><p className="font-semibold text-white">Поделиться Feel</p><button onClick={() => setShareOpen(false)}><X size={18} /></button></div><button onClick={() => navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#/feels`)} className="w-full flex items-center gap-2 p-3 rounded-xl bg-white/[0.06] text-sm text-white mb-2"><Copy size={16} /> Копировать ссылку</button><div className="max-h-48 overflow-y-auto space-y-1">{friends.map((friend) => <button key={friend.id} disabled={sentTo.has(friend.id)} onClick={() => handleShareToFriend(friend)} className="w-full flex items-center gap-2 p-2 rounded-xl hover:bg-white/[0.06] text-left"><Avatar src={friend.avatar_url} username={friend.username} size="xs" /><span className="flex-1 text-sm text-white">{friend.display_name}</span>{sentTo.has(friend.id) ? <Check size={16} className="text-emerald-400" /> : <Send size={15} className="text-gray-400" />}</button>)}</div></div></div>}
      {/* Comments drawer */}
      {showComments && (
        <div className="absolute right-0 top-0 bottom-0 w-full max-w-[340px] bg-ink-900/95 backdrop-blur-md z-20 animate-fade-in">
          <div className="flex items-center justify-between p-3 border-b border-white/[0.06]">
            <p className="text-sm font-semibold text-white">{t('feels.comments')}</p>
            <button onClick={() => setShowComments(false)} className="text-gray-500 hover:text-white transition-colors"><X size={18} /></button>
          </div>
          <div className="h-[calc(100%-3rem)]">
            <FeelComments feelId={feel.id} />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Feels page ─────────────────────────────────────────────────────────
export function FeelsPage({ navigate }: { navigate: (path: string) => void }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [feels, setFeels] = useState<Feel[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  const load = useCallback(async () => {
    const data = await getFeels(user?.id);
    setFeels(data);
    setLoading(false);
  }, [user]);

  useEffect(() => { load(); }, [load]);

  // Track which feel is in view for autoplay
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
            const idx = Number((entry.target as HTMLElement).dataset.idx);
            if (!isNaN(idx)) setActiveIdx(idx);
          }
        }
      },
      { threshold: [0.6] },
    );
    container.querySelectorAll('[data-idx]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [feels]);

  const handleLike = async (feel: Feel) => {
    if (!user) return;
    setFeels((prev) => prev.map((f) => f.id === feel.id ? {
      ...f,
      liked_by_me: !f.liked_by_me,
      likes_count: (f.likes_count ?? 0) + (f.liked_by_me ? -1 : 1),
    } : f));
    await toggleFeelLike(feel.id, user.id);
  };

  const handleDelete = async (feel: Feel) => {
    if (!confirm(t('feels.deleteConfirm'))) return;
    const ok = await deleteFeel(feel.id);
    if (ok) setFeels((prev) => prev.filter((f) => f.id !== feel.id));
  };

  return (
    <div className="h-full relative bg-black">
      {loading ? (
        <div className="h-full flex items-center justify-center">
          <Loader2 size={32} className="animate-spin text-brand-violet" />
        </div>
      ) : feels.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center text-center px-8">
          <Film size={48} className="text-gray-700 mb-4" />
          <p className="text-lg font-semibold text-white mb-1">{t('feels.emptyTitle')}</p>
          <p className="text-sm text-gray-500 mb-6 max-w-[280px]">{t('feels.emptySubtitle')}</p>
          {user && (
            <button onClick={() => setUploadOpen(true)} className="btn-primary flex items-center gap-2">
              <Upload size={16} /> {t('feels.addFirst')}
            </button>
          )}
        </div>
      ) : (
        <div
          ref={containerRef}
          className="h-full overflow-y-auto snap-y snap-mandatory scrollbar-hide [overscroll-behavior:contain]"
        >
          {feels.map((feel, idx) => (
            <div key={feel.id} data-idx={idx} className="h-full w-full">
              <FeelViewer feel={feel} active={idx === activeIdx} onLike={handleLike} onDelete={handleDelete} navigate={navigate} />
            </div>
          ))}
        </div>
      )}

      {/* Floating add button — pinned to the top so it never covers video actions */}
      {user && !loading && (
        <button
          onClick={() => setUploadOpen(true)}
          className="absolute top-3 right-4 z-30 px-4 py-2.5 rounded-full bg-gradient-to-br from-brand-violet to-brand-purple text-white shadow-2xl flex items-center gap-2 font-semibold text-sm hover:scale-105 transition-transform"
        >
          <Upload size={18} /> {t('feels.add')}
        </button>
      )}

      {uploadOpen && (
        <FeelUploadModal
          onClose={() => setUploadOpen(false)}
          onUploaded={() => { setUploadOpen(false); load(); }}
        />
      )}
    </div>
  );
}
