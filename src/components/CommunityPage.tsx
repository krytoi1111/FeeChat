import { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowLeft, Calendar, Loader2, Users, UserPlus, UserCheck, Settings, ImagePlus, X, Trash2, MoreHorizontal, MessageCircle, Send, Lock, Inbox } from 'lucide-react';
import type { Community, CommunityPost as CPost, CommunityChatMessage } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  getCommunityByUsername,
  joinCommunity,
  leaveCommunity,
  getCommunityPosts,
  createCommunityPost,
  deleteCommunityPost,
  uploadCommunityPostImage,
  requestJoinCommunity,
  checkHasPendingRequest,
  getCommunityChatMessages,
  sendCommunityChatMessage,
  deleteCommunityChatMessage,
} from '@/lib/api';
import { compressImage, validateImageFile } from '@/lib/image';
import { formatDate, formatCount, timeAgo } from '@/lib/format';
import { Avatar, EmptyState, Spinner, CommunityVerifiedBadge, Badges, HashtagText } from '@/components/ui';

interface CommunityPageProps {
  username: string;
  navigate: (path: string) => void;
}

export function CommunityPage({ username, navigate }: CommunityPageProps) {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [community, setCommunity] = useState<Community | null>(null);
  const [posts, setPosts] = useState<CPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinLoading, setJoinLoading] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [tab, setTab] = useState<'posts' | 'chat'>('posts');

  // Composer state
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Chat state
  const [chatMessages, setChatMessages] = useState<CommunityChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isMember = community?.my_role !== null && community?.my_role !== undefined;
  const isStaff = community?.my_role === 'owner' || community?.my_role === 'admin' || community?.my_role === 'moderator';
  const canPost = isMember && isStaff;
  const canManage = community?.my_role === 'owner' || community?.my_role === 'admin';
  const isPrivateCommunity = community?.is_private === true;
  const canViewContent = !isPrivateCommunity || isMember;

  const load = useCallback(async () => {
    setLoading(true);
    const comm = await getCommunityByUsername(username, user?.id);
    setCommunity(comm);
    if (comm) {
      if (user && !comm.my_role && comm.is_private) {
        const pending = await checkHasPendingRequest(comm.id, user.id);
        setRequestSent(pending);
      }
      if (comm.is_private !== true || comm.my_role) {
        const p = await getCommunityPosts(comm.id);
        setPosts(p);
      }
    }
    setLoading(false);
  }, [username, user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Load chat when tab switches
  const loadChat = useCallback(async () => {
    if (!community || !isMember) return;
    setChatLoading(true);
    const msgs = await getCommunityChatMessages(community.id);
    setChatMessages(msgs);
    setChatLoading(false);
  }, [community, isMember]);

  useEffect(() => {
    if (tab === 'chat' && community && isMember) {
      loadChat();
      const interval = setInterval(loadChat, 5000);
      return () => clearInterval(interval);
    }
  }, [tab, community, isMember, loadChat]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleJoinLeave = async () => {
    if (!community || !user || joinLoading) return;
    setJoinLoading(true);
    if (isMember) {
      const ok = await leaveCommunity(community.id, user.id);
      if (ok) {
        setCommunity({ ...community, my_role: null, member_count: Math.max(0, (community.member_count ?? 1) - 1) });
        setPosts([]);
      }
    } else if (isPrivateCommunity) {
      const ok = await requestJoinCommunity(community.id, user.id);
      if (ok) setRequestSent(true);
    } else {
      const ok = await joinCommunity(community.id, user.id);
      if (ok) {
        setCommunity({ ...community, my_role: 'member', member_count: (community.member_count ?? 0) + 1 });
        const p = await getCommunityPosts(community.id);
        setPosts(p);
      }
    }
    setJoinLoading(false);
  };

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file, t);
    if (err) { setComposerError(err); return; }
    setComposerError(null);
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handlePost = async () => {
    if (!community || !user || !content.trim() || submitting) return;
    setSubmitting(true);
    setComposerError(null);
    try {
      let imageUrl: string | null = null;
      if (imageFile) {
        const blob = await compressImage(imageFile);
        imageUrl = await uploadCommunityPostImage(user.id, blob);
      }
      const post = await createCommunityPost(community.id, user.id, content, imageUrl);
      if (post) {
        setPosts((prev) => [post, ...prev]);
        setContent('');
        removeImage();
      } else {
        setComposerError(t('community.errCreatePost'));
      }
    } catch {
      setComposerError(t('community.errCreatePost'));
    }
    setSubmitting(false);
  };

  const handleDeletePost = async (id: string) => {
    const ok = await deleteCommunityPost(id);
    if (ok) setPosts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSendChat = async () => {
    if (!community || !chatText.trim() || chatSending) return;
    setChatSending(true);
    const msg = await sendCommunityChatMessage(community.id, chatText.trim());
    if (msg) {
      setChatMessages((prev) => [...prev, msg]);
      setChatText('');
    }
    setChatSending(false);
  };

  const handleDeleteChatMsg = async (id: string) => {
    const ok = await deleteCommunityChatMessage(id);
    if (ok) setChatMessages((prev) => prev.filter((m) => m.id !== id));
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  if (!community) {
    return (
      <EmptyState
        title={t('community.notFoundTitle')}
        subtitle={t('community.notFoundSubtitle', { username })}
        action={<button onClick={() => navigate('/communities')} className="btn-ghost">{t('community.back')}</button>}
      />
    );
  }

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate('/communities')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('community.back')}
      </button>

      {/* Community Profile Header */}
      <div className="card overflow-hidden mb-4">
        <div className="relative h-32 sm:h-48 bg-gradient-to-br from-brand-purple via-brand-violet to-brand-blue">
          {community.banner_url && <img src={community.banner_url} alt="banner" className="w-full h-full object-cover" />}
          {isPrivateCommunity && (
            <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm text-xs text-white">
              <Lock size={12} /> {t('community.private')}
            </div>
          )}
        </div>

        <div className="px-4 sm:px-6 pb-5">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-4 -mt-12 sm:-mt-16">
            <div className="ring-4 ring-ink-900 rounded-full relative z-10 self-start">
              <Avatar src={community.avatar_url} username={community.username} size="2xl" />
            </div>
            <div className="flex gap-2 flex-wrap">
              {canManage && (
                <button onClick={() => navigate(`/community/${community.username}/settings`)} className="btn-ghost">
                  <Settings size={16} /> {t('community.settings')}
                </button>
              )}
              {isStaff && isPrivateCommunity && (
                <button onClick={() => navigate(`/community/${community.username}/requests`)} className="btn-ghost">
                  <Inbox size={16} /> {t('community.requests')}
                </button>
              )}
              {user && (
                <button
                  onClick={handleJoinLeave}
                  disabled={joinLoading}
                  className={isMember ? 'btn-ghost' : 'btn-primary'}
                >
                  {joinLoading ? <Loader2 size={16} className="animate-spin" /> :
                    isMember ? <><UserCheck size={16} /> {t('community.joined')}</> :
                    requestSent ? <><UserCheck size={16} /> {t('community.requestSent')}</> :
                    <><UserPlus size={16} /> {t('community.join')}</>
                  }
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-xl font-bold">{community.display_name}</h1>
              {community.verified && <CommunityVerifiedBadge size={18} />}
            </div>
            <p className="text-gray-500 text-sm">@{community.username}</p>

            {community.description && (
              <p className="mt-3 text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">{community.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4">
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <Users size={14} />
                <span className="font-semibold text-white">{formatCount(community.member_count ?? 0)}</span>
                <span>{t('community.memberCount')}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <Calendar size={14} />
                <span>{t('community.joinedDate', { date: formatDate(community.created_at, lang) })}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Private community: non-members see locked message */}
      {!canViewContent ? (
        <div className="card p-8 text-center">
          <Lock size={40} className="text-gray-600 mx-auto mb-3" />
          <p className="text-sm text-gray-400">{t('community.privateLocked')}</p>
          {requestSent && (
            <p className="text-xs text-green-400 mt-2">{t('community.requestSentHint')}</p>
          )}
        </div>
      ) : (
        <>
          {/* Tabs */}
          {isMember && (
            <div className="flex gap-1 p-1 rounded-xl bg-white/[0.03] mb-4">
              <button onClick={() => setTab('posts')} className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${tab === 'posts' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
                {t('community.posts')}
              </button>
              <button onClick={() => setTab('chat')} className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${tab === 'chat' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}>
                {t('community.chat')}
              </button>
            </div>
          )}

          {/* Posts Tab */}
          {tab === 'posts' && (
            <>
              {/* Post Composer */}
              {canPost && user && (
                <div className="card p-4 mb-4">
                  <div className="flex gap-3">
                    <Avatar src={user.user_metadata?.avatar_url} username={user.email ?? '?'} size="md" />
                    <div className="flex-1 min-w-0">
                      <textarea
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        placeholder={t('community.postToCommunity')}
                        rows={2}
                        className="w-full bg-transparent text-white placeholder-gray-500 text-sm resize-none outline-none leading-relaxed"
                        maxLength={500}
                      />
                      {imagePreview && (
                        <div className="relative mt-2 rounded-xl overflow-hidden bg-black/20">
                          <img src={imagePreview} alt="preview" className="max-h-72 w-full object-contain rounded-xl" />
                          <button onClick={removeImage} className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 transition-colors">
                            <X size={16} />
                          </button>
                        </div>
                      )}
                      {composerError && <p className="text-red-400 text-xs mt-2">{composerError}</p>}
                      <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/[0.06]">
                        <div className="flex items-center gap-1">
                          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" onChange={handleSelectImage} className="hidden" />
                          <button onClick={() => fileRef.current?.click()} className="p-2 rounded-lg text-gray-400 hover:text-brand-violet hover:bg-brand-violet/10 transition-all" title={t('community.attachImage')}>
                            <ImagePlus size={18} />
                          </button>
                          <span className="text-xs text-gray-500">{content.length}/500</span>
                        </div>
                        <button onClick={handlePost} disabled={!content.trim() || submitting} className="btn-primary">
                          {submitting ? <Loader2 size={16} className="animate-spin" /> : t('community.post')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Posts */}
              <h2 className="text-sm font-semibold text-gray-400 mt-6 mb-3 px-1">{t('community.posts')}</h2>
              {posts.length === 0 ? (
                <EmptyState title={t('community.noPostsTitle')} subtitle={t('community.noPostsSubtitle')} />
              ) : (
                <div className="space-y-3">
                  {posts.map((post) => (
                    <CommunityPostCard
                      key={post.id}
                      post={post}
                      canDelete={canManage || post.user_id === user?.id}
                      onDelete={handleDeletePost}
                      navigate={navigate}
                      t={t}
                      lang={lang}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {/* Chat Tab */}
          {tab === 'chat' && isMember && (
            <div className="card flex flex-col overflow-hidden" style={{ minHeight: '400px' }}>
              <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ minHeight: '300px', maxHeight: '60vh' }}>
                {chatLoading ? (
                  <div className="flex justify-center py-8">
                    <Spinner className="w-6 h-6" />
                  </div>
                ) : chatMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center py-8">
                    <MessageCircle size={36} className="text-gray-600 mb-3" />
                    <p className="text-sm text-gray-400">{t('community.chatEmpty')}</p>
                  </div>
                ) : (
                  chatMessages.map((msg) => {
                    const isMine = msg.sender_id === user?.id;
                    const canDeleteMsg = isMine || isStaff;
                    return (
                      <div key={msg.id} className={`flex gap-2.5 ${isMine ? 'flex-row-reverse' : ''} animate-fade-in group`}>
                        {msg.sender && !isMine ? (
                          <Avatar src={msg.sender.avatar_url} username={msg.sender.username} size="sm" frameStyle={msg.sender.frame_style} />
                        ) : (
                          <div className="w-9 h-9 flex-shrink-0" />
                        )}
                        <div className={`max-w-[75%] ${isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                          <span className="text-xs font-semibold text-gray-400 px-1 mb-1">
                            {isMine ? (t('chat.you')) : (msg.sender?.display_name ?? '')}
                          </span>
                          <div className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                            isMine
                              ? 'bg-brand-violet text-white rounded-br-md'
                              : 'bg-white/[0.06] text-gray-200 rounded-bl-md'
                          }`}>
                            {msg.content}
                          </div>
                          <div className="flex items-center gap-2 mt-1 px-1">
                            <span className="text-[10px] text-gray-600">{timeAgo(msg.created_at, lang)}</span>
                            {canDeleteMsg && (
                              <button
                                onClick={() => handleDeleteChatMsg(msg.id)}
                                className="text-[10px] text-gray-600 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Chat Input */}
              <div className="border-t border-white/[0.06] p-3 flex gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendChat(); } }}
                  placeholder={
                    community.chat_enabled === false && !isStaff
                      ? t('community.chatDisabled')
                      : t('community.chatPlaceholder')
                  }
                  className="input-field flex-1"
                  disabled={chatSending || (community.chat_enabled === false && !isStaff)}
                  maxLength={1000}
                />
                <button
                  onClick={handleSendChat}
                  disabled={!chatText.trim() || chatSending || (community.chat_enabled === false && !isStaff)}
                  className="btn-primary"
                >
                  {chatSending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CommunityPostCard({
  post, canDelete, onDelete, navigate, t, lang,
}: {
  post: CPost;
  canDelete: boolean;
  onDelete: (id: string) => void;
  navigate: (path: string) => void;
  t: (key: import('@/lib/i18n').TKey, vars?: Record<string, string | number>) => string;
  lang: string;
}) {
  const [showMenu, setShowMenu] = useState(false);
  const goProfile = () => navigate(`/profile/${post.author?.username}`);

  return (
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
            <span className="text-gray-500 text-xs">{timeAgo(post.created_at, lang as 'en' | 'ru')}</span>
            {canDelete && (
              <div className="ml-auto relative">
                <button onClick={() => setShowMenu(!showMenu)} className="p-1 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors">
                  <MoreHorizontal size={16} />
                </button>
                {showMenu && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)} />
                    <div className="absolute right-0 top-8 z-20 glass-strong rounded-xl py-1 w-36 animate-scale-in">
                      <button onClick={() => { onDelete(post.id); setShowMenu(false); }} className="w-full px-3 py-2 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-2 transition-colors">
                        <Trash2 size={14} /> {t('community.deletePost')}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
          <p className="mt-1 text-sm text-gray-200 leading-relaxed whitespace-pre-wrap break-words">
            <HashtagText text={post.content} onHashtagClick={(tag) => navigate(`/hashtag/${tag}`)} />
          </p>
          {post.image_url && (
            <div className="mt-3 rounded-xl overflow-hidden bg-black/20">
              <img src={post.image_url} alt="post" className="w-full max-h-[600px] object-contain hover:scale-[1.01] transition-transform duration-300 rounded-xl" loading="lazy" />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
