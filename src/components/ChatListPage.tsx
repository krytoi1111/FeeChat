import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, MessageCircle, Users } from 'lucide-react';
import type { Conversation, Profile } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getConversations, getFriends } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { Avatar, EmptyState, Spinner, Badges } from '@/components/ui';
import { supabase } from '@/lib/supabase';

interface ChatListPageProps {
  navigate: (path: string) => void;
}

export function ChatListPage({ navigate }: ChatListPageProps) {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [convs, frnds] = await Promise.all([
      getConversations(),
      user ? getFriends(user.id) : Promise.resolve([]),
    ]);
    setConversations(convs);
    setFriends(frnds);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();

    const channel = supabase
      .channel('chat-list')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        () => { load(); },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => { load(); },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'follows' },
        () => { load(); },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [load]);

  // Friends who already have a conversation — don't duplicate them
  const conversationUserIds = new Set(conversations.map((c) => c.other_user.id));
  const friendsWithoutConv = friends.filter((f) => !conversationUserIds.has(f.id));

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate('/home')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('chat.back')}
      </button>

      <div className="flex items-center gap-2 mb-6 px-1">
        <MessageCircle size={24} className="text-brand-violet" />
        <h1 className="text-2xl font-bold">{t('chat.title')}</h1>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="w-8 h-8" />
        </div>
      ) : conversations.length === 0 && friendsWithoutConv.length === 0 ? (
        <EmptyState
          title={t('chat.noConversations')}
          subtitle={t('chat.noConversationsHint')}
          icon={<MessageCircle size={36} className="text-gray-600" />}
        />
      ) : (
        <div className="space-y-2">
          {/* Existing conversations */}
          {conversations.map((conv) => {
            const other = conv.other_user;
            const lastMsg = conv.last_message;
            const isLastMine = lastMsg?.sender_id === user?.id;
            const lastMsgText = lastMsg
              ? (lastMsg as { image_url?: string | null }).image_url
                ? '📷'
                : lastMsg.content
              : '';
            return (
              <button
                key={conv.id}
                onClick={() => navigate(`/chat/${conv.id}`)}
                className="w-full card p-3.5 flex items-center gap-3 hover:bg-white/[0.04] transition-all text-left"
              >
                <Avatar src={other.avatar_url} username={other.username} size="md" frameStyle={other.frame_style} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-sm text-white truncate">{other.display_name}</span>
                      {other.badges && other.badges.length > 0 && <Badges badges={other.badges} size={12} />}
                    </div>
                    <span className="text-xs text-gray-600 flex-shrink-0">
                      {lastMsg ? timeAgo(lastMsg.created_at, lang) : timeAgo(conv.created_at, lang)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-sm text-gray-500 truncate">
                      {lastMsg ? (isLastMine ? `${t('chat.you')}: ` : '') + lastMsgText : t('chat.newConversation')}
                    </p>
                    {conv.unread_count > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-brand-violet text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                        {conv.unread_count > 99 ? '99+' : conv.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Friends without conversations */}
          {friendsWithoutConv.length > 0 && (
            <>
              <div className="flex items-center gap-2 px-1 pt-4 pb-2">
                <Users size={16} className="text-gray-500" />
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{t('chat.friends')}</span>
              </div>
              {friendsWithoutConv.map((friend) => (
                <button
                  key={friend.id}
                  onClick={() => navigate(`/new-chat/${friend.username}`)}
                  className="w-full card p-3.5 flex items-center gap-3 hover:bg-white/[0.04] transition-all text-left"
                >
                  <Avatar src={friend.avatar_url} username={friend.username} size="md" frameStyle={friend.frame_style} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-sm text-white truncate">{friend.display_name}</span>
                      {friend.badges && friend.badges.length > 0 && <Badges badges={friend.badges} size={12} />}
                    </div>
                    <p className="text-sm text-gray-500 truncate mt-0.5">@{friend.username}</p>
                  </div>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
