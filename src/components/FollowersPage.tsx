import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Lock, Eye, EyeOff } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getProfileByUsername, getFollowers, getFollowing, isFollowing } from '@/lib/api';
import { Avatar, EmptyState, Spinner, Badges } from '@/components/ui';

interface FollowersPageProps {
  username: string;
  tab: 'followers' | 'following';
  navigate: (path: string) => void;
}

export function FollowersPage({ username, tab, navigate }: FollowersPageProps) {
  const { user, profile: myProfile } = useAuth();
  const { t } = useI18n();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [followStates, setFollowStates] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setDenied(false);
    const p = await getProfileByUsername(username);
    setProfile(p);
    if (!p) {
      setLoading(false);
      return;
    }

    if (tab === 'following' && p.following_visibility) {
      if (p.following_visibility === 'me' && user?.id !== p.id) {
        setDenied(true);
        setLoading(false);
        return;
      }
      if (
        p.following_visibility === 'friends' &&
        user?.id !== p.id &&
        myProfile?.role !== 'owner' &&
        myProfile?.role !== 'moderator'
      ) {
        const f1 = await isFollowing(user!.id, p.id);
        const f2 = await isFollowing(p.id, user!.id);
        if (!f1 || !f2) {
          setDenied(true);
          setLoading(false);
          return;
        }
      }
    }

    const list = tab === 'followers' ? await getFollowers(p.id) : await getFollowing(p.id);
    setUsers(list);

    if (user && tab === 'followers') {
      const states: Record<string, boolean> = {};
      await Promise.all(
        list.map(async (u) => {
          if (u.id !== user.id) {
            states[u.id] = await isFollowing(user.id, u.id);
          }
        }),
      );
      setFollowStates(states);
    }

    setLoading(false);
  }, [username, tab, user, myProfile]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  if (!profile) {
    return (
      <EmptyState
        title={t('profile.notFoundTitle')}
        subtitle={t('profile.notFoundSubtitle', { username })}
        action={<button onClick={() => navigate('/home')} className="btn-ghost">{t('post.goHome')}</button>}
      />
    );
  }

  return (
    <div className="animate-fade-in max-w-2xl mx-auto">
      <button
        onClick={() => navigate(`/profile/${profile.username}`)}
        className="btn-ghost mb-4 -ml-2"
      >
        <ArrowLeft size={18} /> {t('profile.back')}
      </button>

      <h1 className="text-xl font-bold mb-1 px-1">
        {tab === 'followers' ? t('followers.title') : t('following.title')}
      </h1>
      <p className="text-sm text-gray-500 mb-4 px-1">@{profile.username}</p>

      {denied ? (
        <EmptyState
          title={t('following.privateTitle')}
          subtitle={t('following.privateSubtitle')}
          icon={<EyeOff size={36} className="text-gray-600" />}
        />
      ) : users.length === 0 ? (
        <EmptyState
          title={tab === 'followers' ? t('followers.empty') : t('following.empty')}
          subtitle={tab === 'followers' ? t('followers.emptyHint') : t('following.emptyHint')}
          icon={<Eye size={36} className="text-gray-600" />}
        />
      ) : (
        <div className="space-y-1">
          {users.map((u) => (
            <button
              key={u.id}
              onClick={() => navigate(`/profile/${u.username}`)}
              className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/[0.04] transition-all text-left"
            >
              <Avatar src={u.avatar_url} username={u.username} size="md" frameStyle={u.frame_style} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-semibold text-white truncate">{u.display_name}</p>
                  {u.badges && u.badges.length > 0 && <Badges badges={u.badges} size={14} />}
                </div>
                <p className="text-xs text-gray-500 truncate">@{u.username}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
