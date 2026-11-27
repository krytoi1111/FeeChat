import { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowLeft, Camera, Check, AlertCircle, Users, Loader2, Crown, Shield, Hammer, User, Trash2, X, Lock, MessageSquare, Ban } from 'lucide-react';
import type { Community, CommunityMember, CommunityRole, CommunityChatBan } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import {
  getCommunityByUsername,
  updateCommunity,
  getCommunityMembers,
  uploadCommunityAvatar,
  uploadCommunityBanner,
  toggleCommunityChat,
  chatBanUser,
  chatUnbanUser,
  getCommunityChatBans,
} from '@/lib/api';
import { compressImage, validateImageFile, cropToSquare } from '@/lib/image';
import { Avatar, Spinner, CommunityVerifiedBadge } from '@/components/ui';
import { supabase, FUNCTIONS_URL } from '@/lib/supabase';

interface CommunitySettingsPageProps {
  username: string;
  navigate: (path: string) => void;
}

export function CommunitySettingsPage({ username, navigate }: CommunitySettingsPageProps) {
  const { user, session } = useAuth();
  const { t, lang } = useI18n();
  const [community, setCommunity] = useState<Community | null>(null);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'info' | 'members' | 'moderation'>('info');

  // Info form
  const [displayName, setDisplayName] = useState('');
  const [communityUsername, setCommunityUsername] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Privacy & chat
  const [isPrivate, setIsPrivate] = useState(false);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Chat bans
  const [chatBans, setChatBans] = useState<CommunityChatBan[]>([]);
  const [banLoading, setBanLoading] = useState<string | null>(null);
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [banTargetId, setBanTargetId] = useState<string | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banDuration, setBanDuration] = useState('');

  // Media
  const avatarRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [memberLoading, setMemberLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const comm = await getCommunityByUsername(username, user?.id);
    setCommunity(comm);
    if (comm) {
      setDisplayName(comm.display_name);
      setCommunityUsername(comm.username);
      setDescription(comm.description ?? '');
      setIsPrivate(comm.is_private ?? false);
      setChatEnabled(comm.chat_enabled ?? true);
      const m = await getCommunityMembers(comm.id);
      setMembers(m);
      const bans = await getCommunityChatBans(comm.id);
      setChatBans(bans);
    }
    setLoading(false);
  }, [username, user?.id]);

  useEffect(() => { load(); }, [load]);

  const canManage = community?.my_role === 'owner' || community?.my_role === 'admin';
  const isOwner = community?.my_role === 'owner';

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !community || !user) return;
    const err = validateImageFile(file, t);
    if (err) { setError(err); return; }
    setAvatarUploading(true); setError(null);
    try {
      const blob = await cropToSquare(file, 400, 0.85);
      const url = await uploadCommunityAvatar(user.id, blob);
      if (url) { await updateCommunity(community.id, { avatar_url: url }); setCommunity({ ...community, avatar_url: url }); await load(); }
      else { setError(t('community.errUpdate')); }
    } catch { setError(t('community.errUpdate')); }
    setAvatarUploading(false);
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !community || !user) return;
    const err = validateImageFile(file, t);
    if (err) { setError(err); return; }
    setBannerUploading(true); setError(null);
    try {
      const blob = await compressImage(file, 1500, 0.82);
      const url = await uploadCommunityBanner(user.id, blob);
      if (url) { await updateCommunity(community.id, { banner_url: url }); setCommunity({ ...community, banner_url: url }); await load(); }
      else { setError(t('community.errUpdate')); }
    } catch { setError(t('community.errUpdate')); }
    setBannerUploading(false);
  };

  const handleSave = async () => {
    if (!community) return;
    setSaving(true); setError(null); setSaved(false);
    if (!displayName.trim()) { setError(t('community.errDisplayNameEmpty')); setSaving(false); return; }
    const newUsername = communityUsername.trim().toLowerCase();
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(newUsername)) { setError(t('community.errUsernameLength')); setSaving(false); return; }
    const result = await updateCommunity(community.id, { display_name: displayName, description: description.trim() || undefined, username: newUsername });
    if (result.success) { setSaved(true); setTimeout(() => setSaved(false), 3000); }
    else if (result.error === 'This username is already taken.') { setError(t('community.errUsernameTaken')); }
    else { setError(t('community.errUpdate')); }
    setSaving(false);
  };

  const handleTogglePrivate = async () => {
    if (!community) return;
    setSettingsSaving(true);
    const newVal = !isPrivate;
    const { error: updateErr } = await supabase.from('communities').update({ is_private: newVal }).eq('id', community.id);
    if (updateErr) { setError(t('community.errUpdate')); }
    else { setIsPrivate(newVal); setCommunity({ ...community, is_private: newVal }); }
    setSettingsSaving(false);
  };

  const handleToggleChat = async () => {
    if (!community) return;
    setSettingsSaving(true);
    const newVal = !chatEnabled;
    const ok = await toggleCommunityChat(community.id, newVal);
    if (ok) { setChatEnabled(newVal); setCommunity({ ...community, chat_enabled: newVal }); }
    else { setError(t('community.errUpdate')); }
    setSettingsSaving(false);
  };

  const handleSetRole = async (targetUserId: string, role: CommunityRole) => {
    if (!community || !session) return;
    setMemberLoading(targetUserId);
    try {
      const res = await fetch(`${FUNCTIONS_URL}/community-manage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ action: 'set_role', communityId: community.id, targetUserId, role }),
      });
      const data = await res.json();
      if (data.success) { setMembers((prev) => prev.map((m) => m.user_id === targetUserId ? { ...m, role } : m)); }
      else { setError(data.error || t('community.errUpdate')); }
    } catch { setError(t('community.errGeneric')); }
    setMemberLoading(null);
  };

  const handleKick = async (targetUserId: string) => {
    if (!community || !session) return;
    setMemberLoading(targetUserId);
    try {
      const res = await fetch(`${FUNCTIONS_URL}/community-manage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ action: 'kick', communityId: community.id, targetUserId }),
      });
      const data = await res.json();
      if (data.success) { setMembers((prev) => prev.filter((m) => m.user_id !== targetUserId)); }
      else { setError(data.error || t('community.errUpdate')); }
    } catch { setError(t('community.errGeneric')); }
    setMemberLoading(null);
  };

  const openBanModal = (userId: string) => {
    setBanTargetId(userId);
    setBanReason('');
    setBanDuration('');
    setBanModalOpen(true);
  };

  const handleBanUser = async () => {
    if (!community || !banTargetId) return;
    setBanLoading(banTargetId);
    const minutes = banDuration ? parseInt(banDuration) : null;
    const ok = await chatBanUser(community.id, banTargetId, banReason.trim(), minutes);
    if (ok) {
      const bans = await getCommunityChatBans(community.id);
      setChatBans(bans);
      setBanModalOpen(false);
      setBanTargetId(null);
      setBanReason('');
      setBanDuration('');
    } else { setError(t('community.errBanFailed')); }
    setBanLoading(null);
  };

  const handleUnbanUser = async (userId: string) => {
    if (!community) return;
    setBanLoading(userId);
    const ok = await chatUnbanUser(community.id, userId);
    if (ok) { setChatBans((prev) => prev.filter((b) => b.user_id !== userId)); }
    else { setError(t('community.errUnbanFailed')); }
    setBanLoading(null);
  };

  const handleDeleteCommunity = async () => {
    if (!community || !isOwner) return;
    if (!confirm(t('community.confirmDelete'))) return;
    const { error: delError } = await supabase.from('communities').delete().eq('id', community.id);
    if (delError) { setError(t('community.errDelete')); }
    else { navigate('/communities'); }
  };

  if (loading) {
    return (<div className="flex justify-center py-16"><Spinner className="w-8 h-8" /></div>);
  }

  if (!community || !canManage) {
    return (
      <div className="flex flex-col items-center justify-center py-20 animate-fade-in">
        <Shield size={48} className="text-gray-600 mb-4" />
        <h1 className="text-xl font-bold text-gray-300">{t('admin.accessDenied')}</h1>
        <p className="text-sm text-gray-500 mt-2">{t('admin.noPermission')}</p>
      </div>
    );
  }

  const roleConfig: Record<CommunityRole, { icon: typeof Crown; label: string; color: string }> = {
    owner: { icon: Crown, label: t('community.roleOwner'), color: 'text-yellow-400' },
    admin: { icon: Shield, label: t('community.roleAdmin'), color: 'text-brand-violet' },
    moderator: { icon: Hammer, label: t('community.roleModerator'), color: 'text-brand-blue' },
    member: { icon: User, label: t('community.roleMember'), color: 'text-gray-400' },
  };

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate(`/community/${community.username}`)} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('community.backToCommunity')}
      </button>

      <div className="flex items-center gap-2 mb-6 px-1">
        <Avatar src={community.avatar_url} username={community.username} size="md" />
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-lg font-bold">{community.display_name}</h1>
            {community.verified && <CommunityVerifiedBadge size={16} />}
          </div>
          <p className="text-xs text-gray-500">@{community.username}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-white/[0.03] mb-4">
        <button onClick={() => setTab('info')} className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${tab === 'info' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}>{t('community.communityInfo')}</button>
        <button onClick={() => setTab('members')} className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${tab === 'members' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}>{t('community.manageMembers')}</button>
        <button onClick={() => setTab('moderation')} className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-all ${tab === 'moderation' ? 'bg-white/10 text-white' : 'text-gray-500 hover:text-gray-300'}`}>{t('community.moderation')}</button>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 mb-4 animate-fade-in">
          <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-300">{error}</p>
        </div>
      )}

      {tab === 'info' && (
        <>
          {/* Media */}
          <section className="card p-5 mb-4">
            <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('community.profileMedia')}</h2>
            <div className="mb-5">
              <label className="text-xs text-gray-500 mb-2 block">{t('community.banner')}</label>
              <div className="relative h-32 rounded-xl overflow-hidden bg-gradient-to-br from-brand-purple via-brand-violet to-brand-blue group">
                {community.banner_url && <img src={community.banner_url} alt="banner" className="w-full h-full object-cover" />}
                <button onClick={() => bannerRef.current?.click()} className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-colors">
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-2 text-sm text-white">
                    {bannerUploading ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />} {t('community.changeBanner')}
                  </span>
                </button>
                <input ref={bannerRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" onChange={handleBannerUpload} className="hidden" />
              </div>
            </div>
            <div>
              <label className="text-xs text-gray-500 mb-2 block">{t('community.avatar')}</label>
              <div className="flex items-center gap-4">
                <div className="relative group">
                  <Avatar src={community.avatar_url} username={community.username} size="xl" />
                  <button onClick={() => avatarRef.current?.click()} className="absolute inset-0 rounded-full flex items-center justify-center bg-black/0 group-hover:bg-black/50 transition-colors">
                    {avatarUploading ? <Loader2 size={20} className="animate-spin text-white opacity-0 group-hover:opacity-100" /> : <Camera size={20} className="text-white opacity-0 group-hover:opacity-100" />}
                  </button>
                  <input ref={avatarRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" onChange={handleAvatarUpload} className="hidden" />
                </div>
                <div>
                  <p className="text-sm text-gray-300">{t('community.clickChangeAvatar')}</p>
                  <p className="text-xs text-gray-500 mt-1">{t('community.avatarHint')}</p>
                </div>
              </div>
            </div>
          </section>

          {/* Info */}
          <section className="card p-5 mb-4">
            <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('community.communityInfo')}</h2>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('community.displayName')}</label>
                <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} className="input-field" />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('community.username')}</label>
                <input type="text" value={communityUsername} onChange={(e) => setCommunityUsername(e.target.value)} maxLength={20} className="input-field" />
                <p className="text-xs text-gray-600 mt-1">@{communityUsername}</p>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('community.description')}</label>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} rows={3} className="input-field resize-none" placeholder={t('community.descriptionPlaceholder')} />
                <p className="text-xs text-gray-600 mt-1">{description.length}/200</p>
              </div>
            </div>
            <div className="flex items-center gap-3 mt-4">
              <button onClick={handleSave} disabled={saving} className="btn-primary">
                {saving ? <Loader2 size={16} className="animate-spin" /> : null} {t('community.saveChanges')}
              </button>
              {saved && <span className="flex items-center gap-1 text-sm text-green-400 animate-fade-in"><Check size={16} /> {t('community.saved')}</span>}
            </div>
          </section>

          {/* Privacy & Chat Settings */}
          <section className="card p-5 mb-4">
            <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('community.privacyAndChat')}</h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Lock size={16} className="text-gray-400" />
                    <p className="text-sm font-medium text-white">{t('community.privateCommunity')}</p>
                  </div>
                  <p className="text-xs text-gray-500">{t('community.privateCommunityHint')}</p>
                </div>
                <button onClick={handleTogglePrivate} disabled={settingsSaving} className={`relative w-12 h-6 rounded-full transition-colors ${isPrivate ? 'bg-brand-violet' : 'bg-white/[0.1]'}`}>
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${isPrivate ? 'translate-x-6' : ''}`} />
                </button>
              </div>
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <MessageSquare size={16} className="text-gray-400" />
                    <p className="text-sm font-medium text-white">{t('community.memberMessaging')}</p>
                  </div>
                  <p className="text-xs text-gray-500">{t('community.memberMessagingHint')}</p>
                </div>
                <button onClick={handleToggleChat} disabled={settingsSaving} className={`relative w-12 h-6 rounded-full transition-colors ${chatEnabled ? 'bg-brand-violet' : 'bg-white/[0.1]'}`}>
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${chatEnabled ? 'translate-x-6' : ''}`} />
                </button>
              </div>
            </div>
          </section>

          {/* Danger Zone */}
          {isOwner && (
            <section className="card p-5 mb-4 border-red-500/20">
              <h2 className="text-sm font-semibold text-red-400 mb-3">{t('community.deleteCommunity')}</h2>
              <button onClick={handleDeleteCommunity} className="px-4 py-2.5 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/10 transition-all border border-red-500/20">
                <Trash2 size={14} className="inline mr-1.5" /> {t('community.confirmDeleteBtn')}
              </button>
            </section>
          )}
        </>
      )}

      {tab === 'members' && (
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-gray-400 mb-4 flex items-center gap-1.5">
            <Users size={14} /> {t('community.membersList')} ({members.length})
          </h2>
          {members.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-4">{t('community.noMembers')}</p>
          ) : (
            <div className="space-y-2">
              {members.map((m) => {
                const cfg = roleConfig[m.role];
                const Icon = cfg.icon;
                const canManageMember = isOwner || (community.my_role === 'admin' && m.role !== 'owner' && m.role !== 'admin');
                const canPromoteToAdmin = isOwner && m.role !== 'owner';
                return (
                  <div key={m.user_id} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-2 rounded-xl hover:bg-white/[0.03] transition-colors">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <Avatar src={m.profile?.avatar_url} username={m.profile?.username ?? '?'} size="sm" onClick={() => navigate(`/profile/${m.profile?.username}`)} frameStyle={m.profile?.frame_style} />
                      <div className="flex-1 min-w-0">
                        <button onClick={() => navigate(`/profile/${m.profile?.username}`)} className="font-medium text-sm text-white hover:underline truncate block">{m.profile?.display_name}</button>
                        <p className="text-xs text-gray-500 truncate">@{m.profile?.username}</p>
                      </div>
                      <span className={`text-xs flex items-center gap-1 ${cfg.color} flex-shrink-0`}><Icon size={12} /> {cfg.label}</span>
                    </div>
                    {canManageMember && m.role !== 'owner' && (
                      <div className="flex items-center gap-1 sm:pl-2">
                        <select value={m.role} onChange={(e) => handleSetRole(m.user_id, e.target.value as CommunityRole)} disabled={memberLoading === m.user_id} className="bg-white/[0.06] text-white text-xs rounded-lg px-2 py-1.5 border border-white/[0.06] outline-none cursor-pointer">
                          <option value="member">{t('community.roleMember')}</option>
                          <option value="moderator">{t('community.roleModerator')}</option>
                          {canPromoteToAdmin && <option value="admin">{t('community.roleAdmin')}</option>}
                        </select>
                        <button onClick={() => handleKick(m.user_id)} disabled={memberLoading === m.user_id} className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors" title={t('community.kick')}>
                          {memberLoading === m.user_id ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'moderation' && (
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-gray-400 mb-4 flex items-center gap-1.5">
            <Ban size={14} /> {t('community.chatBans')}
          </h2>

          <div className="mb-6">
            <p className="text-xs text-gray-500 mb-3">{t('community.banFromChat')}</p>
            {members.filter((m) => m.role === 'member' && m.user_id !== user?.id).length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-4">{t('community.noMembersToBan')}</p>
            ) : (
              <div className="space-y-2">
                {members.filter((m) => m.role === 'member' && m.user_id !== user?.id).map((m) => {
                  const isBanned = chatBans.some((b) => b.user_id === m.user_id);
                  return (
                    <div key={m.user_id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.03] transition-colors">
                      <Avatar src={m.profile?.avatar_url} username={m.profile?.username ?? '?'} size="sm" onClick={() => navigate(`/profile/${m.profile?.username}`)} frameStyle={m.profile?.frame_style} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{m.profile?.display_name}</p>
                        <p className="text-xs text-gray-500 truncate">@{m.profile?.username}</p>
                      </div>
                      {isBanned ? (
                        <button onClick={() => handleUnbanUser(m.user_id)} disabled={banLoading === m.user_id} className="px-3 py-1.5 rounded-lg text-xs bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors">
                          {banLoading === m.user_id ? <Loader2 size={12} className="animate-spin" /> : t('community.unban')}
                        </button>
                      ) : (
                        <button onClick={() => openBanModal(m.user_id)} className="px-3 py-1.5 rounded-lg text-xs bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">
                          {t('community.ban')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {chatBans.length > 0 && (
            <div className="border-t border-white/[0.06] pt-4">
              <p className="text-xs font-semibold text-gray-400 mb-3">{t('community.activeBans')}</p>
              <div className="space-y-2">
                {chatBans.map((ban) => (
                  <div key={ban.user_id} className="flex items-center gap-3 p-2 rounded-xl bg-red-500/[0.04]">
                    <Avatar src={ban.profile?.avatar_url} username={ban.profile?.username ?? '?'} size="sm" frameStyle={ban.profile?.frame_style} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{ban.profile?.display_name}</p>
                      <p className="text-xs text-gray-500 truncate">
                        @{ban.profile?.username}
                        {ban.banned_until ? ` · ${t('community.until')} ${new Date(ban.banned_until).toLocaleString()}` : ` · ${t('community.permanent')}`}
                        {ban.reason ? ` · ${ban.reason}` : ''}
                      </p>
                    </div>
                    <button onClick={() => handleUnbanUser(ban.user_id)} disabled={banLoading === ban.user_id} className="px-3 py-1.5 rounded-lg text-xs bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors">
                      {banLoading === ban.user_id ? <Loader2 size={12} className="animate-spin" /> : t('community.unban')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Ban Modal */}
      {banModalOpen && banTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setBanModalOpen(false)}>
          <div className="card p-6 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{t('community.banUserTitle')}</h2>
              <button onClick={() => setBanModalOpen(false)} className="text-gray-500 hover:text-white transition-colors"><X size={20} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('community.banReason')}</label>
                <input type="text" value={banReason} onChange={(e) => setBanReason(e.target.value)} placeholder={t('community.banReasonPlaceholder')} className="input-field" maxLength={200} />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('community.banDuration')}</label>
                <select value={banDuration} onChange={(e) => setBanDuration(e.target.value)} className="input-field">
                  <option value="">{t('community.banPermanent')}</option>
                  <option value="5">5 {t('community.minutes')}</option>
                  <option value="30">30 {t('community.minutes')}</option>
                  <option value="60">1 {t('community.hour')}</option>
                  <option value="360">6 {t('community.hours')}</option>
                  <option value="1440">24 {t('community.hours')}</option>
                </select>
              </div>
              <button onClick={handleBanUser} disabled={banLoading === banTargetId} className="btn-primary w-full">
                {banLoading === banTargetId ? <Loader2 size={16} className="animate-spin" /> : <Ban size={16} />} {t('community.ban')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
