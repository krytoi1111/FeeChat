import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Search, Check, X, Loader2, CheckCheck, Inbox } from 'lucide-react';
import type { Community, CommunityJoinRequest } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  getCommunityByUsername,
  getCommunityJoinRequests,
  approveJoinRequest,
  rejectJoinRequest,
  approveAllJoinRequests,
} from '@/lib/api';
import { Avatar, Spinner, Badges } from '@/components/ui';

interface CommunityRequestsPageProps {
  username: string;
  navigate: (path: string) => void;
}

export function CommunityRequestsPage({ username, navigate }: CommunityRequestsPageProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [community, setCommunity] = useState<Community | null>(null);
  const [requests, setRequests] = useState<CommunityJoinRequest[]>([]);
  const [filtered, setFiltered] = useState<CommunityJoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [approveAllLoading, setApproveAllLoading] = useState(false);

  const isStaff = community?.my_role === 'owner' || community?.my_role === 'admin' || community?.my_role === 'moderator';

  const load = useCallback(async () => {
    setLoading(true);
    const comm = await getCommunityByUsername(username, user?.id);
    setCommunity(comm);
    if (comm) {
      const reqs = await getCommunityJoinRequests(comm.id);
      setRequests(reqs);
      setFiltered(reqs);
    }
    setLoading(false);
  }, [username, user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!query.trim()) {
      setFiltered(requests);
    } else {
      const q = query.toLowerCase();
      setFiltered(requests.filter((r) =>
        r.profile?.username?.toLowerCase().includes(q) ||
        r.profile?.display_name?.toLowerCase().includes(q)
      ));
    }
  }, [query, requests]);

  const handleApprove = async (userId: string) => {
    if (!community) return;
    setActionLoading(userId);
    const ok = await approveJoinRequest(community.id, userId);
    if (ok) {
      setRequests((prev) => prev.filter((r) => r.user_id !== userId));
    }
    setActionLoading(null);
  };

  const handleReject = async (userId: string) => {
    if (!community) return;
    setActionLoading(userId);
    const ok = await rejectJoinRequest(community.id, userId);
    if (ok) {
      setRequests((prev) => prev.filter((r) => r.user_id !== userId));
    }
    setActionLoading(null);
  };

  const handleApproveAll = async () => {
    if (!community || approveAllLoading) return;
    setApproveAllLoading(true);
    const result = await approveAllJoinRequests(community.id);
    if (result.success) {
      setRequests([]);
      setFiltered([]);
    }
    setApproveAllLoading(false);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  if (!community || !isStaff) {
    return (
      <div className="flex flex-col items-center justify-center py-20 animate-fade-in">
        <Inbox size={48} className="text-gray-600 mb-4" />
        <h1 className="text-xl font-bold text-gray-300">{t('community.requestsNoAccess')}</h1>
        <button onClick={() => navigate(`/community/${username}`)} className="btn-ghost mt-4">
          <ArrowLeft size={16} /> {t('community.backToCommunity')}
        </button>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate(`/community/${community.username}`)} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('community.backToCommunity')}
      </button>

      <div className="flex items-center justify-between gap-2 mb-4 px-1">
        <h1 className="text-2xl font-bold">{t('community.requestsTitle')}</h1>
        {requests.length > 0 && (
          <button
            onClick={handleApproveAll}
            disabled={approveAllLoading}
            className="btn-primary text-sm"
          >
            {approveAllLoading ? <Loader2 size={16} className="animate-spin" /> : <CheckCheck size={16} />}
            <span className="hidden sm:inline">{t('community.approveAll')}</span>
          </button>
        )}
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('community.searchRequests')}
          className="input-field pl-11"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="card p-8 text-center">
          <Inbox size={36} className="text-gray-600 mx-auto mb-3" />
          <p className="text-sm text-gray-400">{t('community.noRequests')}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((req) => (
            <div key={req.user_id} className="card p-3 flex items-center gap-3 animate-fade-in">
              <Avatar
                src={req.profile?.avatar_url}
                username={req.profile?.username ?? '?'}
                size="md"
                onClick={() => navigate(`/profile/${req.profile?.username}`)}
                frameStyle={req.profile?.frame_style}
              />
              <div className="flex-1 min-w-0">
                <button onClick={() => navigate(`/profile/${req.profile?.username}`)} className="font-medium text-sm text-white hover:underline truncate block">
                  {req.profile?.display_name}
                </button>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs text-gray-500 truncate">@{req.profile?.username}</p>
                  {req.profile?.badges && req.profile.badges.length > 0 && <Badges badges={req.profile.badges} size={12} />}
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  onClick={() => handleApprove(req.user_id)}
                  disabled={actionLoading === req.user_id}
                  className="p-2 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors"
                  title={t('community.approve')}
                >
                  {actionLoading === req.user_id ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                </button>
                <button
                  onClick={() => handleReject(req.user_id)}
                  disabled={actionLoading === req.user_id}
                  className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
                  title={t('community.reject')}
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
