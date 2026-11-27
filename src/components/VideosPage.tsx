import { useState, useEffect, useRef, useCallback } from 'react';
import { Heart, MessageCircle, Upload, Loader2, X, Eye, Play, MonitorPlay, Trash2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  getVideos, getUserVideos, uploadLongVideo, createVideo, deleteVideo, getMyChannel, createChannel,
  toggleVideoLike, getVideoComments, addVideoComment, incrementVideoViews,
} from '@/lib/api';
import { Avatar } from '@/components/ui';
import type { VideoEntry, VideoComment, Channel } from '@/lib/types';

function formatViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// ─── Upload modal ────────────────────────────────────────────────────────────
function VideoUploadModal({ onClose, onUploaded }: { onClose: () => void; onUploaded: () => void }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSelect = (f: File | undefined) => {
    if (!f) return;
    setError(null);
    if (!f.type.startsWith('video/')) { setError(t('videos.errFormat')); return; }
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const handleSubmit = async () => {
    if (!file || !user) return;
    setUploading(true);
    setError(null);
    const url = await uploadLongVideo(file, user.id);
    if (!url) { setError(t('videos.errUpload')); setUploading(false); return; }
    const video = await createVideo(user.id, url, title.trim() || null, description.trim() || null);
    setUploading(false);
    if (!video) { setError(t('videos.errUpload')); return; }
    onUploaded();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="card p-5 max-w-md w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <MonitorPlay size={18} className="text-brand-violet" /> {t('videos.addTitle')}
          </h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={20} /></button>
        </div>

        {!previewUrl ? (
          <button
            onClick={() => inputRef.current?.click()}
            className="w-full flex flex-col items-center justify-center gap-2 py-10 rounded-xl border-2 border-dashed border-white/15 hover:border-brand-violet/50 hover:bg-white/[0.03] transition-all text-gray-400 hover:text-brand-violet"
          >
            <Upload size={28} />
            <span className="text-sm font-medium">{t('videos.chooseVideo')}</span>
            <span className="text-xs text-gray-600">{t('videos.chooseVideoHint')}</span>
          </button>
        ) : (
          <div className="space-y-3">
            <div className="relative rounded-xl overflow-hidden bg-black">
              <video src={previewUrl} controls className="w-full max-h-[260px]" />
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder={t('videos.titlePlaceholder')}
              className="input-field"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={t('videos.descPlaceholder')}
              className="input-field resize-none"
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
          <button onClick={onClose} className="btn-ghost flex-1">{t('videos.cancel')}</button>
          <button onClick={handleSubmit} disabled={!file || uploading} className="btn-primary flex-1">
            {uploading ? <Loader2 size={16} className="animate-spin" /> : null}
            {t('videos.publish')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Comments panel (modal) ─────────────────────────────────────────────────
function VideoCommentsPanel({ videoId, onClose }: { videoId: string; onClose: () => void }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getVideoComments(videoId).then(setComments);
  }, [videoId]);

  const handleSend = async () => {
    if (!text.trim() || !user || sending) return;
    setSending(true);
    const ok = await addVideoComment(videoId, user.id, text.trim());
    if (ok) {
      setText('');
      const fresh = await getVideoComments(videoId);
      setComments(fresh);
    }
    setSending(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="card w-full sm:max-w-md h-[70vh] sm:h-[560px] flex flex-col rounded-b-none sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-white/[0.06]">
          <p className="text-base font-bold text-white">{t('videos.comments')}</p>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={20} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {comments.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">{t('videos.noComments')}</p>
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
              placeholder={t('videos.commentPlaceholder')}
              className="input-field flex-1 text-sm"
              maxLength={300}
            />
            <button onClick={handleSend} disabled={sending || !text.trim()} className="btn-primary px-4 text-sm">
              {sending ? <Loader2 size={14} className="animate-spin" /> : t('videos.send')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Videos page ────────────────────────────────────────────────────────
export function VideosPage() {
  const { user, profile } = useAuth();
  const { t } = useI18n();
  const [videos, setVideos] = useState<VideoEntry[]>([]);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [channelLoading, setChannelLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [playerVideo, setPlayerVideo] = useState<VideoEntry | null>(null);
  const [commentsFor, setCommentsFor] = useState<VideoEntry | null>(null);
  const viewedRef = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    const data = await getVideos(user?.id);
    setVideos(data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();
    if (user) getMyChannel(user.id).then((value) => { setChannel(value); setChannelLoading(false); });
    else setChannelLoading(false);
  }, [load, user]);

  const handleCreateChannel = async () => {
    if (!user) return;
    if (!profile) return;
    const created = await createChannel(profile);
    if (created) setChannel(created);
  };

  const countView = (video: VideoEntry) => {
    if (viewedRef.current.has(video.id)) return;
    viewedRef.current.add(video.id);
    incrementVideoViews(video.id);
  };

  const handleLike = async (video: VideoEntry) => {
    if (!user) return;
    setVideos((prev) => prev.map((v) => v.id === video.id ? {
      ...v,
      liked_by_me: !v.liked_by_me,
      likes_count: (v.likes_count ?? 0) + (v.liked_by_me ? -1 : 1),
    } : v));
    await toggleVideoLike(video.id, user.id);
  };

  const handleDelete = async (video: VideoEntry) => {
    if (!confirm(t('videos.deleteConfirm'))) return;
    const ok = await deleteVideo(video.id);
    if (ok) {
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      setPlayerVideo(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 animate-fade-in">
      {!channelLoading && !channel && user && profile && (
        <div className="mb-6 rounded-2xl border border-white/[0.08] bg-gradient-to-br from-brand-violet/20 via-white/[0.04] to-transparent p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <Avatar src={profile.avatar_url} username={profile.username} size="xl" frameStyle={profile.frame_style} />
            <div className="flex-1"><p className="text-xs uppercase tracking-[0.2em] text-brand-violet mb-2">FeeChat Video</p><h2 className="text-2xl font-bold text-white">Создайте свой канал</h2><p className="text-sm text-gray-400 mt-1">Публикуйте длинные видео и собирайте свою аудиторию.</p></div>
            <button onClick={handleCreateChannel} className="btn-primary whitespace-nowrap"><MonitorPlay size={16} /> Создать канал</button>
          </div>
        </div>
      )}
      {channel && (
        <div className="mb-6 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
          <div className="h-28 sm:h-40 bg-gradient-to-r from-brand-violet/70 via-brand-blue/40 to-brand-purple/70" style={channel.banner_url ? { backgroundImage: `url(${channel.banner_url})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} />
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 px-5 pb-5 -mt-8 relative"><Avatar src={channel.avatar_url} username={channel.username} size="2xl" /><div className="flex-1"><h2 className="text-xl font-bold text-white">{channel.display_name}</h2><p className="text-sm text-gray-400">@{channel.username}</p></div>{user && <button onClick={() => setUploadOpen(true)} className="btn-primary flex items-center gap-2"><Upload size={16} /> {t('videos.add')}</button>}</div>
        </div>
      )}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">{t('videos.title')}</h1>
          <p className="text-sm text-gray-500 mt-1">{t('videos.subtitle')}</p>
        </div>
        {user && (
          <button onClick={() => setUploadOpen(true)} className="btn-primary flex items-center gap-2">
            <Upload size={16} /> {t('videos.add')}
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 size={32} className="animate-spin text-brand-violet" />
        </div>
      ) : videos.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <MonitorPlay size={48} className="text-gray-700 mb-4" />
          <p className="text-lg font-semibold text-white mb-1">{t('videos.emptyTitle')}</p>
          <p className="text-sm text-gray-500 mb-6 max-w-[300px]">{t('videos.emptySubtitle')}</p>
          {user && (
            <button onClick={() => setUploadOpen(true)} className="btn-primary flex items-center gap-2">
              <Upload size={16} /> {t('videos.addFirst')}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((video) => (
            <div key={video.id} className="card overflow-hidden group">
              <button
                onClick={() => { setPlayerVideo(video); countView(video); }}
                className="relative w-full aspect-video bg-black block"
              >
                {video.thumbnail_url ? (
                  <img src={video.thumbnail_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <video src={video.video_url} preload="metadata" className="w-full h-full object-cover" muted />
                )}
                <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                  <span className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Play size={20} className="text-white ml-0.5" />
                  </span>
                </div>
                <span className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 text-[11px] font-medium text-white">
                  <Eye size={11} /> {formatViews(video.views_count)}
                </span>
              </button>
              <div className="p-3">
                <p className="text-sm font-semibold text-white truncate">{video.title || t('videos.untitled')}</p>
                {video.description && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{video.description}</p>}
                <div className="flex items-center justify-between mt-2.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Avatar src={video.author?.avatar_url} username={video.author?.username ?? '?'} size="xs" frameStyle={video.author?.frame_style} />
                    <span className="text-xs text-gray-400 truncate">{video.author?.display_name ?? '@user'}</span>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <button onClick={() => handleLike(video)} className="flex items-center gap-1 text-xs transition-colors">
                      <Heart size={15} className={video.liked_by_me ? 'text-red-500 fill-red-500' : 'text-gray-500 hover:text-red-400'} />
                      <span className="text-gray-500">{formatViews(video.likes_count ?? 0)}</span>
                    </button>
                    <button onClick={() => setCommentsFor(video)} className="flex items-center gap-1 text-xs">
                      <MessageCircle size={15} className="text-gray-500 hover:text-white" />
                      <span className="text-gray-500">{formatViews(video.comments_count ?? 0)}</span>
                    </button>
                    {user?.id === video.user_id && (
                      <button onClick={() => handleDelete(video)} className="text-gray-600 hover:text-red-400 transition-colors">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full player modal */}
      {playerVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4 animate-fade-in" onClick={() => setPlayerVideo(null)}>
          <button onClick={() => setPlayerVideo(null)} className="absolute top-4 right-4 p-2.5 rounded-xl bg-white/10 hover:bg-white/20 transition-colors">
            <X size={20} />
          </button>
          <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <video src={playerVideo.video_url} controls autoPlay className="w-full max-h-[80vh] rounded-2xl" />
            <div className="mt-3 flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar src={playerVideo.author?.avatar_url} username={playerVideo.author?.username ?? '?'} size="sm" frameStyle={playerVideo.author?.frame_style} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{playerVideo.title || t('videos.untitled')}</p>
                  <p className="text-xs text-gray-500">{playerVideo.author?.display_name ?? '@user'} · {formatViews(playerVideo.views_count)} {t('videos.views')}</p>
                </div>
              </div>
              <div className="flex items-center gap-4 flex-shrink-0">
                <button onClick={() => handleLike(playerVideo)} className="flex items-center gap-1.5 text-sm">
                  <Heart size={18} className={playerVideo.liked_by_me ? 'text-red-500 fill-red-500' : 'text-white'} />
                  <span className="text-white">{formatViews(playerVideo.likes_count ?? 0)}</span>
                </button>
                <button onClick={() => setCommentsFor(playerVideo)} className="flex items-center gap-1.5 text-sm">
                  <MessageCircle size={18} className="text-white" />
                  <span className="text-white">{formatViews(playerVideo.comments_count ?? 0)}</span>
                </button>
              </div>
            </div>
            {playerVideo.description && <p className="text-sm text-gray-400 mt-3">{playerVideo.description}</p>}
          </div>
        </div>
      )}

      {commentsFor && (
        <VideoCommentsPanel videoId={commentsFor.id} onClose={() => setCommentsFor(null)} />
      )}

      {uploadOpen && (
        <VideoUploadModal
          onClose={() => setUploadOpen(false)}
          onUploaded={() => { setUploadOpen(false); load(); }}
        />
      )}
    </div>
  );
}
