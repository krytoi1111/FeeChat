import { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowLeft, Send, Loader2, LifeBuoy, LogOut, Search } from 'lucide-react';
import type { SupportChat, SupportMessage } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getAllSupportChats, getSupportMessages, sendSupportMessage, markChatMessagesRead } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { Avatar, Spinner, EmptyState, Badges } from '@/components/ui';

interface AdminSupportPageProps {
  chatId: string;
  navigate: (path: string) => void;
}

export function AdminSupportPage({ chatId, navigate }: AdminSupportPageProps) {
  const { user, profile } = useAuth();
  const { t, lang } = useI18n();
  const [chats, setChats] = useState<SupportChat[]>([]);
  const [selectedChat, setSelectedChat] = useState<SupportChat | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isOwner = profile?.role === 'owner' || profile?.role === 'moderator';

  const loadChats = useCallback(async () => {
    const data = await getAllSupportChats();
    setChats(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isOwner) { setLoading(false); return; }
    loadChats();
  }, [loadChats, isOwner]);

  // Select chat from URL param
  useEffect(() => {
    if (chatId && chats.length > 0) {
      const c = chats.find((c) => c.id === chatId);
      if (c) setSelectedChat(c);
    }
  }, [chatId, chats]);

  // Load messages when chat selected
  useEffect(() => {
    if (!selectedChat) return;
    const loadMsgs = async () => {
      const msgs = await getSupportMessages(selectedChat.id);
      setMessages(msgs);
      await markChatMessagesRead(selectedChat.id);
    };
    loadMsgs();
    const interval = setInterval(loadMsgs, 5000);
    return () => clearInterval(interval);
  }, [selectedChat]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!user || !selectedChat || !text.trim() || sending) return;
    setSending(true);
    const msg = await sendSupportMessage(selectedChat.id, user.id, text, true);
    if (msg) {
      setMessages((prev) => [...prev, msg]);
      setText('');
    }
    setSending(false);
  };

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center justify-center py-20 animate-fade-in">
        <LifeBuoy size={48} className="text-gray-600 mb-4" />
        <h1 className="text-xl font-bold text-gray-300">{t('admin.accessDenied')}</h1>
        <p className="text-sm text-gray-500 mt-2">{t('admin.noPermission')}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  const filteredChats = search
    ? chats.filter((c) => c.user?.username?.toLowerCase().includes(search.toLowerCase()) || c.user?.display_name?.toLowerCase().includes(search.toLowerCase()))
    : chats;

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate('/admin')} className="btn-ghost -ml-2">
          <ArrowLeft size={18} /> {t('adminSupport.back')}
        </button>
        <button
          onClick={() => navigate('/admin')}
          className="btn-ghost text-sm flex items-center gap-1.5"
        >
          <LogOut size={16} /> {t('adminSupport.exitSupport')}
        </button>
      </div>

      <div className="flex items-center gap-2 mb-6 px-1">
        <LifeBuoy size={22} className="text-brand-violet" />
        <h1 className="text-xl font-bold">{t('adminSupport.title')}</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4">
        {/* Chat list */}
        <div className="space-y-2">
          <div className="relative mb-3">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('adminSupport.searchChats')}
              className="input-field pl-9 text-sm"
            />
          </div>
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {filteredChats.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-4">{t('adminSupport.noChats')}</p>
            ) : (
              filteredChats.map((c) => (
                <button
                  key={c.id}
                  onClick={() => { setSelectedChat(c); navigate(`/admin-support/${c.id}`); }}
                  className={`w-full card p-3 flex items-center gap-3 text-left transition-all hover:bg-white/[0.06] ${
                    selectedChat?.id === c.id ? 'border-brand-violet/30 bg-brand-violet/[0.03]' : ''
                  }`}
                >
                  <Avatar src={c.user?.avatar_url} username={c.user?.username ?? '?'} size="sm" frameStyle={c.user?.frame_style} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-sm text-white truncate">{c.user?.display_name}</span>
                      {((c.user?.badges && c.user.badges.length > 0)) && <Badges badges={c.user.badges} size={12} />}
                    </div>
                    <span className="text-xs text-gray-500">@{c.user?.username}</span>
                  </div>
                  <span className="text-[10px] text-gray-600 flex-shrink-0">{timeAgo(c.last_message_at, lang)}</span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Chat messages */}
        <div className="card flex flex-col overflow-hidden" style={{ minHeight: '500px' }}>
          {selectedChat ? (
            <>
              <div className="border-b border-white/[0.06] p-3 flex items-center gap-3">
                <Avatar src={selectedChat.user?.avatar_url} username={selectedChat.user?.username ?? '?'} size="sm" frameStyle={selectedChat.user?.frame_style} />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-sm text-white">{selectedChat.user?.display_name}</span>
                    {((selectedChat.user?.badges && selectedChat.user.badges.length > 0)) && <Badges badges={selectedChat.user.badges} size={12} />}
                  </div>
                  <span className="text-xs text-gray-500">@{selectedChat.user?.username}</span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ minHeight: '300px' }}>
                {messages.length === 0 ? (
                  <div className="flex items-center justify-center h-full text-center">
                    <p className="text-sm text-gray-500">{t('adminSupport.noMessages')}</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isSupport = msg.is_from_support;
                    return (
                      <div key={msg.id} className={`flex gap-2.5 ${isSupport ? 'flex-row-reverse' : ''} animate-fade-in`}>
                        {isSupport ? (
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-violet to-brand-purple flex items-center justify-center flex-shrink-0">
                            <LifeBuoy size={18} className="text-white" />
                          </div>
                        ) : (
                          <Avatar src={selectedChat.user?.avatar_url} username={selectedChat.user?.username ?? '?'} size="sm" frameStyle={selectedChat.user?.frame_style} />
                        )}
                        <div className={`max-w-[75%] ${isSupport ? 'items-end' : 'items-start'} flex flex-col`}>
                          <span className="text-xs font-semibold text-gray-400 px-1 mb-1 flex items-center gap-1">
                            {isSupport ? (
                              <>
                                <span className="text-brand-violet">{t('adminSupport.title')}</span>
                                <Badges badges={['official']} size={12} />
                              </>
                            ) : (
                              selectedChat.user?.display_name ?? t('adminSupport.user')
                            )}
                          </span>
                          <div className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                            isSupport
                              ? 'bg-brand-violet text-white rounded-br-md'
                              : 'bg-white/[0.06] text-gray-200 rounded-bl-md'
                          }`}>
                            {msg.content}
                          </div>
                          <span className="text-[10px] text-gray-600 mt-1 px-1">{timeAgo(msg.created_at, lang)}</span>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="border-t border-white/[0.06] p-3 flex gap-2">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleSend(); } }}
                  placeholder={t('adminSupport.replyAsSupport')}
                  className="input-field flex-1"
                  disabled={sending}
                  maxLength={1000}
                />
                <button
                  onClick={handleSend}
                  disabled={!text.trim() || sending}
                  className="btn-primary"
                >
                  {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full">
              <EmptyState
                icon={<LifeBuoy size={36} />}
                title={t('adminSupport.selectChat')}
                subtitle={t('adminSupport.selectChatSubtitle')}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
