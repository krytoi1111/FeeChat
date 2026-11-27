import { useState, useEffect, useCallback } from 'react';
import { Bell, Heart, MessageCircle, CornerDownRight, UserPlus, Check, ArrowLeft, Loader2, LifeBuoy } from 'lucide-react';
import type { AppNotification } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getNotifications, markNotificationRead, markAllNotificationsRead } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { Avatar, Spinner, EmptyState, Badges } from '@/components/ui';

interface NotificationsPageProps {
  navigate: (path: string) => void;
}

export function NotificationsPage({ navigate }: NotificationsPageProps) {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const data = await getNotifications(user.id);
    setNotifications(data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const handleClick = async (n: AppNotification) => {
    if (!n.read) {
      await markNotificationRead(n.id);
      setNotifications((prev) => prev.map((x) => x.id === n.id ? { ...x, read: true } : x));
    }
    if (n.type === 'support_reply') {
      navigate('/support');
    } else if (n.type === 'follow' && n.actor) {
      navigate(`/profile/${n.actor.username}`);
    } else if (n.post_id) {
      navigate(`/post/${n.post_id}`);
    }
  };

  const handleMarkAll = async () => {
    if (!user || markingAll) return;
    setMarkingAll(true);
    await markAllNotificationsRead(user.id);
    setNotifications((prev) => prev.map((x) => ({ ...x, read: true })));
    setMarkingAll(false);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const typeConfig = {
    like: { icon: Heart, color: 'text-red-400', bg: 'bg-red-400/10', text: t('notifications.like') },
    comment: { icon: MessageCircle, color: 'text-brand-blue', bg: 'bg-brand-blue/10', text: t('notifications.comment') },
    reply: { icon: CornerDownRight, color: 'text-brand-violet', bg: 'bg-brand-violet/10', text: t('notifications.reply') },
    follow: { icon: UserPlus, color: 'text-emerald-400', bg: 'bg-emerald-400/10', text: t('notifications.follow') },
    support_reply: { icon: LifeBuoy, color: 'text-brand-violet', bg: 'bg-brand-violet/10', text: t('notifications.supportReply') },
  } as const;

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate('/home')} className="btn-ghost -ml-2">
          <ArrowLeft size={18} /> {t('notifications.back')}
        </button>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAll}
            disabled={markingAll}
            className="text-xs text-gray-400 hover:text-white transition-colors flex items-center gap-1.5"
          >
            {markingAll ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {t('notifications.markAllRead')}
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 mb-4">
        <Bell size={22} className="text-brand-violet" />
        <h1 className="text-xl font-bold">{t('notifications.title')}</h1>
        {unreadCount > 0 && (
          <span className="ml-1 px-2 py-0.5 rounded-full bg-brand-violet/20 text-brand-violet text-xs font-semibold">
            {unreadCount}
          </span>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={<Bell size={40} />}
          title={t('notifications.noTitle')}
          subtitle={t('notifications.noSubtitle')}
        />
      ) : (
        <div className="space-y-2">
          {notifications.map((n) => {
            const cfg = typeConfig[n.type];
            const Icon = cfg.icon;
            const isSupport = n.type === 'support_reply';
            return (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={`w-full card p-3 flex items-start gap-3 text-left transition-all hover:bg-white/[0.06] animate-fade-in ${
                  !n.read ? 'border-brand-violet/30 bg-brand-violet/[0.03]' : ''
                }`}
              >
                <div className="relative flex-shrink-0">
                  {isSupport ? (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-violet to-brand-purple flex items-center justify-center">
                      <LifeBuoy size={20} className="text-white" />
                    </div>
                  ) : (
                    <Avatar
                      src={n.actor?.avatar_url}
                      username={n.actor?.username ?? '?'}
                      size="md"
                      onClick={() => navigate(`/profile/${n.actor?.username}`)}
                    />
                  )}
                  <div className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full ${cfg.bg} flex items-center justify-center ring-2 ring-ink-900`}>
                    <Icon size={11} className={cfg.color} />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    {isSupport ? (
                      <span className="font-semibold text-sm text-white truncate flex items-center gap-1">
                        {t('notifications.support')}
                        <Badges badges={['official']} size={12} />
                      </span>
                    ) : (
                      <>
                        <span className="font-semibold text-sm text-white truncate">
                          {n.actor?.display_name ?? t('notifications.someone')}
                        </span>
                        {((n.actor?.badges && n.actor.badges.length > 0)) && <Badges badges={n.actor.badges} size={12} />}
                      </>
                    )}
                    <span className="text-gray-500 text-xs">·</span>
                    <span className="text-gray-500 text-xs">{timeAgo(n.created_at, lang)}</span>
                    {!n.read && (
                      <span className="ml-auto w-2 h-2 rounded-full bg-brand-violet flex-shrink-0" />
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-gray-300">
                    {isSupport ? (
                      <span className="text-brand-violet font-medium">{t('notifications.supportReplyFull')}</span>
                    ) : (
                      <>
                        <span className="text-gray-400">@{n.actor?.username ?? '?'}</span> {cfg.text}
                      </>
                    )}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
