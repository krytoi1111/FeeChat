import { useState } from 'react';
import { Heart, MessageCircle, Trash2, MoreHorizontal, Share2, X, Send, Loader2, Check, Repeat2, Play, Eye, EyeOff } from 'lucide-react';
import type { Post, Profile } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { toggleLike, toggleRepost, deletePost, getFriends, createConversation, sendMessage, adminSetPostHidden } from '@/lib/api';
import { timeAgo, formatCount } from '@/lib/format';
import { Avatar, Badges, HashtagText } from './ui';
import { AudioPlayer } from './VoiceRecorder';
import { PhotoGallery } from './PhotoGallery';

interface PostCardProps {
  post: Post;
  onNavigate: (path: string) => void;
  onDeleted?: (id: string) => void;
  onLikeToggled?: (postId: string, liked: boolean) => void;
}

export function PostCard({ post, onNavigate, onDeleted, onLikeToggled }: PostCardProps) {
  const { user, profile } = useAuth();
  const { t, lang } = useI18n();
  const [liked, setLiked] = useState(post.liked_by_me ?? false);
  const [likeCount, setLikeCount] = useState(post.like_count ?? 0);
  const [reposted, setReposted] = useState(post.reposted_by_me ?? false);
  const [repostCount, setRepostCount] = useState(post.repost_count ?? 0);
  const [hidden, setHidden] = useState(post.is_hidden ?? false);
  const [showMenu, setShowMenu] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<Set<string>>(new Set());
  const isOwner = user?.id === post.user_id;
  const isAdmin = profile?.role === 'owner' || profile?.role === 'moderator';

  const handleLike = async () => {
    if (!user) return;
    const newLiked = !liked;
    setLiked(newLiked);
    setLikeCount((c) => c + (newLiked ? 1 : -1));
    onLikeToggled?.(post.id, newLiked);
    const result = await toggleLike(post.id, user.id, liked);
    if (result !== newLiked) {
      setLiked(result);
      setLikeCount((c) => c + (result ? 1 : -1));
      onLikeToggled?.(post.id, result);
    }
  };

  const handleDelete = async () => {
    setShowMenu(false);
    const ok = await deletePost(post.id);
    if (ok) onDeleted?.(post.id);
  };

  const handleRepost = async () => {
    if (!user) return;
    const newReposted = !reposted;
    setReposted(newReposted);
    setRepostCount((c) => c + (newReposted ? 1 : -1));
    const result = await toggleRepost(post.id, user.id, reposted);
    if (result !== newReposted) {
      setReposted(result);
      setRepostCount((c) => c + (result ? 1 : -1));
    }
  };

  const handleToggleHidden = async () => {
    setShowMenu(false);
    const newHidden = !hidden;
    const ok = await adminSetPostHidden(post.id, newHidden);
    if (ok) setHidden(newHidden);
  };

  const handleShare = async () => {
    if (!user) return;
    setShareOpen(true);
    setFriendsLoading(true);
    const f = await getFriends(user.id);
    setFriends(f);
    setFriendsLoading(false);
  };

  const handleShareToFriend = async (friend: Profile) => {
    if (!user || sendingTo) return;
    setSendingTo(friend.id);
    const conv = await createConversation(friend.username);
    if (conv.success && conv.conversationId) {
      const msg = await sendMessage(conv.conversationId, '', post.id);
      if (msg) {
        setSentTo((prev) => new Set(prev).add(friend.id));
      }
    }
    setSendingTo(null);
  };

  const goProfile = () => onNavigate(`/profile/${post.author?.username}`);
  const goPost = () => onNavigate(`/post/${post.id}`);

  return (
    <>
      <article className="card p-4 hover:bg-white/[0.06] transition-colors animate-fade-in">
        <div className="flex gap-3">
          <Avatar src={post.author?.avatar_url} username={post.author?.username ?? '?'} size="md" onClick={goProfile} frameStyle={post.author?.frame_style} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <button onClick={goProfile} className="font-semibold text-sm text-white hover:underline truncate">
                {post.author?.display_name}
              </button>
              {((post.author?.badges && post.author.badges.length > 0)) && <Badges badges={post.author.badges} size={14} />}
              <span className="text-gray-600 text-xs">·</span>
              <span className="text-gray-500 text-xs">{timeAgo(post.created_at, lang)}</span>
              {isOwner && (
                <div className="ml-auto relative">
                  <button
                    onClick={() => setShowMenu(!showMenu)}
                    className="p-1 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <MoreHorizontal size={16} />
                  </button>
                  {showMenu && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)} />
                      <div className="absolute right-0 top-8 z-20 glass-strong rounded-xl py-1 w-36 animate-scale-in">
                        <button
                          onClick={handleDelete}
                          className="w-full px-3 py-2 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-2 transition-colors"
                        >
                          <Trash2 size={14} /> {t('post.delete')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
              {isAdmin && !isOwner && (
                <div className="ml-auto relative">
                  <button
                    onClick={() => setShowMenu(!showMenu)}
                    className="p-1 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <MoreHorizontal size={16} />
                  </button>
                  {showMenu && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)} />
                      <div className="absolute right-0 top-8 z-20 glass-strong rounded-xl py-1 w-36 animate-scale-in">
                        <button
                          onClick={handleToggleHidden}
                          className={`w-full px-3 py-2 text-left text-sm hover:bg-white/10 flex items-center gap-2 transition-colors ${hidden ? 'text-green-400' : 'text-amber-400'}`}
                        >
                          {hidden ? <><Eye size={14} /> {t('post.unhide')}</> : <><EyeOff size={14} /> {t('post.hide')}</>}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
              {hidden && <span className="ml-auto flex items-center gap-1 text-[10px] text-amber-400"><EyeOff size={12} /> {t('post.hiddenBadge')}</span>}
            </div>

            <div onClick={goPost} className="cursor-pointer">
              {post.content && (
                <p className="mt-1 text-sm text-gray-200 leading-relaxed whitespace-pre-wrap break-words">
                  <HashtagText text={post.content} onHashtagClick={(tag) => onNavigate(`/hashtag/${tag}`)} />
                </p>
              )}
              {post.audio_url && (
                <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                  <AudioPlayer audioUrl={post.audio_url} duration={post.audio_duration} />
                </div>
              )}
              {(post.image_urls && post.image_urls.length > 0) ? (
                <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                  <PhotoGallery images={post.image_urls} />
                </div>
              ) : post.image_url ? (
                <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                  <PhotoGallery images={[post.image_url]} />
                </div>
              ) : null}
              {post.video_url && (
                <div className="mt-3 rounded-xl overflow-hidden bg-black/20" onClick={(e) => e.stopPropagation()}>
                  <video
                    src={post.video_url}
                    controls
                    playsInline
                    className="w-full max-h-[600px] rounded-xl"
                    preload="metadata"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-6 mt-3">
              <button
                onClick={handleLike}
                className={`flex items-center gap-1.5 text-xs transition-all hover:scale-105 ${liked ? 'text-red-400' : 'text-gray-500 hover:text-red-400'}`}
              >
                <Heart size={16} className={liked ? 'fill-current' : ''} />
                <span>{formatCount(likeCount)}</span>
              </button>
              <button
                onClick={goPost}
                className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-brand-violet transition-all hover:scale-105"
              >
                <MessageCircle size={16} />
                <span>{formatCount(post.comment_count ?? 0)}</span>
              </button>
              <button
                onClick={handleRepost}
                className={`flex items-center gap-1.5 text-xs transition-all hover:scale-105 ${reposted ? 'text-green-400' : 'text-gray-500 hover:text-green-400'}`}
              >
                <Repeat2 size={16} className={reposted ? 'fill-current' : ''} />
                <span>{formatCount(repostCount)}</span>
              </button>
              <button
                onClick={handleShare}
                className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-brand-violet transition-all hover:scale-105"
              >
                <Share2 size={16} />
              </button>
            </div>
          </div>
        </div>
      </article>

      {shareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setShareOpen(false)}>
          <div className="card p-5 max-w-md w-full max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">{t('share.title')}</h2>
              <button onClick={() => setShareOpen(false)} className="text-gray-500 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 mb-4">
              {friendsLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 size={24} className="animate-spin text-gray-500" />
                </div>
              ) : friends.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-sm text-gray-500">{t('share.noFriends')}</p>
                </div>
              ) : (
                friends.map((friend) => {
                  const isSent = sentTo.has(friend.id);
                  const isSending = sendingTo === friend.id;
                  return (
                    <button
                      key={friend.id}
                      onClick={() => !isSent && !isSending && handleShareToFriend(friend)}
                      disabled={isSent || isSending}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-all text-left ${
                        isSent ? 'bg-green-500/10 ring-1 ring-green-500/20' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <Avatar src={friend.avatar_url} username={friend.username} size="sm" frameStyle={friend.frame_style} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-medium text-white truncate">{friend.display_name}</p>
                          {friend.badges && friend.badges.length > 0 && <Badges badges={friend.badges} size={12} />}
                        </div>
                        <p className="text-xs text-gray-500 truncate">@{friend.username}</p>
                      </div>
                      {isSent ? (
                        <Check size={18} className="text-green-400 flex-shrink-0" />
                      ) : isSending ? (
                        <Loader2 size={18} className="animate-spin text-gray-500 flex-shrink-0" />
                      ) : (
                        <Send size={16} className="text-gray-500 flex-shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
