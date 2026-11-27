import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Heart, Loader2, Trash2, Send, CornerDownRight, Mic } from 'lucide-react';
import type { Post, Comment } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getPostById, getComments, createComment, deleteComment, toggleLike, toggleCommentLike, uploadCommentAudio, trackPostView } from '@/lib/api';
import { timeAgo, formatCount } from '@/lib/format';
import { Avatar, EmptyState, Spinner, Badges, HashtagText } from '@/components/ui';
import { AudioPlayer, VoiceRecorder } from '@/components/VoiceRecorder';
import { PhotoGallery } from '@/components/PhotoGallery';

interface PostDetailPageProps {
  postId: string;
  navigate: (path: string) => void;
}

export function PostDetailPage({ postId, navigate }: PostDetailPageProps) {
  const { user, profile } = useAuth();
  const { t, lang } = useI18n();
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentAudioBlob, setCommentAudioBlob] = useState<Blob | null>(null);
  const [commentAudioDuration, setCommentAudioDuration] = useState(0);
  const [commentAudioUrl, setCommentAudioUrl] = useState<string | null>(null);
  const [showCommentRecorder, setShowCommentRecorder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    const [p, c] = await Promise.all([
      getPostById(postId, user?.id),
      getComments(postId, user?.id),
    ]);
    setPost(p);
    setComments(c);
    if (p) {
      setLiked(p.liked_by_me ?? false);
      setLikeCount(p.like_count ?? 0);
    }
    setLoading(false);
  }, [postId, user?.id]);

  useEffect(() => { load(); }, [load]);

  // Track view once per post load (deduplicated by PK in post_views table)
  useEffect(() => {
    if (user && post && post.user_id !== user.id) {
      trackPostView(postId, user.id);
    }
  }, [postId, user, post]);

  const handleLike = async () => {
    if (!user || !post) return;
    const newLiked = !liked;
    setLiked(newLiked);
    setLikeCount((c) => c + (newLiked ? 1 : -1));
    const result = await toggleLike(post.id, user.id, liked);
    if (result !== newLiked) {
      setLiked(result);
      setLikeCount((c) => c + (result ? 1 : -1));
    }
  };

  const handleComment = async () => {
    if (!user || !profile || submitting) return;
    if (!commentText.trim() && !commentAudioBlob) return;
    setSubmitting(true);
    let audioUrl: string | null = null;
    if (commentAudioBlob) {
      audioUrl = await uploadCommentAudio(user.id, commentAudioBlob);
    }
    const c = await createComment(postId, user.id, commentText, undefined, audioUrl, commentAudioDuration || undefined);
    if (c) {
      setComments((prev) => [...prev, { ...c, replies: [] }]);
      setCommentText('');
      clearCommentAudio();
    }
    setSubmitting(false);
  };

  const clearCommentAudio = () => {
    if (commentAudioUrl) URL.revokeObjectURL(commentAudioUrl);
    setCommentAudioBlob(null);
    setCommentAudioDuration(0);
    setCommentAudioUrl(null);
  };

  const handleCommentVoiceReady = (blob: Blob, duration: number) => {
    clearCommentAudio();
    const url = URL.createObjectURL(blob);
    setCommentAudioBlob(blob);
    setCommentAudioDuration(duration);
    setCommentAudioUrl(url);
    setShowCommentRecorder(false);
  };

  const insertReply = (tree: Comment[], parentId: string, newReply: Comment): Comment[] =>
    tree.map((c) => {
      if (c.id === parentId) return { ...c, replies: [...(c.replies ?? []), newReply] };
      if (c.replies?.length) return { ...c, replies: insertReply(c.replies, parentId, newReply) };
      return c;
    });

  const handleReply = async (parentId: string, text: string, audioBlob?: Blob, audioDuration?: number): Promise<Comment | null> => {
    if (!user || !profile || submitting) return null;
    if (!text.trim() && !audioBlob) return null;
    setSubmitting(true);
    let audioUrl: string | null = null;
    if (audioBlob) {
      audioUrl = await uploadCommentAudio(user.id, audioBlob);
    }
    const c = await createComment(postId, user.id, text, parentId, audioUrl, audioDuration);
    if (c) setComments((prev) => insertReply(prev, parentId, { ...c, replies: [] }));
    setSubmitting(false);
    return c;
  };

  const updateComment = (tree: Comment[], id: string, updater: (c: Comment) => Comment): Comment[] =>
    tree.map((c) => {
      if (c.id === id) return updater(c);
      if (c.replies?.length) return { ...c, replies: updateComment(c.replies, id, updater) };
      return c;
    });

  const handleCommentLike = async (commentId: string, currentlyLiked: boolean) => {
    if (!user) return;
    const newLiked = !currentlyLiked;
    setComments((prev) => updateComment(prev, commentId, (c) => ({
      ...c, liked_by_me: newLiked, like_count: (c.like_count ?? 0) + (newLiked ? 1 : -1),
    })));
    await toggleCommentLike(commentId, user.id, currentlyLiked);
  };

  const handleDeleteComment = async (id: string) => {
    const ok = await deleteComment(id);
    if (ok) {
      setComments((prev) =>
        prev.filter((c) => c.id !== id).map((c) => ({ ...c, replies: (c.replies ?? []).filter((r) => r.id !== id) }))
      );
    }
  };

  if (loading) return <div className="flex justify-center py-16"><Spinner className="w-8 h-8" /></div>;

  if (!post) {
    return (
      <EmptyState
        title={t('post.notFoundTitle')}
        subtitle={t('post.notFoundSubtitle')}
        action={<button onClick={() => navigate('/home')} className="btn-ghost">{t('post.goHome')}</button>}
      />
    );
  }

  const goProfile = () => navigate(`/profile/${post.author?.username}`);

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate('/home')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('post.back')}
      </button>

      <article className="card p-4 mb-4">
        <div className="flex gap-3">
          <Avatar src={post.author?.avatar_url} username={post.author?.username ?? '?'} size="md" onClick={goProfile} frameStyle={post.author?.frame_style} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <button onClick={goProfile} className="font-semibold text-sm text-white hover:underline truncate">
                {post.author?.display_name}
              </button>
              {post.author?.badges && post.author.badges.length > 0 && <Badges badges={post.author.badges} size={14} />}
              <span className="text-gray-600 text-xs">·</span>
              <span className="text-gray-500 text-xs">{timeAgo(post.created_at, lang)}</span>
            </div>
            {post.content && (
              <p className="mt-1.5 text-sm text-gray-200 leading-relaxed whitespace-pre-wrap break-words">
                <HashtagText text={post.content} onHashtagClick={(tag) => navigate(`/hashtag/${tag}`)} />
              </p>
            )}
            {post.audio_url && (
              <div className="mt-3">
                <AudioPlayer audioUrl={post.audio_url} duration={post.audio_duration} />
              </div>
            )}
            {(post.image_urls && post.image_urls.length > 0) ? (
              <div className="mt-3">
                <PhotoGallery images={post.image_urls} />
              </div>
            ) : post.image_url ? (
              <div className="mt-3">
                <PhotoGallery images={[post.image_url]} />
              </div>
            ) : null}
            <div className="flex items-center gap-6 mt-3 pt-3 border-t border-white/[0.06]">
              <button
                onClick={handleLike}
                className={`flex items-center gap-1.5 text-xs transition-all hover:scale-105 ${liked ? 'text-red-400' : 'text-gray-500 hover:text-red-400'}`}
              >
                <Heart size={16} className={liked ? 'fill-current' : ''} />
                <span>{formatCount(likeCount)} {likeCount === 1 ? t('post.like') : t('post.likes')}</span>
              </button>
              <span className="text-xs text-gray-500">
                {formatCount(comments.length)} {comments.length === 1 ? t('post.comment') : t('post.comments')}
              </span>
            </div>
          </div>
        </div>
      </article>

      {profile && !profile.muted && (
        <div className="card p-4 mb-4">
          <div className="flex gap-3">
            <Avatar src={profile.avatar_url} username={profile.username} size="sm" frameStyle={profile.frame_style} />
            <div className="flex-1">
              <textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={t('post.writeComment')}
                rows={2}
                className="w-full bg-transparent text-white placeholder-gray-500 text-sm resize-none outline-none leading-relaxed"
                maxLength={500}
              />
              {commentAudioUrl && !showCommentRecorder && (
                <div className="mt-2 relative">
                  <AudioPlayer audioUrl={commentAudioUrl} duration={commentAudioDuration} />
                  <button
                    onClick={clearCommentAudio}
                    className="absolute top-2 right-8 text-xs text-gray-500 hover:text-red-400 transition-colors"
                  >✕</button>
                </div>
              )}
              {showCommentRecorder && (
                <div className="mt-2">
                  <VoiceRecorder onSend={handleCommentVoiceReady} onCancel={() => setShowCommentRecorder(false)} compact />
                </div>
              )}
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center gap-1">
                  {!commentAudioBlob && !showCommentRecorder && (
                    <button
                      onClick={() => setShowCommentRecorder(true)}
                      className="p-1.5 rounded-lg text-gray-500 hover:text-brand-violet hover:bg-brand-violet/10 transition-all"
                      title="Голосовой комментарий"
                    >
                      <Mic size={15} />
                    </button>
                  )}
                </div>
                <button
                  onClick={handleComment}
                  disabled={(!commentText.trim() && !commentAudioBlob) || submitting}
                  className="btn-primary text-xs"
                >
                  {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  {t('post.commentBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <h2 className="text-sm font-semibold text-gray-400 mb-3 px-1">{t('post.commentsHeading')}</h2>
      {comments.length === 0 ? (
        <EmptyState title={t('post.noCommentsTitle')} subtitle={t('post.noCommentsSubtitle')} />
      ) : (
        <div className="space-y-2">
          {comments.map((c) => (
            <div key={c.id} className="card p-3 animate-fade-in">
              <CommentNode
                comment={c}
                depth={0}
                userId={user?.id}
                navigate={navigate}
                onDelete={handleDeleteComment}
                onReply={handleReply}
                onLike={handleCommentLike}
                submitting={submitting}
                profile={profile}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface CommentNodeProps {
  comment: Comment;
  depth: number;
  userId?: string;
  navigate: (path: string) => void;
  onDelete: (id: string) => void;
  onReply: (parentId: string, text: string, audioBlob?: Blob, audioDuration?: number) => Promise<Comment | null>;
  onLike: (commentId: string, currentlyLiked: boolean) => void;
  submitting: boolean;
  profile: { username: string; avatar_url?: string | null; display_name: string; muted?: boolean; frame_style?: string | null } | null;
}

function CommentNode({ comment, depth, userId, navigate, onDelete, onReply, onLike, submitting, profile }: CommentNodeProps) {
  const { t, lang } = useI18n();
  const [showReplyInput, setShowReplyInput] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyAudioBlob, setReplyAudioBlob] = useState<Blob | null>(null);
  const [replyAudioDuration, setReplyAudioDuration] = useState(0);
  const [replyAudioUrl, setReplyAudioUrl] = useState<string | null>(null);
  const [showReplyRecorder, setShowReplyRecorder] = useState(false);

  const clearReplyAudio = () => {
    if (replyAudioUrl) URL.revokeObjectURL(replyAudioUrl);
    setReplyAudioBlob(null);
    setReplyAudioDuration(0);
    setReplyAudioUrl(null);
  };

  const handleReplyVoiceReady = (blob: Blob, duration: number) => {
    clearReplyAudio();
    setReplyAudioBlob(blob);
    setReplyAudioDuration(duration);
    setReplyAudioUrl(URL.createObjectURL(blob));
    setShowReplyRecorder(false);
  };

  const handleReplySubmit = async () => {
    const c = await onReply(comment.id, replyText, replyAudioBlob ?? undefined, replyAudioDuration || undefined);
    if (c) {
      setReplyText('');
      clearReplyAudio();
      setShowReplyInput(false);
    }
  };

  const indent = depth === 0 ? '' : 'ml-3 sm:ml-4';

  return (
    <div className={indent}>
      <div className="flex gap-3 relative">
        <Avatar
          src={comment.author?.avatar_url}
          username={comment.author?.username ?? '?'}
          size={depth === 0 ? 'sm' : 'xs'}
          onClick={() => navigate(`/profile/${comment.author?.username}`)}
          frameStyle={comment.author?.frame_style}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <button onClick={() => navigate(`/profile/${comment.author?.username}`)} className="font-semibold text-sm text-white hover:underline truncate">
              {comment.author?.display_name}
            </button>
            {comment.author?.badges && comment.author.badges.length > 0 && <Badges badges={comment.author.badges} size={14} />}
            <span className="text-gray-600 text-xs">·</span>
            <span className="text-gray-500 text-xs">{timeAgo(comment.created_at, lang)}</span>
            {userId === comment.user_id && (
              <button onClick={() => onDelete(comment.id)} className="ml-auto p-1 rounded text-gray-600 hover:text-red-400 transition-colors">
                <Trash2 size={13} />
              </button>
            )}
          </div>
          {comment.content && (
            <p className="mt-1 text-sm text-gray-200 leading-relaxed whitespace-pre-wrap break-words">{comment.content}</p>
          )}
          {comment.audio_url && (
            <div className="mt-2">
              <AudioPlayer audioUrl={comment.audio_url} duration={comment.audio_duration} compact />
            </div>
          )}
          <div className="flex items-center gap-4 mt-1.5">
            <button
              onClick={() => onLike(comment.id, comment.liked_by_me ?? false)}
              className={`flex items-center gap-1 text-xs transition-colors ${comment.liked_by_me ? 'text-red-400' : 'text-gray-500 hover:text-red-400'}`}
            >
              <Heart size={13} className={comment.liked_by_me ? 'fill-current' : ''} />
              {(comment.like_count ?? 0) > 0 && <span>{comment.like_count}</span>}
            </button>
            {profile && !profile.muted && (
              <button
                onClick={() => setShowReplyInput(!showReplyInput)}
                className="text-xs text-gray-500 hover:text-brand-violet transition-colors flex items-center gap-1"
              >
                <CornerDownRight size={12} />
                {t('post.reply')}
              </button>
            )}
          </div>

          {showReplyInput && profile && !profile.muted && (
            <div className="mt-3 flex gap-2 animate-fade-in">
              <Avatar src={profile.avatar_url} username={profile.username} size="xs" frameStyle={profile.frame_style} />
              <div className="flex-1">
                <textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={t('post.replyTo', { name: comment.author?.display_name ?? '' })}
                  rows={2}
                  className="w-full bg-white/[0.03] rounded-lg p-2 text-white placeholder-gray-500 text-sm resize-none outline-none leading-relaxed border border-white/[0.06] focus:border-brand-violet/30 transition-colors"
                  maxLength={500}
                  autoFocus
                />
                {replyAudioUrl && !showReplyRecorder && (
                  <div className="mt-2 relative">
                    <AudioPlayer audioUrl={replyAudioUrl} duration={replyAudioDuration} compact />
                    <button onClick={clearReplyAudio} className="absolute top-1 right-6 text-xs text-gray-500 hover:text-red-400">✕</button>
                  </div>
                )}
                {showReplyRecorder && (
                  <div className="mt-2">
                    <VoiceRecorder onSend={handleReplyVoiceReady} onCancel={() => setShowReplyRecorder(false)} compact />
                  </div>
                )}
                <div className="flex justify-between items-center gap-2 mt-2">
                  <div className="flex gap-1">
                    {!replyAudioBlob && !showReplyRecorder && (
                      <button
                        onClick={() => setShowReplyRecorder(true)}
                        className="p-1.5 rounded-lg text-gray-500 hover:text-brand-violet transition-colors"
                      >
                        <Mic size={13} />
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { setShowReplyInput(false); setReplyText(''); clearReplyAudio(); }} className="btn-ghost text-xs">
                      {t('post.cancel')}
                    </button>
                    <button
                      onClick={handleReplySubmit}
                      disabled={(!replyText.trim() && !replyAudioBlob) || submitting}
                      className="btn-primary text-xs"
                    >
                      {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      {t('post.reply')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {comment.replies && comment.replies.length > 0 && (
            <div className="mt-3 space-y-3 border-l-2 border-white/[0.06] pl-3 sm:pl-4">
              {comment.replies.map((reply) => (
                <CommentNode
                  key={reply.id}
                  comment={reply}
                  depth={depth + 1}
                  userId={userId}
                  navigate={navigate}
                  onDelete={onDelete}
                  onReply={onReply}
                  onLike={onLike}
                  submitting={submitting}
                  profile={profile}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
