import { useState, useEffect, useCallback, useRef } from 'react';
import { Calendar, Loader2, UserPlus, UserCheck, ArrowLeft, MessageCircle, Lock, Plus, X, ChevronLeft, ChevronRight, Trash2, MapPin, Heart, Tag, Send, Repeat2 } from 'lucide-react';
import type { Profile, Post, Story, Feel } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  getProfileByUsername, getUserPosts, isFollowing, toggleFollow,
  getFollowerCount, getFollowingCount, getPostCount, checkCanMessage,
  getStoriesByUser, createStory, deleteStory, uploadStoryMedia,
  sendFirstMessage, markStoryViewed, getStoryViewedIds,
  getLikedPosts, getRepostedPosts, getRepostedFeels, canViewLikes, canViewReposts,
} from '@/lib/api';
import type { FollowingVisibility } from '@/lib/types';
import { formatDate, formatCount, storyTimeAgo } from '@/lib/format';
import { Avatar, EmptyState, Spinner, Badges } from '@/components/ui';
import { PostCard } from '@/components/PostCard';

interface ProfilePageProps {
  username: string;
  navigate: (path: string) => void;
}

// ─── Story Creator Modal ──────────────────────────────────────────────────────
const BG_COLORS = ['#1e1b4b', '#312e81', '#1e3a5f', '#14532d', '#7f1d1d', '#713f12', '#1c1c22', '#3b0764'];
const TEXT_COLORS = ['#ffffff', '#e0e7ff', '#bbf7d0', '#fef08a', '#fecaca', '#fed7aa'];

interface StoryCreatorProps {
  userId: string;
  onCreated: (story: Story) => void;
  onClose: () => void;
}

