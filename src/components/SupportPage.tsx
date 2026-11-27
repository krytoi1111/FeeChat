import { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowLeft, Send, Loader2, LifeBuoy } from 'lucide-react';
import type { SupportChat, SupportMessage } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getOrCreateSupportChat, getSupportMessages, sendSupportMessage, markChatMessagesRead } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { Avatar, Spinner, Badges } from '@/components/ui';

interface SupportPageProps {
  navigate: (path: string) => void;
}

export function SupportPage({ navigate }: SupportPageProps) {
  const { user, profile } = useAuth();
  const { t, lang } = useI18n();
  const [chat, setChat] = useState<SupportChat | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const c = await getOrCreateSupportChat(user.id);
    setChat(c);
    if (c) {
      const msgs = await getSupportMessages(c.id);
      setMessages(msgs);
      await markChatMessagesRead(c.id);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!chat) return;
    const interval = setInterval(async () => {
      const msgs = await getSupportMessages(chat.id);
      setMessages(msgs);
    }, 5000);
    return () => clearInterval(interval);
  }, [chat]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!user || !chat || !text.trim() || sending) return;
    setSending(true);
    const msg = await sendSupportMessage(chat.id, user.id, text);
    if (msg) {
      setMessages((prev) => [...prev, msg]);
      setText('');
    }
    setSending(false);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  return (
    <div className="animate-fade-in flex flex-col" style={{ minHeight: 'calc(100vh - 2rem)' }}>
      <div className="flex items-center gap-2 mb-4">
        <button onClick={() => navigate('/home')} className="btn-ghost -ml-2">
          <ArrowLeft size={18} /> {t('support.back')}
        </button>
      </div>

      <div className="flex items-center gap-2 mb-4">
        <LifeBuoy size={22} className="text-brand-violet" />
        <h1 className="text-xl font-bold">{t('support.title')}</h1>
      </div>

      <div className="card flex-1 flex flex-col overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4" style={{ minHeight: '300px' }}>
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center py-8">
              <LifeBuoy size={36} className="text-gray-600 mb-3" />
              <p className="text-sm text-gray-400">{t('support.emptyMsg1')}</p>
              <p className="text-xs text-gray-600 mt-1">{t('support.emptyMsg2')}</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isSupport = msg.is_from_support;
              return (
                <div key={msg.id} className={`flex gap-2.5 ${isSupport ? '' : 'flex-row-reverse'} animate-fade-in`}>
                  {/* Avatar */}
                  {isSupport ? (
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-violet to-brand-purple flex items-center justify-center flex-shrink-0">
                      <LifeBuoy size={18} className="text-white" />
                    </div>
                  ) : (
                    <Avatar src={profile?.avatar_url} username={profile?.username ?? '?'} size="sm" frameStyle={profile?.frame_style} />
                  )}
                  {/* Bubble */}
                  <div className={`max-w-[75%] ${isSupport ? 'items-start' : 'items-end'} flex flex-col`}>
                    <span className="text-xs font-semibold text-gray-400 px-1 mb-1 flex items-center gap-1">
                      {isSupport ? (
                        <>
                          <span className="text-brand-violet">{t('support.support')}</span>
                          <Badges badges={['official']} size={12} />
                        </>
                      ) : (
                        profile?.display_name ?? t('support.you')
                      )}
                    </span>
                    <div className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                      isSupport
                        ? 'bg-white/[0.06] text-gray-200 rounded-bl-md'
                        : 'bg-brand-violet text-white rounded-br-md'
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

        {/* Input */}
        <div className="border-t border-white/[0.06] p-3 flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder={t('support.placeholder')}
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
      </div>
    </div>
  );
}
