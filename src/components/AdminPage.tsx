import { useState, useRef, useCallback, useEffect } from 'react';
import { Shield, Loader2, Check, AlertCircle, ArrowLeft, Ban, UserCheck, UserX, Crown, Hammer, LifeBuoy, Users, X, Calendar, BadgeCheck, Star, Heart, Code, Search, TrendingUp, TrendingDown, RotateCcw, Frame, Plus, Pencil, Trash2, Upload, Eye, EyeOff, ShoppingBag, FileText, Lock, KeyRound } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { FUNCTIONS_URL } from '@/lib/supabase';
import type { BadgeType } from '@/lib/types';
import type { AvatarFrame } from '@/lib/types';
import { adminListFrames, adminCreateFrame, adminUpdateFrame, adminDeleteFrame, uploadFrameImage, adminGetShopVisibility, adminSetShopVisibility, getPrivacyPolicy, savePrivacyPolicy, isAdminPasswordSet, verifyAdminPassword, setAdminPassword, changeAdminPassword, removeAdminPassword } from '@/lib/api';

interface AdminPageProps {
  navigate: (path: string) => void;
}

interface ActionResult {
  success: boolean;
  message: string;
}

interface ReasonDialogState {
  action: 'ban' | 'mute';
  open: boolean;
}

interface BadgeUser {
  id: string;
  username: string;
  display_name: string;
  badges: BadgeType[];
}

interface TestStatsData {
  profile: { id: string; username: string; display_name: string; follower_offset: number } | null;
  community: { id: string; username: string; display_name: string; member_offset: number } | null;
}

const ALL_BADGE_TYPES: { value: BadgeType; labelKey: 'admin.badgeOfficial' | 'admin.badgeContentCreator' | 'admin.badgeSponsor' | 'admin.badgeDev'; icon: typeof BadgeCheck; color: string; ownerOnly?: boolean }[] = [
  { value: 'official', labelKey: 'admin.badgeOfficial', icon: BadgeCheck, color: 'text-brand-violet' },
  { value: 'content_creator', labelKey: 'admin.badgeContentCreator', icon: Star, color: 'text-amber-400' },
  { value: 'sponsor', labelKey: 'admin.badgeSponsor', icon: Heart, color: 'text-pink-400' },
  { value: 'dev', labelKey: 'admin.badgeDev', icon: Code, color: 'text-green-400', ownerOnly: true },
];

const ADJUST_AMOUNTS = [10, 50, 100, 500, 1000];

