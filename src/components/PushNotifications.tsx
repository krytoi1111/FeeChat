import { useEffect } from 'react';
import type { Profile } from '@/lib/types';
import { supabase } from '@/lib/supabase';

interface PushNotificationsProps {
  profile: Profile | null;
}

interface ConversationRow {
  user1_id: string;
  user2_id: string;
}

interface NotificationPayload {
  title: string;
  body: string;
  tag: string;
  data: Record<string, string>;
  actions?: { action: string; title: string }[];
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

async function showFeeChatNotification(
  registration: ServiceWorkerRegistration,
  payload: NotificationPayload,
): Promise<void> {
  await registration.showNotification(payload.title, {
    body: payload.body,
    tag: payload.tag,
    data: payload.data,
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    renotify: true,
    ...(payload.actions ? { actions: payload.actions } : {}),
  } as NotificationOptions);
}

function isCurrentConversation(conversationId: string): boolean {
  return document.visibilityState === 'visible' && window.location.hash.startsWith(`#/chat/${conversationId}`);
}

export function PushNotifications({ profile }: PushNotificationsProps) {
  useEffect(() => {
    if (!profile || !('Notification' in window)) return;

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    const setup = async () => {
      const registration = await getRegistration();
      if (cancelled || !registration) return;

      if (Notification.permission === 'default') {
        await Notification.requestPermission();
      }
      if (cancelled || Notification.permission !== 'granted') return;

      channel = supabase
        .channel(`fee-chat-notifications:${profile.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async (payload) => {
          const message = payload.new as Record<string, unknown>;
          const senderId = message.sender_id as string;
          const conversationId = message.conversation_id as string;
          if (!senderId || senderId === profile.id || !conversationId || isCurrentConversation(conversationId)) return;

          const [{ data: conversation }, { data: sender }] = await Promise.all([
            supabase.from('conversations').select('user1_id, user2_id').eq('id', conversationId).maybeSingle(),
            supabase.from('profiles').select('username, display_name').eq('id', senderId).maybeSingle(),
          ]);
          const members = conversation as ConversationRow | null;
          if (!members || (members.user1_id !== profile.id && members.user2_id !== profile.id)) return;

          const username = (sender as { username?: string } | null)?.username ?? 'Пользователь';
          const content = String(message.content ?? '').trim() || 'Новое сообщение';
          await showFeeChatNotification(registration, {
            title: 'FeeChat',
            body: `@${username}: ${content.slice(0, 180)}`,
            tag: `message-${message.id as string}`,
            data: { url: `/#/chat/${conversationId}` },
          });
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_signals' }, async (payload) => {
          const signal = payload.new as Record<string, unknown>;
          const senderId = signal.sender_id as string;
          const conversationId = signal.conversation_id as string;
          if (signal.type !== 'offer' || !senderId || senderId === profile.id || !conversationId) return;

          const [{ data: conversation }, { data: sender }] = await Promise.all([
            supabase.from('conversations').select('user1_id, user2_id').eq('id', conversationId).maybeSingle(),
            supabase.from('profiles').select('username, display_name').eq('id', senderId).maybeSingle(),
          ]);
          const members = conversation as ConversationRow | null;
          if (!members || (members.user1_id !== profile.id && members.user2_id !== profile.id)) return;

          const callerName = (sender as { username?: string } | null)?.username ?? 'Пользователь';
          await showFeeChatNotification(registration, {
            title: 'Входящий вызов — FeeChat',
            body: `@${callerName} звонит вам`,
            tag: `call-${conversationId}`,
            data: { type: 'call', conversationId },
            actions: [
              { action: 'accept', title: 'Принять' },
              { action: 'decline', title: 'Отклонить' },
            ],
          });
        })
        .subscribe();
    };

    setup();
    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [profile]);

  return null;
}
