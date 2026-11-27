import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Hash } from 'lucide-react';
import type { Post } from '@/lib/types';
import { getPostsByHashtag } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Spinner, EmptyState } from '@/components/ui';
import { PostCard } from '@/components/PostCard';

interface HashtagPageProps {
  tag: string;
  navigate: (path: string) => void;
}

export function HashtagPage({ tag, navigate }: HashtagPageProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const data = await getPostsByHashtag(tag, user?.id);
    setPosts(data);
    setLoading(false);
  }, [tag, user?.id]);

  useEffect(() => {
    load();
  }, [load]);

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

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate('/home')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('hashtag.back')}
      </button>

      <div className="flex items-center gap-2 mb-6 px-1">
        <div className="w-10 h-10 rounded-xl bg-brand-violet/10 flex items-center justify-center">
          <Hash size={22} className="text-brand-violet" />
        </div>
        <div>
          <h1 className="text-xl font-bold">#{tag}</h1>
          <p className="text-xs text-gray-500">{posts.length} {posts.length === 1 ? t('hashtag.postsSingular') : t('hashtag.posts')}</p>
        </div>
      </div>

      {posts.length === 0 ? (
        <EmptyState
          title={t('hashtag.noPostsTitle')}
          subtitle={t('hashtag.noPostsSubtitle', { tag })}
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
        </div>
      )}
    </div>
  );
}