export function AdminPage({ navigate }: AdminPageProps) {
  const { profile, session } = useAuth();
  const { t } = useI18n();
  const isOwner = profile?.role === 'owner';
  const isMod = profile?.role === 'moderator' || isOwner;

  const [targetUser, setTargetUser] = useState('');
  const [targetCommunity, setTargetCommunity] = useState('');
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityResult, setCommunityResult] = useState<ActionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [dialog, setDialog] = useState<ReasonDialogState>({ action: 'ban', open: false });
  const [reason, setReason] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [submittingReason, setSubmittingReason] = useState(false);

  // Badge management state
  const [badgeUsername, setBadgeUsername] = useState('');
  const [badgeUser, setBadgeUser] = useState<BadgeUser | null>(null);
  const [badgeLoading, setBadgeLoading] = useState(false);
  const [badgeResult, setBadgeResult] = useState<ActionResult | null>(null);

  // Test Statistics state
  const [statsUsername, setStatsUsername] = useState('');
  const [statsData, setStatsData] = useState<TestStatsData | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsResult, setStatsResult] = useState<ActionResult | null>(null);

  // Frame manager state
  const [frames, setFrames] = useState<AvatarFrame[]>([]);
  const [frameLoading, setFrameLoading] = useState(false);
  const [frameSubmitting, setFrameSubmitting] = useState(false);
  const [frameUploading, setFrameUploading] = useState(false);
  const [frameEditing, setFrameEditing] = useState<AvatarFrame | null>(null);
  const [frameResult, setFrameResult] = useState<ActionResult | null>(null);
  const [frameForm, setFrameForm] = useState({ name: '', style: '', price: 0, description: '', imageUrl: '' as string | null });
  const frameFileRef = useRef<HTMLInputElement>(null);

  // Shop visibility state
  const [shopVisibility, setShopVisibility] = useState<'hidden' | 'published'>('hidden');
  const [shopVisibilityLoading, setShopVisibilityLoading] = useState(false);
  const [shopVisibilityResult, setShopVisibilityResult] = useState<ActionResult | null>(null);

  // Admin password gate state
  const [adminPasswordSet, setAdminPasswordSet] = useState(false);
  const [adminPasswordVerified, setAdminPasswordVerified] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [adminPasswordLoading, setAdminPasswordLoading] = useState(false);
  const [adminPasswordError, setAdminPasswordError] = useState<string | null>(null);
  const [adminPasswordGateLoading, setAdminPasswordGateLoading] = useState(true);

  // Privacy policy editor state
  const [privacyContent, setPrivacyContent] = useState('');
  const [privacyLoading, setPrivacyLoading] = useState(false);
  const [privacySaving, setPrivacySaving] = useState(false);
  const [privacyResult, setPrivacyResult] = useState<ActionResult | null>(null);

  // Admin password management state
  const [pwModalMode, setPwModalMode] = useState<'set' | 'change' | 'remove' | null>(null);
  const [pwOld, setPwOld] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwResult, setPwResult] = useState<ActionResult | null>(null);

  useEffect(() => {
    if (isOwner && session?.access_token) {
      adminGetShopVisibility(session.access_token).then(setShopVisibility);
    }
  }, [isOwner, session?.access_token]);

  // Check if admin password is set
  useEffect(() => {
    if (isMod) {
      isAdminPasswordSet().then((isSet) => {
        setAdminPasswordSet(isSet);
        setAdminPasswordGateLoading(false);
      });
    } else {
      setAdminPasswordGateLoading(false);
    }
  }, [isMod]);

  // Load privacy policy content for owner
  useEffect(() => {
    if (isOwner) {
      setPrivacyLoading(true);
      getPrivacyPolicy().then((content) => {
        setPrivacyContent(content);
        setPrivacyLoading(false);
      });
    }
  }, [isOwner]);

  const handleShopVisibility = async (visibility: 'hidden' | 'published') => {
    if (!session?.access_token) return;
    setShopVisibilityLoading(true);
    setShopVisibilityResult(null);
    const result = await adminSetShopVisibility(session.access_token, visibility);
    if (result.success) {
      setShopVisibility(visibility);
      setShopVisibilityResult({
        success: true,
        message: visibility === 'published' ? t('admin.shopPublishedSuccess') : t('admin.shopHiddenSuccess'),
      });
    } else {
      setShopVisibilityResult({ success: false, message: result.error || t('admin.actionFailed') });
    }
    setShopVisibilityLoading(false);
  };

  const resetFrameForm = () => {
    setFrameForm({ name: '', style: '', price: 0, description: '', imageUrl: null });
  };

  const loadFrames = useCallback(async () => {
    if (!session?.access_token) return;
    setFrameLoading(true);
    const data = await adminListFrames(session.access_token);
    setFrames(data);
    setFrameLoading(false);
  }, [session?.access_token]);

  useEffect(() => {
    if (isOwner) loadFrames();
  }, [isOwner, loadFrames]);

  const handleFrameImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFrameUploading(true);
    const url = await uploadFrameImage(file);
    if (url) {
      setFrameForm((p) => ({ ...p, imageUrl: url }));
    } else {
      setFrameResult({ success: false, message: 'Upload failed.' });
    }
    setFrameUploading(false);
    if (frameFileRef.current) frameFileRef.current.value = '';
  };

  const handleFrameSubmit = async () => {
    if (!frameForm.name.trim() || !frameForm.style.trim() || !session?.access_token) return;
    setFrameSubmitting(true);
    setFrameResult(null);
    try {
      if (frameEditing) {
        const result = await adminUpdateFrame(session.access_token, {
          frameId: frameEditing.id,
          name: frameForm.name,
          style: frameForm.style,
          price: frameForm.price,
          description: frameForm.description,
          imageUrl: frameForm.imageUrl,
        });
        if (result.success) {
          setFrameResult({ success: true, message: t('admin.frameUpdated') });
          setFrameEditing(null);
          resetFrameForm();
          await loadFrames();
        } else {
          setFrameResult({ success: false, message: result.error || t('admin.actionFailed') });
        }
      } else {
        const result = await adminCreateFrame(session.access_token, {
          name: frameForm.name,
          style: frameForm.style,
          price: frameForm.price,
          description: frameForm.description,
          imageUrl: frameForm.imageUrl,
        });
        if (result.success) {
          setFrameResult({ success: true, message: t('admin.frameCreated') });
          resetFrameForm();
          await loadFrames();
        } else {
          setFrameResult({ success: false, message: result.error || t('admin.actionFailed') });
        }
      }
    } catch {
      setFrameResult({ success: false, message: t('admin.networkError') });
    }
    setFrameSubmitting(false);
  };

  const handleFrameEdit = (frame: AvatarFrame) => {
    setFrameEditing(frame);
    setFrameForm({
      name: frame.name,
      style: frame.style,
      price: frame.price,
      description: frame.description,
      imageUrl: frame.image_url ?? null,
    });
    setFrameResult(null);
  };

  const handleFrameTogglePublish = async (frame: AvatarFrame) => {
    if (!session?.access_token) return;
    setFrameSubmitting(true);
    setFrameResult(null);
    const result = await adminUpdateFrame(session.access_token, {
      frameId: frame.id,
      isPublished: !frame.is_published,
    });
    if (result.success) {
      setFrameResult({ success: true, message: frame.is_published ? t('admin.frameUnpublished') : t('admin.framePublished') });
      await loadFrames();
    } else {
      setFrameResult({ success: false, message: result.error || t('admin.actionFailed') });
    }
    setFrameSubmitting(false);
  };

  const handleFrameDelete = async (frame: AvatarFrame) => {
    if (!confirm(t('admin.frameConfirmDelete'))) return;
    if (!session?.access_token) return;
    setFrameSubmitting(true);
    setFrameResult(null);
    const result = await adminDeleteFrame(session.access_token, frame.id);
    if (result.success) {
      setFrameResult({ success: true, message: t('admin.frameDeleted') });
      await loadFrames();
    } else {
      setFrameResult({ success: false, message: result.error || t('admin.actionFailed') });
    }
    setFrameSubmitting(false);
  };

  const adminFetch = useCallback(async (payload: Record<string, unknown>) => {
    const res = await fetch(`${FUNCTIONS_URL}/admin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    return { res, data };
  }, [session?.access_token]);

  if (adminPasswordGateLoading) {
    return <div className="flex justify-center py-16"><Loader2 size={24} className="animate-spin text-brand-violet" /></div>;
  }

  if (!isMod) {
    return (
      <div className="flex flex-col items-center justify-center py-20 animate-fade-in">
        <Shield size={48} className="text-gray-600 mb-4" />
        <h1 className="text-xl font-bold text-gray-300">{t('admin.accessDenied')}</h1>
        <p className="text-sm text-gray-500 mt-2">{t('admin.noPermission')}</p>
      </div>
    );
  }

  // Admin password gate — if password is set and not yet verified, show the gate
  if (adminPasswordSet && !adminPasswordVerified) {
    const handlePasswordSubmit = async () => {
      if (!adminPasswordInput.trim()) return;
      setAdminPasswordLoading(true);
      setAdminPasswordError(null);
      const ok = await verifyAdminPassword(adminPasswordInput);
      if (ok) {
        setAdminPasswordVerified(true);
      } else {
        setAdminPasswordError('Неверный пароль');
      }
      setAdminPasswordLoading(false);
    };
    return (
      <div className="flex flex-col items-center justify-center py-20 animate-fade-in">
        <Lock size={48} className="text-brand-violet mb-4" />
        <h1 className="text-xl font-bold text-white mb-2">Доступ к панели управления</h1>
        <p className="text-sm text-gray-500 mb-6">Введите пароль для доступа</p>
        <div className="w-full max-w-xs">
          <input
            type="password"
            value={adminPasswordInput}
            onChange={(e) => setAdminPasswordInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handlePasswordSubmit(); }}
            placeholder="Пароль"
            className="input-field text-center"
            autoFocus
          />
          {adminPasswordError && (
            <p className="text-red-400 text-xs mt-2 text-center">{adminPasswordError}</p>
          )}
          <button
            onClick={handlePasswordSubmit}
            disabled={adminPasswordLoading || !adminPasswordInput.trim()}
            className="btn-primary w-full mt-3"
          >
            {adminPasswordLoading ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
            Войти
          </button>
        </div>
      </div>
    );
  }

  const runAction = async (action: string, actionReason?: string, actionExpiresAt?: string) => {
    if (!targetUser.trim() || loading) return;
    setLoading(true);
    setResult(null);
    try {
      const { res, data } = await adminFetch({
        action,
        targetUsername: targetUser.trim(),
        reason: actionReason,
        expiresAt: actionExpiresAt || null,
      });
      if (res.ok) {
        setResult({ success: true, message: data.message || t('admin.actionCompleted') });
        setTargetUser('');
      } else {
        setResult({ success: false, message: data.error || t('admin.actionFailed') });
      }
    } catch {
      setResult({ success: false, message: t('admin.networkError') });
    }
    setLoading(false);
  };

  const openReasonDialog = (action: 'ban' | 'mute') => {
    setReason('');
    setExpiresAt('');
    setDialog({ action, open: true });
  };

  const runCommunityAction = async (action: string) => {
    if (!targetCommunity.trim() || communityLoading) return;
    setCommunityLoading(true);
    setCommunityResult(null);
    try {
      const { res, data } = await adminFetch({ action, targetUsername: targetCommunity.trim() });
      if (res.ok) {
        setCommunityResult({ success: true, message: data.message || t('admin.actionCompleted') });
        setTargetCommunity('');
      } else {
        setCommunityResult({ success: false, message: data.error || t('admin.actionFailed') });
      }
    } catch {
      setCommunityResult({ success: false, message: t('admin.networkError') });
    }
    setCommunityLoading(false);
  };

  const submitReason = async () => {
    if (!reason.trim() || submittingReason) return;
    setSubmittingReason(true);
    await runAction(dialog.action, reason, expiresAt);
    setSubmittingReason(false);
    setDialog({ action: 'ban', open: false });
  };

  // Badge management functions
  const searchBadgeUser = async () => {
    if (!badgeUsername.trim() || badgeLoading) return;
    setBadgeLoading(true);
    setBadgeResult(null);
    setBadgeUser(null);
    try {
      const { res, data } = await adminFetch({ action: 'get_badges', targetUsername: badgeUsername.trim() });
      if (res.ok && data.success) {
        setBadgeUser(data.user as BadgeUser);
      } else {
        setBadgeResult({ success: false, message: data.error || t('admin.userNotFound') });
      }
    } catch {
      setBadgeResult({ success: false, message: t('admin.networkError') });
    }
    setBadgeLoading(false);
  };

  const toggleBadge = async (badgeType: BadgeType) => {
    if (!badgeUser || badgeLoading) return;
    setBadgeLoading(true);
    setBadgeResult(null);
    const hasBadge = badgeUser.badges.includes(badgeType);
    const action = hasBadge ? 'remove_badge' : 'add_badge';
    try {
      const { res, data } = await adminFetch({ action, targetUsername: badgeUser.username, badgeType });
      if (res.ok) {
        setBadgeResult({ success: true, message: data.message || t('admin.badgeUpdated') });
        const newBadges = hasBadge
          ? badgeUser.badges.filter((b) => b !== badgeType)
          : [...badgeUser.badges, badgeType];
        setBadgeUser({ ...badgeUser, badges: newBadges });
      } else {
        setBadgeResult({ success: false, message: data.error || t('admin.actionFailed') });
      }
    } catch {
      setBadgeResult({ success: false, message: t('admin.networkError') });
    }
    setBadgeLoading(false);
  };

  // Test Statistics functions
  const searchTestStats = async () => {
    if (!statsUsername.trim() || statsLoading) return;
    setStatsLoading(true);
    setStatsResult(null);
    setStatsData(null);
    try {
      const { res, data } = await adminFetch({ action: 'get_test_stats', targetUsername: statsUsername.trim() });
      if (res.ok && data.success) {
        setStatsData(data as TestStatsData);
        if (!data.profile && !data.community) {
          setStatsResult({ success: false, message: t('admin.testStatsNotFound') });
        }
      } else {
        setStatsResult({ success: false, message: data.error || t('admin.testStatsNotFound') });
      }
    } catch {
      setStatsResult({ success: false, message: t('admin.networkError') });
    }
    setStatsLoading(false);
  };

  const adjustFollowers = async (amount: number) => {
    if (!statsData?.profile || statsLoading) return;
    setStatsLoading(true);
    setStatsResult(null);
    try {
      const { res, data } = await adminFetch({ action: 'adjust_followers', targetUsername: statsData.profile.username, amount });
      if (res.ok) {
        setStatsData({ ...statsData, profile: { ...statsData.profile, follower_offset: data.follower_offset } });
        setStatsResult({ success: true, message: t('admin.testStatsCurrentOffset', { count: data.follower_offset }) });
      } else {
        setStatsResult({ success: false, message: data.error || t('admin.actionFailed') });
      }
    } catch {
      setStatsResult({ success: false, message: t('admin.networkError') });
    }
    setStatsLoading(false);
  };

  const restoreFollowers = async () => {
    if (!statsData?.profile || statsLoading) return;
    setStatsLoading(true);
    setStatsResult(null);
    try {
      const { res, data } = await adminFetch({ action: 'restore_followers', targetUsername: statsData.profile.username });
      if (res.ok) {
        setStatsData({ ...statsData, profile: { ...statsData.profile, follower_offset: 0 } });
        setStatsResult({ success: true, message: t('admin.testStatsCurrentOffset', { count: 0 }) });
      } else {
        setStatsResult({ success: false, message: data.error || t('admin.actionFailed') });
      }
    } catch {
      setStatsResult({ success: false, message: t('admin.networkError') });
    }
    setStatsLoading(false);
  };

  const adjustMembers = async (amount: number) => {
    if (!statsData?.community || statsLoading) return;
    setStatsLoading(true);
    setStatsResult(null);
    try {
      const { res, data } = await adminFetch({ action: 'adjust_members', targetUsername: statsData.community.username, amount });
      if (res.ok) {
        setStatsData({ ...statsData, community: { ...statsData.community, member_offset: data.member_offset } });
        setStatsResult({ success: true, message: t('admin.testStatsCurrentOffset', { count: data.member_offset }) });
      } else {
        setStatsResult({ success: false, message: data.error || t('admin.actionFailed') });
      }
    } catch {
      setStatsResult({ success: false, message: t('admin.networkError') });
    }
    setStatsLoading(false);
  };

  const restoreMembers = async () => {
    if (!statsData?.community || statsLoading) return;
    setStatsLoading(true);
    setStatsResult(null);
    try {
      const { res, data } = await adminFetch({ action: 'restore_members', targetUsername: statsData.community.username });
      if (res.ok) {
        setStatsData({ ...statsData, community: { ...statsData.community, member_offset: 0 } });
        setStatsResult({ success: true, message: t('admin.testStatsCurrentOffset', { count: 0 }) });
      } else {
        setStatsResult({ success: false, message: data.error || t('admin.actionFailed') });
      }
    } catch {
      setStatsResult({ success: false, message: t('admin.networkError') });
    }
    setStatsLoading(false);
  };

  const ownerActions = [
    { action: 'verify', label: t('admin.verify'), icon: UserCheck, color: 'from-green-600 to-emerald-700' },
    { action: 'unverify', label: t('admin.unverify'), icon: UserX, color: 'from-orange-600 to-red-700' },
    { action: 'give_mod', label: t('admin.giveMod'), icon: Crown, color: 'from-brand-violet to-brand-purple' },
    { action: 'remove_mod', label: t('admin.removeMod'), icon: Shield, color: 'from-gray-600 to-gray-800' },
    { action: 'give_dev', label: t('admin.giveDev'), icon: Code, color: 'from-green-600 to-teal-700' },
    { action: 'remove_dev', label: t('admin.removeDev'), icon: Shield, color: 'from-gray-600 to-gray-800' },
  ];

  const modActions: { action: string; label: string; icon: typeof Ban; color: string; needsReason?: boolean }[] = [
    { action: 'ban', label: t('admin.banUser'), icon: Ban, color: 'from-red-600 to-red-800', needsReason: true },
    { action: 'unban', label: t('admin.unbanUser'), icon: UserCheck, color: 'from-green-600 to-emerald-700' },
    { action: 'mute', label: t('admin.muteUser'), icon: Hammer, color: 'from-yellow-600 to-orange-700', needsReason: true },
    { action: 'unmute', label: t('admin.unmuteUser'), icon: Hammer, color: 'from-blue-600 to-brand-blue' },
  ];

  const availableBadges = ALL_BADGE_TYPES.filter((b) => !b.ownerOnly || isOwner);

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate('/home')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('admin.back')}
      </button>

      <div className="flex items-center gap-2 mb-6 px-1">
        {isOwner ? <Crown size={24} className="text-brand-violet" /> : <Shield size={24} className="text-brand-blue" />}
        <h1 className="text-2xl font-bold">
          {isOwner ? t('admin.ownerPanel') : t('admin.moderatorPanel')}
        </h1>
      </div>

      <div className="card p-5 mb-4">
        <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.username')}</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={targetUser}
            onChange={(e) => setTargetUser(e.target.value)}
            placeholder={t('admin.usernamePlaceholder')}
            className="input-field flex-1"
            onKeyDown={(e) => { if (e.key === 'Enter' && isOwner) runAction('verify'); }}
          />
          {loading && <div className="flex items-center px-2"><Loader2 size={20} className="animate-spin text-brand-violet" /></div>}
        </div>
      </div>

      {result && (
        <div className={`flex items-start gap-2 p-3 rounded-xl mb-4 animate-fade-in border ${
          result.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
        }`}>
          {result.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
          <p className={`text-sm ${result.success ? 'text-green-300' : 'text-red-300'}`}>{result.message}</p>
        </div>
      )}

      {/* Tools */}
      <h2 className="text-sm font-semibold text-gray-400 mb-3 px-1 flex items-center gap-1.5">
        <LifeBuoy size={14} /> {t('admin.tools')}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        <button onClick={() => navigate('/admin-support')} className="flex items-center gap-2.5 px-4 py-3.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-brand-violet to-brand-purple transition-all hover:brightness-110 active:scale-[0.98]">
          <LifeBuoy size={18} /> {t('admin.support')}
        </button>
        {isOwner && (
          <button onClick={() => navigate('/admin-people')} className="flex items-center gap-2.5 px-4 py-3.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-brand-blue to-cyan-600 transition-all hover:brightness-110 active:scale-[0.98]">
            <Users size={18} /> {t('admin.people')}
          </button>
        )}
      </div>

      {/* Owner-only actions */}
      {isOwner && (
        <>
          <h2 className="text-sm font-semibold text-gray-400 mb-3 px-1 flex items-center gap-1.5">
            <Crown size={14} /> {t('admin.ownerActions')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
            {ownerActions.map((a) => (
              <button key={a.action} onClick={() => runAction(a.action)} disabled={loading || !targetUser.trim()}
                className={`flex items-center gap-2.5 px-4 py-3.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r ${a.color} transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed`}>
                <a.icon size={18} /> {a.label}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Moderator actions */}
      <h2 className="text-sm font-semibold text-gray-400 mb-3 px-1 flex items-center gap-1.5">
        <Shield size={14} /> {isOwner ? t('admin.moderation') : t('admin.actions')}
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {modActions.map((a) => (
          <button key={a.action} onClick={() => a.needsReason ? openReasonDialog(a.action as 'ban' | 'mute') : runAction(a.action)} disabled={loading || !targetUser.trim()}
            className={`flex items-center gap-2.5 px-4 py-3.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r ${a.color} transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed`}>
            <a.icon size={18} /> {a.label}
          </button>
        ))}
      </div>

      {/* Test Statistics Section */}
      <h2 className="text-sm font-semibold text-gray-400 mt-8 mb-3 px-1 flex items-center gap-1.5">
        <TrendingUp size={14} /> {t('admin.testStats')}
      </h2>
      <div className="card p-5 mb-4">
        <p className="text-xs text-gray-500 mb-4">{t('admin.testStatsHint')}</p>
        <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.testStatsUser')}</label>
        <div className="flex gap-2">
          <input type="text" value={statsUsername} onChange={(e) => setStatsUsername(e.target.value)}
            placeholder={t('admin.testStatsUserPlaceholder')} className="input-field flex-1"
            onKeyDown={(e) => { if (e.key === 'Enter') searchTestStats(); }} />
          <button onClick={searchTestStats} disabled={statsLoading || !statsUsername.trim()} className="btn-primary text-sm flex-shrink-0">
            {statsLoading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          </button>
        </div>

        {statsData?.profile && (
          <div className="mt-4 animate-fade-in">
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <span className="font-medium text-sm text-white">{statsData.profile.display_name}</span>
              <span className="text-xs text-gray-500">@{statsData.profile.username}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${statsData.profile.follower_offset === 0 ? 'bg-white/5 text-gray-500' : 'bg-amber-500/10 text-amber-400'}`}>
                {t('admin.testStatsCurrentOffset', { count: statsData.profile.follower_offset })}
              </span>
            </div>
            <p className="text-xs font-medium text-gray-400 mb-2">{t('admin.testStatsFollowers')}</p>
            <div className="flex flex-wrap gap-2 mb-2">
              {ADJUST_AMOUNTS.map((amt) => (
                <button key={`f+${amt}`} onClick={() => adjustFollowers(amt)} disabled={statsLoading}
                  className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-white bg-green-600/20 hover:bg-green-600/30 border border-green-600/30 transition-all active:scale-95 disabled:opacity-50">
                  <TrendingUp size={12} /> +{amt}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {ADJUST_AMOUNTS.map((amt) => (
                <button key={`f-${amt}`} onClick={() => adjustFollowers(-amt)} disabled={statsLoading}
                  className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-white bg-red-600/20 hover:bg-red-600/30 border border-red-600/30 transition-all active:scale-95 disabled:opacity-50">
                  <TrendingDown size={12} /> -{amt}
                </button>
              ))}
            </div>
            <button onClick={restoreFollowers} disabled={statsLoading || statsData.profile.follower_offset === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed">
              <RotateCcw size={12} /> {t('admin.testStatsRestore')}
            </button>
          </div>
        )}

        {statsData?.community && (
          <div className="mt-4 pt-4 border-t border-white/5 animate-fade-in">
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <span className="font-medium text-sm text-white">{statsData.community.display_name}</span>
              <span className="text-xs text-gray-500">@{statsData.community.username}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${statsData.community.member_offset === 0 ? 'bg-white/5 text-gray-500' : 'bg-amber-500/10 text-amber-400'}`}>
                {t('admin.testStatsCurrentOffset', { count: statsData.community.member_offset })}
              </span>
            </div>
            <p className="text-xs font-medium text-gray-400 mb-2">{t('admin.testStatsMembers')}</p>
            <div className="flex flex-wrap gap-2 mb-2">
              {ADJUST_AMOUNTS.map((amt) => (
                <button key={`m+${amt}`} onClick={() => adjustMembers(amt)} disabled={statsLoading}
                  className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-white bg-green-600/20 hover:bg-green-600/30 border border-green-600/30 transition-all active:scale-95 disabled:opacity-50">
                  <TrendingUp size={12} /> +{amt}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {ADJUST_AMOUNTS.map((amt) => (
                <button key={`m-${amt}`} onClick={() => adjustMembers(-amt)} disabled={statsLoading}
                  className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-white bg-red-600/20 hover:bg-red-600/30 border border-red-600/30 transition-all active:scale-95 disabled:opacity-50">
                  <TrendingDown size={12} /> -{amt}
                </button>
              ))}
            </div>
            <button onClick={restoreMembers} disabled={statsLoading || statsData.community.member_offset === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-all active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed">
              <RotateCcw size={12} /> {t('admin.testStatsRestore')}
            </button>
          </div>
        )}

        {statsResult && (
          <div className={`flex items-start gap-2 p-3 rounded-xl mt-3 animate-fade-in border ${
            statsResult.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
          }`}>
            {statsResult.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
            <p className={`text-sm ${statsResult.success ? 'text-green-300' : 'text-red-300'}`}>{statsResult.message}</p>
          </div>
        )}
      </div>

      {/* Badge Management Section */}
      <h2 className="text-sm font-semibold text-gray-400 mt-8 mb-3 px-1 flex items-center gap-1.5">
        <BadgeCheck size={14} /> {t('admin.verificationBadgeSection')}
      </h2>
      <div className="card p-5 mb-4">
        <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.searchUserBadge')}</label>
        <div className="flex gap-2">
          <input type="text" value={badgeUsername} onChange={(e) => setBadgeUsername(e.target.value)}
            placeholder={t('admin.badgeUserPlaceholder')} className="input-field flex-1"
            onKeyDown={(e) => { if (e.key === 'Enter') searchBadgeUser(); }} />
          <button onClick={searchBadgeUser} disabled={badgeLoading || !badgeUsername.trim()} className="btn-primary text-sm flex-shrink-0">
            {badgeLoading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          </button>
        </div>

        {badgeUser && (
          <div className="mt-4 space-y-4 animate-fade-in">
            <div className="flex items-center gap-2 p-3 rounded-xl bg-white/[0.03] flex-wrap">
              <span className="font-medium text-sm text-white">{badgeUser.display_name}</span>
              <span className="text-xs text-gray-500">@{badgeUser.username}</span>
              {badgeUser.badges.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {badgeUser.badges.map((badge) => {
                    const bt = ALL_BADGE_TYPES.find((b) => b.value === badge);
                    if (!bt) return null;
                    const Icon = bt.icon;
                    return (
                      <span key={badge} className="flex items-center gap-1">
                        <Icon size={14} className={bt.color} />
                        <span className="text-xs text-gray-400">{t(bt.labelKey)}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-gray-400 mb-2 block">{t('admin.assignBadge')}</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {availableBadges.map((bt) => {
                  const Icon = bt.icon;
                  const hasBadge = badgeUser.badges.includes(bt.value);
                  return (
                    <button key={bt.value} onClick={() => toggleBadge(bt.value)} disabled={badgeLoading}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        hasBadge ? 'bg-white/10 text-white ring-1 ring-white/20' : 'text-gray-400 hover:bg-white/[0.03]'
                      }`}>
                      <span className="flex items-center gap-2"><Icon size={16} className={bt.color} /> {t(bt.labelKey)}</span>
                      {hasBadge && <Check size={14} className="text-green-400" />}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-gray-600 mt-2">{t('admin.badgeMultiHint')}</p>
            </div>
          </div>
        )}

        {badgeResult && (
          <div className={`flex items-start gap-2 p-3 rounded-xl mt-3 animate-fade-in border ${
            badgeResult.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
          }`}>
            {badgeResult.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
            <p className={`text-sm ${badgeResult.success ? 'text-green-300' : 'text-red-300'}`}>{badgeResult.message}</p>
          </div>
        )}
      </div>

      {/* Community Verification Section */}
      <h2 className="text-sm font-semibold text-gray-400 mt-8 mb-3 px-1 flex items-center gap-1.5">
        <Shield size={14} /> {t('admin.communitySection')}
      </h2>
      <div className="card p-5 mb-4">
        <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.communityUsername')}</label>
        <div className="flex gap-2">
          <input type="text" value={targetCommunity} onChange={(e) => setTargetCommunity(e.target.value)}
            placeholder={t('admin.communityPlaceholder')} className="input-field flex-1" />
          {communityLoading && <div className="flex items-center px-2"><Loader2 size={20} className="animate-spin text-brand-violet" /></div>}
        </div>

        {communityResult && (
          <div className={`flex items-start gap-2 p-3 rounded-xl mt-3 animate-fade-in border ${
            communityResult.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
          }`}>
            {communityResult.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
            <p className={`text-sm ${communityResult.success ? 'text-green-300' : 'text-red-300'}`}>{communityResult.message}</p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <button onClick={() => runCommunityAction('verify_community')} disabled={communityLoading || !targetCommunity.trim()}
            className="flex items-center gap-2.5 px-4 py-3.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-brand-violet to-brand-purple transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed">
            <Check size={18} /> {t('admin.verifyCommunity')}
          </button>
          <button onClick={() => runCommunityAction('unverify_community')} disabled={communityLoading || !targetCommunity.trim()}
            className="flex items-center gap-2.5 px-4 py-3.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-gray-600 to-gray-800 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed">
            <X size={18} /> {t('admin.unverifyCommunity')}
          </button>
        </div>
      </div>

      {/* Shop Visibility Section (Owner only) */}
      {isOwner && (
        <>
          <h2 className="text-sm font-semibold text-gray-400 mt-8 mb-3 px-1 flex items-center gap-1.5">
            <ShoppingBag size={14} /> {t('admin.shopVisibility')}
          </h2>
          <div className="card p-5 mb-4">
            <p className="text-xs text-gray-500 mb-4">{t('admin.shopVisibilityHint')}</p>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 p-3 rounded-xl bg-white/[0.03]">
                <div className="flex items-center gap-2 mb-1">
                  {shopVisibility === 'published' ? (
                    <span className="w-2 h-2 rounded-full bg-green-400" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-gray-600" />
                  )}
                  <span className="text-sm font-medium text-white">
                    {shopVisibility === 'published' ? t('admin.shopPublished') : t('admin.shopHidden')}
                  </span>
                </div>
                <p className="text-xs text-gray-500">
                  {shopVisibility === 'published'
                    ? t('admin.shopPublishedDesc')
                    : t('admin.shopHiddenDesc')}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleShopVisibility('hidden')}
                  disabled={shopVisibility === 'hidden' || shopVisibilityLoading}
                  className="btn-ghost text-sm flex items-center gap-2"
                >
                  {shopVisibilityLoading ? <Loader2 size={16} className="animate-spin" /> : <EyeOff size={16} />}
                  {t('admin.shopTestMode')}
                </button>
                <button
                  onClick={() => handleShopVisibility('published')}
                  disabled={shopVisibility === 'published' || shopVisibilityLoading}
                  className="btn-primary text-sm flex items-center gap-2"
                >
                  {shopVisibilityLoading ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
                  {t('admin.shopPublish')}
                </button>
              </div>
            </div>
            {shopVisibilityResult && (
              <div className={`flex items-start gap-2 p-3 rounded-xl mt-3 animate-fade-in border ${
                shopVisibilityResult.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
              }`}>
                {shopVisibilityResult.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
                <p className={`text-sm ${shopVisibilityResult.success ? 'text-green-300' : 'text-red-300'}`}>{shopVisibilityResult.message}</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Avatar Frame Manager Section (Owner only) */}
      {isOwner && (
        <>
          <h2 className="text-sm font-semibold text-gray-400 mt-8 mb-3 px-1 flex items-center gap-1.5">
            <Frame size={14} /> {t('admin.frameManager')}
          </h2>
          <div className="card p-5 mb-4">
            <p className="text-xs text-gray-500 mb-4">{t('admin.frameManagerHint')}</p>

            {/* Create / Edit form */}
            <div className="space-y-3 mb-4 p-4 rounded-xl bg-white/[0.03]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  {frameEditing ? t('admin.frameEdit') : t('admin.frameCreateNew')}
                </h3>
                {frameEditing && (
                  <button onClick={() => { setFrameEditing(null); resetFrameForm(); }} className="text-gray-500 hover:text-white transition-colors">
                    <X size={16} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.frameName')}</label>
                  <input type="text" value={frameForm.name} onChange={(e) => setFrameForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder={t('admin.frameNamePlaceholder')} className="input-field" />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.frameStyle')}</label>
                  <input type="text" value={frameForm.style} onChange={(e) => setFrameForm((p) => ({ ...p, style: e.target.value }))}
                    placeholder={t('admin.frameStylePlaceholder')} className="input-field" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.framePrice')}</label>
                  <input type="number" value={frameForm.price} onChange={(e) => setFrameForm((p) => ({ ...p, price: parseInt(e.target.value) || 0 }))}
                    placeholder={t('admin.framePricePlaceholder')} className="input-field" min="0" />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.frameImage')}</label>
                  <div className="flex gap-2">
                    <input type="file" accept="image/png,image/webp" ref={frameFileRef} onChange={handleFrameImageUpload}
                      className="hidden" />
                    <button onClick={() => frameFileRef.current?.click()} disabled={frameUploading}
                      className="btn-ghost text-sm flex-1 flex items-center justify-center gap-2">
                      {frameUploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                      {t('admin.frameUpload')}
                    </button>
                    {frameForm.imageUrl && (
                      <button onClick={() => setFrameForm((p) => ({ ...p, imageUrl: null }))}
                        className="text-gray-500 hover:text-red-400 transition-colors px-2">
                        <X size={16} />
                      </button>
                    )}
                  </div>
                  {frameForm.imageUrl && (
                    <div className="mt-2 flex items-center gap-2">
                      <img src={frameForm.imageUrl} alt="frame" className="w-10 h-10 rounded-lg object-cover" />
                      <span className="text-xs text-green-400">Uploaded</span>
                    </div>
                  )}
                  <p className="text-xs text-gray-600 mt-1">{t('admin.frameImageHint')}</p>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('admin.frameDescription')}</label>
                <textarea value={frameForm.description} onChange={(e) => setFrameForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder={t('admin.frameDescPlaceholder')} rows={2} className="input-field resize-none" />
              </div>
              <button onClick={handleFrameSubmit} disabled={frameSubmitting || !frameForm.name.trim() || !frameForm.style.trim()}
                className="btn-primary text-sm flex items-center gap-2">
                {frameSubmitting ? <Loader2 size={16} className="animate-spin" /> : frameEditing ? <Check size={16} /> : <Plus size={16} />}
                {frameEditing ? t('admin.frameSave') : t('admin.frameCreate')}
              </button>
            </div>

            {/* Frame list */}
            {frameLoading ? (
              <div className="flex justify-center py-8"><Loader2 size={24} className="animate-spin text-brand-violet" /></div>
            ) : frames.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-6">{t('admin.frameNoFrames')}</p>
            ) : (
              <div className="space-y-2">
                {frames.map((frame) => (
                  <div key={frame.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03]">
                    {frame.image_url ? (
                      <img src={frame.image_url} alt={frame.name} className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-brand-violet/20 to-brand-purple/20 flex items-center justify-center flex-shrink-0">
                        <Frame size={16} className="text-brand-violet" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-white truncate">{frame.name}</span>
                        {frame.is_published ? (
                          <span className="text-xs text-green-400 flex items-center gap-0.5 flex-shrink-0"><Eye size={10} /> Live</span>
                        ) : (
                          <span className="text-xs text-gray-500 flex items-center gap-0.5 flex-shrink-0"><EyeOff size={10} /> Hidden</span>
                        )}
                      </div>
                      <span className="text-xs text-gray-500">{frame.style} - {frame.price} coins</span>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => handleFrameEdit(frame)} className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors" title={t('admin.frameEdit')}>
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => handleFrameTogglePublish(frame)} disabled={frameSubmitting}
                        className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                        title={frame.is_published ? t('admin.frameUnpublish') : t('admin.framePublish')}>
                        {frame.is_published ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                      <button onClick={() => handleFrameDelete(frame)} disabled={frameSubmitting}
                        className="p-2 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors" title={t('admin.frameDelete')}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {frameResult && (
              <div className={`flex items-start gap-2 p-3 rounded-xl mt-3 animate-fade-in border ${
                frameResult.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
              }`}>
                {frameResult.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
                <p className={`text-sm ${frameResult.success ? 'text-green-300' : 'text-red-300'}`}>{frameResult.message}</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Privacy Policy Editor (Owner only) */}
      {isOwner && (
        <>
          <h2 className="text-sm font-semibold text-gray-400 mt-8 mb-3 px-1 flex items-center gap-1.5">
            <FileText size={14} /> Политика конфиденциальности
          </h2>
          <div className="card p-5 mb-4">
            <p className="text-xs text-gray-500 mb-4">Редактируйте текст политики конфиденциальности. Изменения появляются на публичной странице автоматически.</p>
            {privacyLoading ? (
              <div className="flex justify-center py-4"><Loader2 size={20} className="animate-spin text-brand-violet" /></div>
            ) : (
              <>
                <textarea
                  value={privacyContent}
                  onChange={(e) => setPrivacyContent(e.target.value)}
                  rows={12}
                  className="input-field resize-y font-mono text-xs"
                  placeholder="Введите текст политики конфиденциальности..."
                />
                <div className="flex items-center justify-between mt-3">
                  <span className="text-xs text-gray-600">{privacyContent.length} символов</span>
                  <button
                    onClick={async () => {
                      if (!session?.access_token) return;
                      setPrivacySaving(true);
                      setPrivacyResult(null);
                      const ok = await savePrivacyPolicy(session.access_token, privacyContent);
                      setPrivacyResult({ success: ok, message: ok ? 'Политика конфиденциальности сохранена.' : 'Ошибка сохранения.' });
                      setPrivacySaving(false);
                    }}
                    disabled={privacySaving}
                    className="btn-primary text-sm flex items-center gap-2"
                  >
                    {privacySaving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                    Сохранить
                  </button>
                </div>
              </>
            )}
            {privacyResult && (
              <div className={`flex items-start gap-2 p-3 rounded-xl mt-3 animate-fade-in border ${
                privacyResult.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
              }`}>
                {privacyResult.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
                <p className={`text-sm ${privacyResult.success ? 'text-green-300' : 'text-red-300'}`}>{privacyResult.message}</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Admin Password Management (Owner only) */}
      {isOwner && (
        <>
          <h2 className="text-sm font-semibold text-gray-400 mt-8 mb-3 px-1 flex items-center gap-1.5">
            <Lock size={14} /> Пароль панели управления
          </h2>
          <div className="card p-5 mb-4">
            <p className="text-xs text-gray-500 mb-4">
              {adminPasswordSet
                ? 'Пароль установлен. Панель управления защищена паролем.'
                : 'Пароль не установлен. Панель управления доступна без дополнительного пароля.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {!adminPasswordSet && (
                <button
                  onClick={() => { setPwModalMode('set'); setPwOld(''); setPwNew(''); setPwResult(null); }}
                  className="btn-primary text-sm flex items-center gap-2"
                >
                  <Plus size={16} /> Добавить пароль
                </button>
              )}
              {adminPasswordSet && (
                <>
                  <button
                    onClick={() => { setPwModalMode('change'); setPwOld(''); setPwNew(''); setPwResult(null); }}
                    className="btn-ghost text-sm flex items-center gap-2"
                  >
                    <KeyRound size={16} /> Изменить пароль
                  </button>
                  <button
                    onClick={() => { setPwModalMode('remove'); setPwOld(''); setPwNew(''); setPwResult(null); }}
                    className="text-sm flex items-center gap-2 px-4 py-2.5 rounded-xl text-red-400 hover:bg-red-500/10 transition-all"
                  >
                    <Trash2 size={16} /> Удалить пароль
                  </button>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* Admin Password Modal */}
      {pwModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="card p-6 max-w-md w-full">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Lock size={18} />
                {pwModalMode === 'set' ? 'Добавить пароль' : pwModalMode === 'change' ? 'Изменить пароль' : 'Удалить пароль'}
              </h2>
              <button onClick={() => setPwModalMode(null)} className="text-gray-500 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4">
              <p className="text-xs text-gray-500">Пароль должен состоять ровно из 4 цифр или 5 букв.</p>
              {pwModalMode !== 'set' && (
                <div>
                  <label className="text-xs font-medium text-gray-400 mb-1.5 block">Текущий пароль</label>
                  <input
                    type="password"
                    value={pwOld}
                    onChange={(e) => setPwOld(e.target.value)}
                    className="input-field"
                    autoFocus
                  />
                </div>
              )}
              {pwModalMode !== 'remove' && (
                <div>
                  <label className="text-xs font-medium text-gray-400 mb-1.5 block">Новый пароль</label>
                  <input
                    type="password"
                    value={pwNew}
                    onChange={(e) => setPwNew(e.target.value)}
                    className="input-field"
                    placeholder="4 цифры или 5 букв"
                  />
                </div>
              )}
              {pwResult && (
                <div className={`flex items-start gap-2 p-3 rounded-xl animate-fade-in border ${
                  pwResult.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
                }`}>
                  {pwResult.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
                  <p className={`text-sm ${pwResult.success ? 'text-green-300' : 'text-red-300'}`}>{pwResult.message}</p>
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button onClick={() => setPwModalMode(null)} className="btn-ghost flex-1">Отмена</button>
                <button
                  onClick={async () => {
                    if (!session?.access_token) return;
                    setPwSubmitting(true);
                    setPwResult(null);
                    let result: { success: boolean; error?: string };
                    if (pwModalMode === 'set') {
                      result = await setAdminPassword(session.access_token, pwNew);
                    } else if (pwModalMode === 'change') {
                      result = await changeAdminPassword(session.access_token, pwOld, pwNew);
                    } else {
                      result = await removeAdminPassword(session.access_token, pwOld);
                    }
                    if (result.success) {
                      setPwResult({ success: true, message: pwModalMode === 'set' ? 'Пароль установлен.' : pwModalMode === 'change' ? 'Пароль изменен.' : 'Пароль удален.' });
                      setAdminPasswordSet(pwModalMode !== 'remove');
                      setAdminPasswordVerified(pwModalMode !== 'remove');
                      setTimeout(() => setPwModalMode(null), 1200);
                    } else {
                      setPwResult({ success: false, message: result.error || 'Ошибка.' });
                    }
                    setPwSubmitting(false);
                  }}
                  disabled={pwSubmitting || (pwModalMode !== 'set' && !pwOld.trim()) || (pwModalMode !== 'remove' && !pwNew.trim())}
                  className="btn-primary flex-1"
                >
                  {pwSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  {pwModalMode === 'set' ? 'Установить' : pwModalMode === 'change' ? 'Изменить' : 'Удалить'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isOwner && <p className="text-xs text-gray-600 mt-6 px-1">{t('admin.ownerNote')}</p>}

      {/* Reason Dialog */}
      {dialog.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="card p-6 max-w-md w-full">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">{t('admin.reasonDialogTitle')}</h2>
              <button onClick={() => setDialog({ action: 'ban', open: false })} className="text-gray-500 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block">
                  {t('admin.reasonLabel')} ({dialog.action === 'ban' ? t('admin.reasonBan') : t('admin.reasonMute')})
                </label>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('admin.reasonPlaceholder')}
                  rows={3} className="input-field resize-none" maxLength={500} autoFocus />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-400 mb-1.5 block flex items-center gap-1.5">
                  <Calendar size={12} /> {t('admin.expirationLabel')}
                </label>
                <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="input-field" />
                <p className="text-xs text-gray-600 mt-1">
                  {t('admin.expirationHint', { action: dialog.action === 'ban' ? t('admin.expirationBan') : t('admin.expirationMute') })}
                </p>
              </div>
              <div className="flex gap-2 pt-2">
                <button onClick={() => setDialog({ action: 'ban', open: false })} className="btn-ghost flex-1">{t('admin.cancel')}</button>
                <button onClick={submitReason} disabled={!reason.trim() || submittingReason} className="btn-primary flex-1">
                  {submittingReason ? <Loader2 size={16} className="animate-spin" /> : <Hammer size={16} />}
                  {dialog.action === 'ban' ? t('admin.banBtn') : t('admin.muteBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