function StoryCreator({ userId, onCreated, onClose }: StoryCreatorProps) {
  const [tab, setTab] = useState<'photo' | 'video' | 'text'>('text');
  const [textContent, setTextContent] = useState('');
  const [bgColor, setBgColor] = useState(BG_COLORS[0]);
  const [textColor, setTextColor] = useState(TEXT_COLORS[0]);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (tab === 'photo' && !file.type.startsWith('image/')) { setError('Выберите изображение'); return; }
    if (tab === 'video' && !file.type.startsWith('video/')) { setError('Выберите видео'); return; }
    if (file.size > 50 * 1024 * 1024) { setError('Файл не должен превышать 50 МБ'); return; }
    setMediaFile(file);
    const url = URL.createObjectURL(file);
    setMediaPreview(url);
  };

  const handleCreate = async () => {
    setError(null);
    if (tab === 'text' && !textContent.trim()) { setError('Введите текст'); return; }
    if ((tab === 'photo' || tab === 'video') && !mediaFile) { setError('Выберите файл'); return; }

    setUploading(true);
    let mediaUrl: string | null = null;
    if (mediaFile) {
      mediaUrl = await uploadStoryMedia(mediaFile, userId);
      if (!mediaUrl) { setError('Ошибка загрузки файла'); setUploading(false); return; }
    }

    const story = await createStory({
      type: tab,
      media_url: mediaUrl,
      text_content: tab === 'text' ? textContent.trim() : null,
      bg_color: bgColor,
      text_color: textColor,
    });
    setUploading(false);
    if (story) {
      if (mediaPreview) URL.revokeObjectURL(mediaPreview);
      onCreated(story);
    } else {
      setError('Не удалось создать историю');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in" onClick={onClose}>
      <div className="card p-5 w-full max-w-md sm:max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Добавить историю</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={20} /></button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-white/[0.04] mb-4">
          {(['text', 'photo', 'video'] as const).map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setMediaFile(null); setMediaPreview(null); setError(null); }}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${tab === t ? 'bg-brand-violet text-white' : 'text-gray-400 hover:text-white'}`}
            >
              {t === 'text' ? 'Текст' : t === 'photo' ? 'Фото' : 'Видео'}
            </button>
          ))}
        </div>

        {tab === 'text' && (
          <div className="space-y-3">
            {/* Preview */}
            <div
              className="h-48 rounded-xl flex items-center justify-center p-4 transition-colors"
              style={{ backgroundColor: bgColor }}
            >
              <p className="text-center text-lg font-medium leading-relaxed break-words max-w-full" style={{ color: textColor }}>
                {textContent || 'Ваш текст...'}
              </p>
            </div>
            <textarea
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="Напишите что-нибудь..."
              rows={3}
              maxLength={200}
              className="input-field resize-none w-full"
            />
            <div>
              <p className="text-xs text-gray-500 mb-2">Фон</p>
              <div className="flex gap-2 flex-wrap">
                {BG_COLORS.map((c) => (
                  <button key={c} onClick={() => setBgColor(c)}
                    className={`w-7 h-7 rounded-full transition-all border-2 ${bgColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-2">Цвет текста</p>
              <div className="flex gap-2 flex-wrap">
                {TEXT_COLORS.map((c) => (
                  <button key={c} onClick={() => setTextColor(c)}
                    className={`w-7 h-7 rounded-full transition-all border-2 ${textColor === c ? 'border-brand-violet scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
          </div>
        )}

        {(tab === 'photo' || tab === 'video') && (
          <div className="space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept={tab === 'photo' ? 'image/*' : 'video/*'}
              onChange={handleFileSelect}
              className="hidden"
            />
            {mediaPreview ? (
              <div className="relative rounded-xl overflow-hidden bg-black h-48">
                {tab === 'photo'
                  ? <img src={mediaPreview} alt="" className="w-full h-full object-contain" />
                  : <video src={mediaPreview} controls className="w-full h-full object-contain" />
                }
                <button onClick={() => { setMediaFile(null); setMediaPreview(null); }}
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white transition-colors">
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button onClick={() => fileRef.current?.click()}
                className="w-full h-48 rounded-xl border-2 border-dashed border-white/20 hover:border-brand-violet/50 flex flex-col items-center justify-center gap-3 transition-colors text-gray-400 hover:text-gray-200">
                <Plus size={32} />
                <span className="text-sm">{tab === 'photo' ? 'Выбрать фото' : 'Выбрать видео'}</span>
              </button>
            )}
          </div>
        )}

        {error && <p className="text-sm text-red-400 mt-3">{error}</p>}

        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="btn-ghost flex-1">Отмена</button>
          <button onClick={handleCreate} disabled={uploading} className="btn-primary flex-1">
            {uploading ? <Loader2 size={16} className="animate-spin" /> : null}
            Опубликовать
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Story Viewer (responsive: desktop / tablet / mobile) ────────────────────
interface StoryViewerProps {
  stories: Story[];
  initialIndex: number;
  currentUserId?: string;
  authorProfile?: Profile | null;
  onClose: () => void;
  onDelete: (storyId: string) => void;
  onStoriesViewed?: (viewedIds: string[]) => void;
  navigate: (path: string) => void;
}

function StoryViewer({ stories, initialIndex, currentUserId, authorProfile, onClose, onDelete, onStoriesViewed, navigate }: StoryViewerProps) {
  const [idx, setIdx] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replySent, setReplySent] = useState(false);
  const [timeDisplay, setTimeDisplay] = useState('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const story = stories[idx];
  const DURATION = story?.type === 'video' ? 30 : 5;

  const goNext = useCallback(() => {
    setProgress(0);
    setPaused(false);
    setReplyText('');
    setReplyError(null);
    setReplySent(false);
    if (idx < stories.length - 1) setIdx((i) => i + 1);
    else onClose();
  }, [idx, stories.length, onClose]);

  const goPrev = useCallback(() => {
    setProgress(0);
    setPaused(false);
    setReplyText('');
    setReplyError(null);
    setReplySent(false);
    if (idx > 0) setIdx((i) => i - 1);
  }, [idx]);

  // Progress timer
  useEffect(() => {
    setProgress(0);
    if (paused) return;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setProgress((p) => {
        const next = p + 100 / (DURATION * 20);
        if (next >= 100) {
          if (idx < stories.length - 1) setIdx((i) => i + 1);
          else onClose();
          return 0;
        }
        return next;
      });
    }, 50);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [idx, stories.length, DURATION, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard navigation (desktop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, onClose]);

  // Update relative time display every 30 seconds
  useEffect(() => {
    if (!story) return;
    const update = () => setTimeDisplay(storyTimeAgo(story.created_at, 'ru'));
    update();
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, [story]);

  // Mark story as viewed when it becomes active (not own stories)
  useEffect(() => {
    if (story && currentUserId && story.user_id !== currentUserId) {
      markStoryViewed(story.id);
      onStoriesViewed?.(stories.filter((s) => s.user_id !== currentUserId).map((s) => s.id));
    }
  }, [story, currentUserId, onStoriesViewed]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!story) return null;

  const isOwn = story.user_id === currentUserId;
  const author = story.author ?? authorProfile;
  const authorName = author?.display_name ?? 'Пользователь';
  const authorUsername = author?.username ?? '';

  const handleDelete = async () => {
    if (!isOwn) return;
    const ok = await deleteStory(story.id);
    if (ok) {
      onDelete(story.id);
      if (stories.length <= 1) { onClose(); return; }
      if (idx >= stories.length - 1) setIdx(stories.length - 2);
    }
  };

  const handleSendReply = async () => {
    if (!replyText.trim() || sending || isOwn || !currentUserId) return;
    setSending(true);
    setReplyError(null);
    try {
      const result = await sendFirstMessage(authorUsername, replyText.trim(), undefined, undefined, undefined, undefined, undefined, story.id);
      if (result.success) {
        setReplySent(true);
        setReplyText('');
        setTimeout(() => setReplySent(false), 2000);
      } else {
        setReplyError(result.error || 'Не удалось отправить');
      }
    } catch {
      setReplyError('Не удалось отправить ответ');
    }
    setSending(false);
  };

  const handleReplyKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendReply();
    }
  };

  const goToAuthorProfile = () => {
    if (authorUsername) {
      onClose();
      navigate(`/profile/${authorUsername}`);
    }
  };

  const renderContent = () => {
    if (story.type === 'text') {
      return (
        <div
          className="absolute inset-0 flex items-center justify-center p-8 sm:p-10"
          style={{ backgroundColor: story.bg_color }}
        >
          <p
            className="text-center text-xl sm:text-2xl font-semibold leading-relaxed break-words max-w-full"
            style={{ color: story.text_color }}
          >
            {story.text_content}
          </p>
        </div>
      );
    }
    if (story.type === 'photo' && story.media_url) {
      return <img src={story.media_url} alt="" className="absolute inset-0 w-full h-full object-cover" />;
    }
    if (story.type === 'video' && story.media_url) {
      return <video src={story.media_url} autoPlay loop muted className="absolute inset-0 w-full h-full object-cover" />;
    }
    return null;
  };

  const renderHeader = () => (
    <div className="flex items-center gap-2">
      <button onClick={goToAuthorProfile} className="flex items-center gap-2 min-w-0 hover:opacity-80 transition-opacity">
        <Avatar src={author?.avatar_url} username={authorUsername || 'user'} size="xs" frameStyle={author?.frame_style} />
        <div className="flex-1 min-w-0 text-left">
          <div className="flex items-center gap-1">
            <span className="text-white text-xs font-semibold block truncate">{authorName}</span>
            {author?.badges && author.badges.length > 0 && <Badges badges={author.badges} size={12} />}
          </div>
          <span className="text-white/50 text-[10px]">{timeDisplay}</span>
        </div>
      </button>
      <div className="flex-1" />
      {isOwn && (
        <button onClick={handleDelete} className="p-1.5 rounded-lg hover:bg-white/10 text-white transition-colors flex-shrink-0">
          <Trash2 size={14} />
        </button>
      )}
      <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-white transition-colors flex-shrink-0">
        <X size={18} />
      </button>
    </div>
  );

  const renderReplyArea = () => {
    if (isOwn) return null;
    return (
      <div>
        {replySent && (
          <p className="text-center text-xs text-green-400 mb-1.5 animate-fade-in">Ответ отправлен</p>
        )}
        {replyError && (
          <p className="text-center text-xs text-red-400 mb-1.5">{replyError}</p>
        )}
        <div className="flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md px-3 py-2 sm:py-2.5 border border-white/10">
          <input
            type="text"
            value={replyText}
            onChange={(e) => { setReplyText(e.target.value); setReplyError(null); }}
            onKeyDown={handleReplyKeyDown}
            placeholder="Ответ на историю"
            className="flex-1 bg-transparent text-white text-xs sm:text-sm placeholder-white/40 outline-none"
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            disabled={sending}
          />
          {replyText.trim() && !sending && (
            <button onClick={handleSendReply} className="text-brand-violet text-xs sm:text-sm font-semibold flex-shrink-0 hover:text-brand-violet/80 transition-colors">
              <Send size={16} />
            </button>
          )}
          {sending && (
            <Loader2 size={16} className="animate-spin text-brand-violet flex-shrink-0" />
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      {/* ── Desktop/Tablet layout: centered portrait viewer with side nav ── */}
      <div className="hidden sm:flex items-center gap-4 lg:gap-6 xl:gap-10" onClick={(e) => e.stopPropagation()}>
        {/* Left nav */}
        <button
          onClick={goPrev}
          disabled={idx === 0}
          className="w-10 h-10 lg:w-11 lg:h-11 xl:w-12 xl:h-12 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-20 disabled:cursor-not-allowed flex items-center justify-center text-white transition-all flex-shrink-0"
        >
          <ChevronLeft size={24} />
        </button>

        {/* Story frame — portrait 9:16 */}
        <div
          className="relative overflow-hidden bg-ink-900 shadow-2xl"
          style={{
            height: 'min(90vh, 700px)',
            aspectRatio: '9 / 16',
          }}
          onMouseDown={() => setPaused(true)}
          onMouseUp={() => setPaused(false)}
          onMouseLeave={() => setPaused(false)}
        >
          {/* Subtle gradient overlay for header legibility */}
          <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-black/40 to-transparent z-10 pointer-events-none" />
          <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-black/40 to-transparent z-10 pointer-events-none" />

          {/* Progress bars */}
          <div className="absolute top-3 left-3 right-3 z-20 flex gap-1">
            {stories.map((_, i) => (
              <div key={i} className="flex-1 h-0.5 rounded-full bg-white/30 overflow-hidden">
                <div
                  className="h-full bg-white rounded-full"
                  style={{ width: i < idx ? '100%' : i === idx ? `${progress}%` : '0%', transition: paused ? 'none' : 'width 50ms linear' }}
                />
              </div>
            ))}
          </div>

          {/* Header */}
          <div className="absolute top-6 left-3 right-3 z-20 pt-1">
            {renderHeader()}
          </div>

          {/* Content */}
          {renderContent()}

          {/* Reply input (desktop) */}
          <div className="absolute bottom-4 left-3 right-3 z-20">
            {renderReplyArea()}
          </div>
        </div>

        {/* Right nav */}
        <button
          onClick={goNext}
          className="w-10 h-10 lg:w-11 lg:h-11 xl:w-12 xl:h-12 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all flex-shrink-0"
        >
          <ChevronRight size={24} />
        </button>
      </div>

      {/* ── Mobile layout: full-screen with tap zones ── */}
      <div
        className="sm:hidden fixed inset-0 flex flex-col"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Subtle gradient overlay for header legibility */}
        <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-black/40 to-transparent z-10 pointer-events-none" />
        <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-black/40 to-transparent z-10 pointer-events-none" />

        {/* Progress bars */}
        <div className="absolute top-2 left-2 right-2 z-20 flex gap-1" style={{ marginTop: 'env(safe-area-inset-top)' }}>
          {stories.map((_, i) => (
            <div key={i} className="flex-1 h-0.5 rounded-full bg-white/30 overflow-hidden">
              <div
                className="h-full bg-white rounded-full"
                style={{ width: i < idx ? '100%' : i === idx ? `${progress}%` : '0%', transition: paused ? 'none' : 'width 50ms linear' }}
              />
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="absolute top-6 left-3 right-3 z-20" style={{ marginTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
          {renderHeader()}
        </div>

        {/* Content */}
        <div className="flex-1 relative overflow-hidden">
          {renderContent()}

          {/* Tap zones for navigation */}
          <button
            onClick={goPrev}
            disabled={idx === 0}
            className="absolute left-0 top-0 bottom-0 w-1/3 z-10 disabled:cursor-default"
            aria-label="Previous"
          />
          <button
            onClick={goNext}
            className="absolute right-0 top-0 bottom-0 w-1/3 z-10"
            aria-label="Next"
          />
        </div>

        {/* Reply input (mobile) */}
        {!isOwn && (
          <div className="relative z-20 px-3 pb-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
            {renderReplyArea()}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main ProfilePage ─────────────────────────────────────────────────────────
export function ProfilePage({ username, navigate }: ProfilePageProps) {
  const { user, profile: myProfile } = useAuth();
  const { t, lang } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [following, setFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [postCount, setPostCount] = useState(0);
  const [followLoading, setFollowLoading] = useState(false);
  const [canMessage, setCanMessage] = useState(false);
  const [canViewFollowing, setCanViewFollowing] = useState(true);
  const [isFriend, setIsFriend] = useState(false);
  const [stories, setStories] = useState<Story[]>([]);
  const [showCreator, setShowCreator] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [storyViewedIds, setStoryViewedIds] = useState<Set<string>>(new Set());
  const [profileTab, setProfileTab] = useState<'posts' | 'liked' | 'reposts'>('posts');
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [repostedPosts, setRepostedPosts] = useState<Post[]>([]);
  const [repostedFeels, setRepostedFeels] = useState<Feel[]>([]);
  const [canSeeLikes, setCanSeeLikes] = useState(true);
  const [canSeeReposts, setCanSeeReposts] = useState(true);

  const isOwnProfile = user?.id === profile?.id;

  const loadProfile = useCallback(async () => {
    setLoading(true);
    const p = await getProfileByUsername(username);
    setProfile(p);
    if (p) {
      const [userPosts, followers, followings, postC, userStories] = await Promise.all([
        getUserPosts(p.id, user?.id),
        getFollowerCount(p.id),
        getFollowingCount(p.id),
        getPostCount(p.id),
        getStoriesByUser(p.id),
      ]);
      setPosts(userPosts);
      setFollowerCount(followers);
      setFollowingCount(followings);
      setPostCount(postC);
      setStories(userStories);
      // Fetch viewed status for stories
      if (userStories.length > 0 && user) {
        const viewedIds = await getStoryViewedIds(userStories.map((s) => s.id));
        setStoryViewedIds(viewedIds);
      } else {
        setStoryViewedIds(new Set());
      }
      if (user && p.id !== user.id) {
        const f = await isFollowing(user.id, p.id);
        setFollowing(f);
        const canMsg = await checkCanMessage(p.username);
        setCanMessage(canMsg.canMessage);
        const fBack = await isFollowing(p.id, user.id);
        const friend = f && fBack;
        setIsFriend(friend);
        const vis = (p.following_visibility ?? 'all') as FollowingVisibility;
        if (vis === 'me') setCanViewFollowing(false);
        else if (vis === 'friends') setCanViewFollowing(friend || myProfile?.role === 'owner' || myProfile?.role === 'moderator');
        else setCanViewFollowing(true);
        const [lk, rp] = await Promise.all([
          canViewLikes(p, user.id),
          canViewReposts(p, user.id),
        ]);
        setCanSeeLikes(lk);
        setCanSeeReposts(rp);
      } else if (p.id === user?.id) {
        setCanViewFollowing(true);
        setCanSeeLikes(true);
        setCanSeeReposts(true);
      }
    }
    setLoading(false);
  }, [username, user, myProfile?.role]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  const loadTabContent = useCallback(async (tab: 'posts' | 'liked' | 'reposts') => {
    if (!profile || !user) return;
    if (tab === 'liked' && canSeeLikes) setLikedPosts(await getLikedPosts(profile.id, user.id));
    if (tab === 'reposts' && canSeeReposts) {
      const [postItems, feelItems] = await Promise.all([getRepostedPosts(profile.id, user.id), getRepostedFeels(profile.id, user.id)]);
      setRepostedPosts(postItems);
      setRepostedFeels(feelItems);
    }
  }, [profile, user, canSeeLikes, canSeeReposts]);

  useEffect(() => { loadTabContent(profileTab); }, [profileTab, loadTabContent]);

  const handleFollow = async () => {
    if (!user || !profile || followLoading) return;
    setFollowLoading(true);
    const newFollowing = await toggleFollow(user.id, profile.id, following);
    setFollowing(newFollowing);
    setFollowerCount((c) => c + (newFollowing ? 1 : -1));
    setFollowLoading(false);
  };

  const handleDeleted = (id: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== id));
    setPostCount((c) => Math.max(0, c - 1));
  };

  const handleLikeToggled = (postId: string, liked: boolean) => {
    setPosts((prev) => prev.map((p) =>
      p.id === postId ? { ...p, liked_by_me: liked, like_count: (p.like_count ?? 0) + (liked ? 1 : -1) } : p
    ));
  };

  if (loading) return <div className="flex justify-center py-16"><Spinner className="w-8 h-8" /></div>;

  if (!profile) {
    return (
      <EmptyState
        title={t('profile.accountNotFound')}
        subtitle={t('profile.notFoundSubtitle', { username })}
        action={<button onClick={() => navigate('/home')} className="btn-ghost">{t('post.goHome')}</button>}
      />
    );
  }

  const hasStories = stories.length > 0;
  const allStoriesViewed = hasStories && stories.every((s) => storyViewedIds.has(s.id));
  const storyRingClass = hasStories
    ? (allStoriesViewed ? 'ring-gray-600' : 'ring-brand-violet')
    : '';

  const openStoryViewer = async (index: number) => {
    setViewerIndex(index);
    setViewerOpen(true);
    // Mark unviewed stories as viewed
    if (user && profile && !isOwnProfile) {
      const unviewed = stories.filter((s) => !storyViewedIds.has(s.id));
      for (const s of unviewed) {
        await markStoryViewed(s.id);
      }
      setStoryViewedIds(new Set(stories.map((s) => s.id)));
    }
  };

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate('/home')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('profile.back')}
      </button>

      <div className="card overflow-hidden">
        <div className="relative h-32 sm:h-48 bg-gradient-to-br from-brand-purple via-brand-violet to-brand-blue">
          {profile.banner_url && (
            <img src={profile.banner_url} alt="banner" className="w-full h-full object-cover" />
          )}
        </div>

        <div className="px-4 sm:px-6 pb-5">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-4 -mt-12 sm:-mt-16">
            <div className="relative self-start z-10">
              {/* Avatar with story ring */}
              <div
                className={`ring-4 ring-ink-900 rounded-full relative cursor-pointer transition-transform hover:scale-105 ${storyRingClass}`}
                onClick={() => { if (hasStories) { openStoryViewer(0); } else if (isOwnProfile) setShowCreator(true); }}
              >
                <Avatar src={profile.avatar_url} username={profile.username} size="2xl" frameStyle={profile.frame_style} />
                {hasStories && (
                  <div className={`absolute inset-0 rounded-full ring-2 ring-offset-2 ring-offset-ink-900 ${allStoriesViewed ? 'ring-gray-600' : 'ring-brand-violet'}`} />
                )}
              </div>
              {/* Add story button for own profile */}
              {isOwnProfile && (
                <button
                  onClick={() => setShowCreator(true)}
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-brand-violet hover:bg-brand-violet/80 flex items-center justify-center text-white shadow-lg transition-all z-10"
                  title="Добавить историю"
                >
                  <Plus size={14} />
                </button>
              )}
            </div>

            {isOwnProfile ? (
              <button onClick={() => navigate('/settings')} className="btn-ghost self-start sm:self-auto">
                {t('profile.editProfile')}
              </button>
            ) : (
              <div className="flex gap-2 self-start sm:self-auto">
                <button
                  onClick={handleFollow}
                  disabled={followLoading}
                  className={`${following ? 'btn-ghost' : 'btn-primary'}`}
                >
                  {followLoading ? <Loader2 size={16} className="animate-spin" /> :
                    following ? <><UserCheck size={16} /> {t('profile.following')}</> : <><UserPlus size={16} /> {t('profile.follow')}</>
                  }
                </button>
                {canMessage && (
                  <button onClick={() => navigate(`/new-chat/${profile.username}`)} className="btn-ghost">
                    <MessageCircle size={16} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Add story button for own profile — always visible */}
          {isOwnProfile && (
            <button
              onClick={() => setShowCreator(true)}
              className="flex items-center gap-2 text-sm text-brand-violet hover:text-brand-violet/80 mb-3 transition-colors"
            >
              <Plus size={16} />
              <span>Добавить историю</span>
            </button>
          )}

          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-xl font-bold">{profile.display_name}</h1>
              {profile.badges && profile.badges.length > 0 && <Badges badges={profile.badges} size={18} />}
            </div>
            <p className="text-gray-500 text-sm">@{profile.username}</p>

            {profile.bio && (
              <p className="mt-3 text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">{profile.bio}</p>
            )}

            {/* Personal info */}
            {(profile.relationship_status || profile.age || profile.city || (profile.hobbies && profile.hobbies.length > 0)) && (
              <div className="mt-3 space-y-1.5">
                {profile.relationship_status && (
                  <div className="flex items-center gap-2 text-sm text-gray-400">
                    <Heart size={14} className="text-red-400 flex-shrink-0" />
                    <span>{profile.relationship_status}</span>
                  </div>
                )}
                {(profile.age || profile.city) && (
                  <div className="flex items-center gap-2 text-sm text-gray-400">
                    <MapPin size={14} className="text-brand-violet flex-shrink-0" />
                    <span>
                      {[profile.age ? `${profile.age} лет` : null, profile.city].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
                {profile.hobbies && profile.hobbies.length > 0 && (
                  <div className="flex items-start gap-2 text-sm text-gray-400">
                    <Tag size={14} className="text-emerald-400 flex-shrink-0 mt-0.5" />
                    <div className="flex flex-wrap gap-1">
                      {profile.hobbies.map((h) => (
                        <span key={h} className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-xs">{h}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 mt-3 text-xs text-gray-500">
              <Calendar size={14} />
              <span>{t('profile.joined', { date: formatDate(profile.created_at, lang) })}</span>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4">
              <div>
                <span className="font-semibold text-white">{formatCount(postCount)}</span>
                <span className="text-gray-500 ml-1 text-sm">{t('profile.postsLabel')}</span>
              </div>
              {canViewFollowing ? (
                <button onClick={() => navigate(`/profile/${profile.username}/following`)} className="hover:underline transition-all text-left">
                  <span className="font-semibold text-white">{formatCount(followingCount)}</span>
                  <span className="text-gray-500 ml-1 text-sm">{t('profile.following')}</span>
                </button>
              ) : (
                <div>
                  <span className="font-semibold text-gray-600">{formatCount(followingCount)}</span>
                  <span className="text-gray-600 ml-1 text-sm">{t('profile.following')}</span>
                </div>
              )}
              <button onClick={() => navigate(`/profile/${profile.username}/followers`)} className="hover:underline transition-all text-left">
                <span className="font-semibold text-white">{formatCount(followerCount)}</span>
                <span className="text-gray-500 ml-1 text-sm">{t('profile.followers')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex gap-1 p-1 rounded-xl bg-white/[0.03] mb-4 mt-6">
        <button
          onClick={() => setProfileTab('posts')}
          className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${profileTab === 'posts' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}
        >
          {isOwnProfile ? t('profile.yourPosts') : t('profile.posts')}
        </button>
        <button
          onClick={() => setProfileTab('liked')}
          disabled={!canSeeLikes}
          className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${profileTab === 'liked' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'} ${!canSeeLikes ? 'opacity-40 cursor-not-allowed' : ''}`}
        >
          <Heart size={14} /> {canSeeLikes ? t('profile.liked') : t('profile.likedHidden')}
        </button>
        <button
          onClick={() => setProfileTab('reposts')}
          disabled={!canSeeReposts}
          className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${profileTab === 'reposts' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'} ${!canSeeReposts ? 'opacity-40 cursor-not-allowed' : ''}`}
        >
          <Repeat2 size={14} /> {canSeeReposts ? t('profile.reposts') : t('profile.repostsHidden')}
        </button>
      </div>

      {profile.is_private && !isOwnProfile && !isFriend && profileTab === 'posts' ? (
        <EmptyState title={t('profile.privateTitle')} subtitle={t('profile.privateSubtitle')} icon={<Lock size={36} className="text-gray-600" />} />
      ) : profileTab === 'liked' ? (
        canSeeLikes ? (
          likedPosts.length === 0 ? (
            <EmptyState title={t('profile.noLikedTitle')} subtitle={t('profile.noLikedSubtitle')} icon={<Heart size={36} className="text-gray-600" />} />
          ) : (
            <div className="space-y-3">
              {likedPosts.map((post) => (
                <PostCard key={`liked-${post.id}`} post={post} onNavigate={navigate} onDeleted={(id) => setLikedPosts((prev) => prev.filter((p) => p.id !== id))} onLikeToggled={handleLikeToggled} />
              ))}
            </div>
          )
        ) : (
          <EmptyState title={t('profile.likesHiddenTitle')} subtitle={t('profile.likesHiddenSubtitle')} icon={<Lock size={36} className="text-gray-600" />} />
        )
      ) : profileTab === 'reposts' ? (
        canSeeReposts ? (
          (repostedPosts.length === 0 && repostedFeels.length === 0) ? (
              <EmptyState title={t('profile.noRepostsTitle')} subtitle={t('profile.noRepostsSubtitle')} icon={<Repeat2 size={36} className="text-gray-600" />} />
            ) : (
              <div className="space-y-3">
                {repostedFeels.map((feel) => <div key={`feel-repost-${feel.id}`} className="card overflow-hidden"><video src={feel.video_url} controls playsInline className="w-full max-h-[520px] bg-black object-contain" /><div className="p-3"><p className="text-sm font-semibold text-white">{feel.author?.display_name ?? '@user'}</p><p className="text-xs text-gray-500">@{feel.author?.username ?? 'user'}</p>{feel.caption && <p className="text-sm text-gray-300 mt-2">{feel.caption}</p>}</div></div>)}
                {repostedPosts.map((post) => <PostCard key={`repost-${post.id}`} post={post} onNavigate={navigate} onDeleted={(id) => setRepostedPosts((prev) => prev.filter((p) => p.id !== id))} onLikeToggled={handleLikeToggled} />)}
              </div>
            )
        ) : (
          <EmptyState title={t('profile.repostsHiddenTitle')} subtitle={t('profile.repostsHiddenSubtitle')} icon={<Lock size={36} className="text-gray-600" />} />
        )
      ) : posts.length === 0 ? (
        <EmptyState title={t('profile.noPostsTitle')} subtitle={isOwnProfile ? t('profile.noPostsYourSubtitle') : t('profile.noPostsSubtitle')} />
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} onNavigate={navigate} onDeleted={handleDeleted} onLikeToggled={handleLikeToggled} />
          ))}
        </div>
      )}

      {showCreator && profile && (
        <StoryCreator
          userId={profile.id}
          onCreated={(story) => { setStories((prev) => [...prev, story]); setShowCreator(false); }}
          onClose={() => setShowCreator(false)}
        />
      )}

      {viewerOpen && stories.length > 0 && (
        <StoryViewer
          stories={stories}
          initialIndex={viewerIndex}
          currentUserId={user?.id}
          authorProfile={profile}
          onClose={() => setViewerOpen(false)}
          onDelete={(id) => setStories((prev) => prev.filter((s) => s.id !== id))}
          onStoriesViewed={(viewedIds) => setStoryViewedIds((prev) => new Set([...prev, ...viewedIds]))}
          navigate={navigate}
        />
      )}
    </div>
  );
}
