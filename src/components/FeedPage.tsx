import { useState, useEffect, useCallback } from 'react';
import { Home, Users, Loader2, X, ChevronLeft, ChevronRight, Trash2, Send } from 'lucide-react';
import type { Post, Story, Profile } from '@/lib/types';
import { getFeed, getFollowingFeed, deleteStory, markStoryViewed } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { PostComposer } from '@/components/PostComposer';
import { PostCard } from '@/components/PostCard';
import { EmptyState, Spinner, Avatar, Badges } from '@/components/ui';
import { StoriesBar } from '@/components/StoriesBar';
import { storyTimeAgo } from '@/lib/format';
import { useRef } from 'react';

interface FeedPageProps {
  navigate: (path: string) => void;
}

export function FeedPage({ navigate }: FeedPageProps) {
  const { user, profile } = useAuth();
  const { t } = useI18n();
  const [feed, setFeed] = useState<'home' | 'following'>('home');
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [storyViewerStories, setStoryViewerStories] = useState<Story[]>([]);
  const [storyViewerIndex, setStoryViewerIndex] = useState(0);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);

  const loadFeed = useCallback(async (reset: boolean = false) => {
    if (reset) {
      setLoading(true);
      setPosts([]);
      setCursor(null);
    }

    if (feed === 'following' && user) {
      const { posts: newPosts, nextCursor } = await getFollowingFeed(user.id, reset ? undefined : cursor ?? undefined, user.id);
      setPosts((prev) => reset ? newPosts : [...prev, ...newPosts]);
      setCursor(nextCursor);
    } else {
      const { posts: newPosts, nextCursor } = await getFeed(reset ? undefined : cursor ?? undefined, user?.id);
      setPosts((prev) => reset ? newPosts : [...prev, ...newPosts]);
      setCursor(nextCursor);
    }

    setLoading(false);
    setLoadingMore(false);
  }, [feed, user, cursor]);

  useEffect(() => {
    loadFeed(true);
  }, [feed]);

  const handlePosted = (post: Post) => {
    setPosts((prev) => [post, ...prev]);
  };

  const handleDeleted = (id: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleLikeToggled = (postId: string, liked: boolean) => {
    setPosts((prev) => prev.map((p) =>
      p.id === postId
        ? { ...p, liked_by_me: liked, like_count: (p.like_count ?? 0) + (liked ? 1 : -1) }
        : p
    ));
  };

  const loadMore = () => {
    if (cursor && !loadingMore) {
      setLoadingMore(true);
      loadFeed(false);
    }
  };

  const openStoryViewer = (stories: Story[], index: number, _authorId: string) => {
    setStoryViewerStories(stories);
    setStoryViewerIndex(index);
    setStoryViewerOpen(true);
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4 px-1">{t('feed.home')}</h1>

      {/* Stories bar */}
      <StoriesBar
        onOpenViewer={openStoryViewer}
        onOpenCreator={() => navigate('/profile/' + (profile?.username ?? ''))}
      />

      {/* Feed Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-white/[0.03] mb-4">
        <button
          onClick={() => setFeed('home')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all ${
            feed === 'home' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <Home size={16} /> {t('feed.forYou')}
        </button>
        <button
          onClick={() => setFeed('following')}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all ${
            feed === 'following' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <Users size={16} /> {t('feed.following')}
        </button>
      </div>

      {!profile?.muted && (
        <div className="mb-4">
          <PostComposer onPosted={handlePosted} />
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="w-8 h-8" />
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          icon={feed === 'following' ? <Users size={48} /> : <Home size={48} />}
          title={feed === 'following' ? t('feed.noFollowingTitle') : t('feed.noPostsTitle')}
          subtitle={feed === 'following' ? t('feed.noFollowingSubtitle') : t('feed.noPostsSubtitle')}
        />
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onNavigate={navigate}
              onDeleted={handleDeleted}
              onLikeToggled={handleLikeToggled}
            />
          ))}
          {cursor && (
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="w-full py-4 text-sm text-gray-400 hover:text-white transition-colors flex items-center justify-center gap-2"
            >
              {loadingMore ? <Loader2 size={16} className="animate-spin" /> : t('feed.loadMore')}
            </button>
          )}
        </div>
      )}

      {storyViewerOpen && storyViewerStories.length > 0 && (
        <FeedStoryViewer
          stories={storyViewerStories}
          initialIndex={storyViewerIndex}
          currentUserId={user?.id}
          onClose={() => setStoryViewerOpen(false)}
          navigate={navigate}
        />
      )}
    </div>
  );
}

// ─── Inline Story Viewer for Feed ───────────────────────────────────────────
interface FeedStoryViewerProps {
  stories: Story[];
  initialIndex: number;
  currentUserId?: string;
  onClose: () => void;
  navigate: (path: string) => void;
}

function FeedStoryViewer({ stories, initialIndex, currentUserId, onClose, navigate }: FeedStoryViewerProps) {
  const [idx, setIdx] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replySent, setReplySent] = useState(false);
  const [timeDisplay, setTimeDisplay] = useState('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const story = stories[idx];
  const DURATION = story?.type === 'video' ? 30 : 5;

  const goNext = useCallback(() => {
    setProgress(0);
    setPaused(false);
    setReplyText('');
    setReplySent(false);
    if (idx < stories.length - 1) setIdx((i) => i + 1);
    else onClose();
  }, [idx, stories.length, onClose]);

  const goPrev = useCallback(() => {
    setProgress(0);
    setPaused(false);
    setReplyText('');
    setReplySent(false);
    if (idx > 0) setIdx((i) => i - 1);
  }, [idx]);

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

  // Mark story as viewed when it becomes active
  useEffect(() => {
    if (story && currentUserId && story.user_id !== currentUserId) {
      markStoryViewed(story.id);
    }
  }, [story, currentUserId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, onClose]);

  useEffect(() => {
    if (!story) return;
    const update = () => setTimeDisplay(storyTimeAgo(story.created_at, 'ru'));
    update();
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, [story]);

  if (!story) return null;

  const isOwn = story.user_id === currentUserId;
  const author = story.author;
  const authorName = author?.display_name ?? 'User';
  const authorUsername = author?.username ?? '';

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
        <button
          onClick={async () => {
            const ok = await deleteStory(story.id);
            if (ok) {
              if (stories.length <= 1) { onClose(); return; }
              if (idx >= stories.length - 1) setIdx(stories.length - 2);
            }
          }}
          className="p-1.5 rounded-lg hover:bg-white/10 text-white transition-colors flex-shrink-0"
        >
          <Trash2 size={14} />
        </button>
      )}
      <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 text-white transition-colors flex-shrink-0">
        <X size={18} />
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      {/* Desktop/Tablet layout */}
      <div className="hidden sm:flex items-center gap-4 lg:gap-6 xl:gap-10" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={goPrev}
          disabled={idx === 0}
          className="w-10 h-10 lg:w-11 lg:h-11 xl:w-12 xl:h-12 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-20 disabled:cursor-not-allowed flex items-center justify-center text-white transition-all flex-shrink-0"
        >
          <ChevronLeft size={24} />
        </button>

        <div
          className="relative overflow-hidden bg-ink-900 shadow-2xl"
          style={{ height: 'min(90vh, 700px)', aspectRatio: '9 / 16' }}
          onMouseDown={() => setPaused(true)}
          onMouseUp={() => setPaused(false)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-black/40 to-transparent z-10 pointer-events-none" />
          <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-black/40 to-transparent z-10 pointer-events-none" />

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

          <div className="absolute top-6 left-3 right-3 z-20 pt-1">
            {renderHeader()}
          </div>

          {renderContent()}
        </div>

        <button
          onClick={goNext}
          className="w-10 h-10 lg:w-11 lg:h-11 xl:w-12 xl:h-12 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all flex-shrink-0"
        >
          <ChevronRight size={24} />
        </button>
      </div>

      {/* Mobile layout */}
      <div
        className="sm:hidden fixed inset-0 flex flex-col"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-black/40 to-transparent z-10 pointer-events-none" />
        <div className="absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-black/40 to-transparent z-10 pointer-events-none" />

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

        <div className="absolute top-6 left-3 right-3 z-20" style={{ marginTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
          {renderHeader()}
        </div>

        <div className="flex-1 relative overflow-hidden">
          {renderContent()}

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
      </div>
    </div>
  );
}
