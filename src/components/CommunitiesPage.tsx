import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Users, Loader2, X, AlertCircle, Check } from 'lucide-react';
import type { Community } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { searchCommunities, checkCommunityUsernameAvailable, createCommunity, getUserCommunities } from '@/lib/api';
import { formatDate, formatCount } from '@/lib/format';
import { Avatar, EmptyState, Spinner, CommunityVerifiedBadge } from '@/components/ui';

interface CommunitiesPageProps {
  navigate: (path: string) => void;
}

export function CommunitiesPage({ navigate }: CommunitiesPageProps) {
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [myCommunities, setMyCommunities] = useState<Community[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const [all, mine] = await Promise.all([
      searchCommunities(''),
      user ? getUserCommunities(user.id) : Promise.resolve([]),
    ]);
    setResults(all);
    setMyCommunities(mine);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSearch = async (q: string) => {
    setQuery(q);
    if (!q.trim()) {
      load();
      return;
    }
    setLoading(true);
    const res = await searchCommunities(q);
    setResults(res);
    setLoading(false);
  };

  const handleCreated = (comm: Community) => {
    setShowCreate(false);
    navigate(`/community/${comm.username}`);
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h1 className="text-2xl font-bold px-1">{t('community.title')}</h1>
        <button onClick={() => setShowCreate(true)} className="btn-primary text-sm flex-shrink-0">
          <Plus size={16} /> <span className="hidden sm:inline">{t('community.create')}</span>
        </button>
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder={t('community.searchPlaceholder')}
          className="input-field pl-11"
        />
      </div>

      {/* My Communities */}
      {myCommunities.length > 0 && !query && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-gray-400 mb-3 px-1">{t('community.yourCommunities')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {myCommunities.map((comm) => (
              <CommunityCard key={comm.id} community={comm} navigate={navigate} t={t} lang={lang} />
            ))}
          </div>
        </div>
      )}

      {/* Discover */}
      <h2 className="text-sm font-semibold text-gray-400 mb-3 px-1">{t('community.discover')}</h2>
      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="w-8 h-8" />
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Users size={48} />}
          title={query ? t('community.noResultsTitle') : t('community.noCommunitiesTitle')}
          subtitle={query ? t('community.noResultsSubtitle', { query }) : t('community.noCommunitiesSubtitle')}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {results.map((comm) => (
            <CommunityCard key={comm.id} community={comm} navigate={navigate} t={t} lang={lang} />
          ))}
        </div>
      )}

      {showCreate && user && (
        <CreateCommunityModal
          ownerId={user.id}
          onCreated={handleCreated}
          onClose={() => setShowCreate(false)}
        />
      )}
    </div>
  );
}

function CommunityCard({
  community, navigate, t, lang,
}: {
  community: Community;
  navigate: (path: string) => void;
  t: (key: import('@/lib/i18n').TKey, vars?: Record<string, string | number>) => string;
  lang: string;
}) {
  return (
    <button
      onClick={() => navigate(`/community/${community.username}`)}
      className="card p-4 flex items-center gap-3 text-left hover:bg-white/[0.06] transition-colors animate-fade-in"
    >
      <Avatar src={community.avatar_url} username={community.username} size="lg" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="font-semibold text-sm text-white truncate">{community.display_name}</p>
          {community.verified && <CommunityVerifiedBadge size={14} />}
        </div>
        <p className="text-xs text-gray-500 truncate">@{community.username}</p>
        {community.description && (
          <p className="text-xs text-gray-400 mt-1 line-clamp-2">{community.description}</p>
        )}
        <p className="text-xs text-gray-600 mt-1">
          {formatCount(community.member_count ?? 0)} {t('community.memberCount')} · {formatDate(community.created_at, lang as 'en' | 'ru')}
        </p>
      </div>
    </button>
  );
}

function CreateCommunityModal({
  ownerId, onCreated, onClose,
}: {
  ownerId: string;
  onCreated: (comm: Community) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState(true);

  const checkUsername = async (val: string) => {
    setUsername(val);
    if (val.length >= 3 && /^[a-zA-Z0-9_]+$/.test(val)) {
      const available = await checkCommunityUsernameAvailable(val);
      setUsernameAvailable(available);
    } else {
      setUsernameAvailable(true);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (!displayName.trim()) {
      setError(t('community.errDisplayNameRequired'));
      return;
    }
    if (username.length < 3 || username.length > 20 || !/^[a-zA-Z0-9_]+$/.test(username)) {
      setError(t('community.errUsernameFormat'));
      return;
    }
    const available = await checkCommunityUsernameAvailable(username);
    if (!available) {
      setError(t('community.errUsernameTaken'));
      return;
    }

    setLoading(true);
    const comm = await createCommunity(ownerId, username, displayName, description);
    if (comm) {
      onCreated(comm);
    } else {
      setError(t('community.errCreate'));
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="card p-6 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">{t('community.createCommunity')}</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('community.displayName')}</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t('community.displayNamePlaceholder')}
              className="input-field"
              maxLength={50}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('community.username')}</label>
            <input
              type="text"
              value={username}
              onChange={(e) => checkUsername(e.target.value)}
              placeholder={t('community.usernamePlaceholder')}
              className="input-field"
              maxLength={20}
            />
            {username.length >= 3 && /^[a-zA-Z0-9_]+$/.test(username) && (
              <p className={`text-xs mt-1 ${usernameAvailable ? 'text-green-400' : 'text-red-400'}`}>
                {usernameAvailable ? t('community.usernameAvailable') : t('community.usernameTaken')}
              </p>
            )}
          </div>
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('community.description')}</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('community.descriptionPlaceholder')}
              rows={3}
              className="input-field resize-none"
              maxLength={200}
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 animate-fade-in">
              <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-300">{error}</p>
            </div>
          )}

          <button onClick={handleSubmit} disabled={loading} className="btn-primary w-full">
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            {t('community.createBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}
