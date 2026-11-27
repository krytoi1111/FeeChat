import { useState, useEffect, useCallback } from 'react';
import { Search as SearchIcon, Loader2, UserPlus, UserCheck } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { searchProfiles, isFollowing, toggleFollow } from '@/lib/api';
import { Avatar, EmptyState, Spinner, Badges } from '@/components/ui';

interface SearchPageProps {
  query: string;
  navigate: (path: string) => void;
}

export function SearchPage({ query, navigate }: SearchPageProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState(query);
  const [results, setResults] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(false);
  const [followStates, setFollowStates] = useState<Record<string, boolean>>({});
  const [followLoading, setFollowLoading] = useState<Record<string, boolean>>({});

  const performSearch = useCallback(async (q: string) => {
    setLoading(true);
    const res = await searchProfiles(q);
    setResults(res);
    if (user) {
      const states: Record<string, boolean> = {};
      for (const p of res) {
        if (p.id !== user.id) {
          states[p.id] = await isFollowing(user.id, p.id);
        }
      }
      setFollowStates(states);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    setSearchQuery(query);
    if (query) performSearch(query);
  }, [query, performSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/search/${encodeURIComponent(searchQuery)}`);
  };

  const handleFollow = async (profileId: string) => {
    if (!user) return;
    setFollowLoading((prev) => ({ ...prev, [profileId]: true }));
    const current = followStates[profileId] ?? false;
    const newFollowing = await toggleFollow(user.id, profileId, current);
    setFollowStates((prev) => ({ ...prev, [profileId]: newFollowing }));
    setFollowLoading((prev) => ({ ...prev, [profileId]: false }));
  };

  return (
    <div className="animate-fade-in">
      <h1 className="text-2xl font-bold mb-4 px-1">{t('search.title')}</h1>

      <form onSubmit={handleSubmit} className="mb-4">
        <div className="relative">
          <SearchIcon size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('search.placeholder')}
            className="input-field pl-11"
            autoFocus
          />
        </div>
      </form>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="w-8 h-8" />
        </div>
      ) : !query ? (
        <EmptyState icon={<SearchIcon size={48} />} title={t('search.searchPeople')} subtitle={t('search.searchPeopleSubtitle')} />
      ) : results.length === 0 ? (
        <EmptyState title={t('search.noResultsTitle')} subtitle={t('search.noResultsSubtitle', { query })} />
      ) : (
        <div className="space-y-2">
          {results.map((p) => (
            <div key={p.id} className="card p-3 flex items-center gap-3 hover:bg-white/[0.06] transition-colors animate-fade-in">
              <Avatar src={p.avatar_url} username={p.username} size="md" onClick={() => navigate(`/profile/${p.username}`)} frameStyle={p.frame_style} />
              <button onClick={() => navigate(`/profile/${p.username}`)} className="flex-1 min-w-0 text-left">
                <div className="flex items-center gap-1">
                  <p className="font-semibold text-sm text-white truncate">{p.display_name}</p>
                  {((p.badges && p.badges.length > 0)) && <Badges badges={p.badges} size={13} />}
                </div>
                <div className="flex items-center gap-1">
                  <p className="text-xs text-gray-500 truncate">@{p.username}</p>
                  {((p.badges && p.badges.length > 0)) && <Badges badges={p.badges} size={11} />}
                </div>
                {p.bio && <p className="text-xs text-gray-400 mt-0.5 truncate">{p.bio}</p>}
              </button>
              {user && p.id !== user.id && (
                <button
                  onClick={() => handleFollow(p.id)}
                  disabled={followLoading[p.id]}
                  className={followStates[p.id] ? 'btn-ghost text-xs' : 'btn-primary text-xs'}
                >
                  {followLoading[p.id] ? <Loader2 size={14} className="animate-spin" /> :
                    followStates[p.id] ? <><UserCheck size={14} /> {t('profile.following')}</> : <><UserPlus size={14} /> {t('profile.follow')}</>
                  }
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
