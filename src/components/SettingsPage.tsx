import { useState, useRef, useEffect } from 'react';
import { Loader2, Camera, Check, AlertCircle, Calendar, ArrowLeft, Globe, X, Lock, MessageCircle, Users, Heart, MapPin, Tag, BarChart3, ShieldOff, Repeat2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n, LANGUAGES, type Language } from '@/lib/i18n';
import { updateProfile, checkUsernameAvailable, uploadAvatar, uploadBanner, updateLanguage, updatePrivacySettings, updateContentVisibility, getFriends, getMessageAllowedUsers, saveMessageAllowedUsers, updatePersonalInfo, getBlockedUsers, unblockUser, getVisibilitySelectedUsers, saveVisibilitySelectedUsers } from '@/lib/api';
import { compressImage, validateImageFile } from '@/lib/image';
import { formatDate } from '@/lib/format';
import { Avatar, Badges } from '@/components/ui';
import { AvatarEditor } from '@/components/AvatarEditor';
import { supabase } from '@/lib/supabase';
import type { Profile, DmPermission, FollowingVisibility, ContentVisibility } from '@/lib/types';

interface SettingsPageProps {
  navigate: (path: string) => void;
}

export function SettingsPage({ navigate }: SettingsPageProps) {
  const { profile, user, refreshProfile, signOut } = useAuth();
  const { t, lang, setLang } = useI18n();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usernameAvailable, setUsernameAvailable] = useState(true);

  // Password change
  const [newPassword, setNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  // Language
  const [languageOpen, setLanguageOpen] = useState(false);
  const [languageSaving, setLanguageSaving] = useState(false);

  // Privacy
  const [isPrivate, setIsPrivate] = useState(false);
  const [dmPermission, setDmPermission] = useState<DmPermission>('all');
  const [followingVisibility, setFollowingVisibility] = useState<FollowingVisibility>('all');
  const [privacySaving, setPrivacySaving] = useState(false);
  const [privacySaved, setPrivacySaved] = useState(false);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [friendsList, setFriendsList] = useState<Profile[]>([]);
  const [allowedUserIds, setAllowedUserIds] = useState<Set<string>>(new Set());
  const [selectedUsersOpen, setSelectedUsersOpen] = useState(false);
  const [selectedUsersSaving, setSelectedUsersSaving] = useState(false);
  const [tempSelectedIds, setTempSelectedIds] = useState<Set<string>>(new Set());

  // Likes/Reposts visibility
  const [likesVisibility, setLikesVisibility] = useState<ContentVisibility>('all');
  const [repostsVisibility, setRepostsVisibility] = useState<ContentVisibility>('all');
  const [likesSelectedIds, setLikesSelectedIds] = useState<Set<string>>(new Set());
  const [repostsSelectedIds, setRepostsSelectedIds] = useState<Set<string>>(new Set());
  const [visibilityUsersOpen, setVisibilityUsersOpen] = useState<'likes' | 'reposts' | null>(null);
  const [tempVisibilityIds, setTempVisibilityIds] = useState<Set<string>>(new Set());

  // Personal info
  const [relationshipStatus, setRelationshipStatus] = useState('');
  const [age, setAge] = useState('');
  const [city, setCity] = useState('');
  const [hobbiesInput, setHobbiesInput] = useState('');
  const [personalInfoSaving, setPersonalInfoSaving] = useState(false);
  const [personalInfoSaved, setPersonalInfoSaved] = useState(false);
  const [personalInfoError, setPersonalInfoError] = useState<string | null>(null);

  // Blocked users
  const [blockedUsers, setBlockedUsers] = useState<Profile[]>([]);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  const avatarRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name);
      setUsername(profile.username);
      setBio(profile.bio ?? '');
      setIsPrivate(profile.is_private ?? false);
      setDmPermission(profile.dm_permission ?? 'all');
      setFollowingVisibility(profile.following_visibility ?? 'all');
      setLikesVisibility(profile.likes_visibility ?? 'all');
      setRepostsVisibility(profile.reposts_visibility ?? 'all');
      setRelationshipStatus(profile.relationship_status ?? '');
      setAge(profile.age != null ? String(profile.age) : '');
      setCity(profile.city ?? '');
      setHobbiesInput((profile.hobbies ?? []).join(', '));
    }
  }, [profile]);

  // Load friends and allowed users when needed
  useEffect(() => {
    if (!profile) return;
    if (dmPermission === 'selected' || selectedUsersOpen) {
      getFriends(profile.id).then(setFriendsList);
      getMessageAllowedUsers(profile.id).then((ids) => setAllowedUserIds(new Set(ids)));
    }
  }, [profile, dmPermission, selectedUsersOpen]);

  // Load blocked users
  useEffect(() => {
    if (profile) {
      getBlockedUsers().then(setBlockedUsers);
    }
  }, [profile]);

  const handleUnblock = async (userId: string) => {
    setUnblockingId(userId);
    const ok = await unblockUser(userId);
    if (ok) {
      setBlockedUsers((prev) => prev.filter((u) => u.id !== userId));
    }
    setUnblockingId(null);
  };

  if (!profile || !user) return null;

  // Check username availability when it changes (if different from current)
  useEffect(() => {
    const check = async () => {
      if (username.length >= 3 && username.toLowerCase() !== profile.username) {
        const available = await checkUsernameAvailable(username);
        setUsernameAvailable(available);
      } else {
        setUsernameAvailable(true);
      }
    };
    const t = setTimeout(check, 400);
    return () => clearTimeout(t);
  }, [username, profile.username]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file, t);
    if (err) { setError(err); return; }
    setAvatarFile(file);
  };

  const handleAvatarSave = async (blob: Blob) => {
    setAvatarUploading(true);
    setError(null);
    try {
      const url = await uploadAvatar(profile.id, blob);
      if (url) {
        await updateProfile(profile.id, { avatar_url: url });
        await refreshProfile();
      } else {
        setError(t('settings.errUploadAvatar'));
      }
    } catch {
      setError(t('settings.errProcessImage'));
    }
    setAvatarUploading(false);
    setAvatarFile(null);
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateImageFile(file, t);
    if (err) { setError(err); return; }
    setBannerUploading(true);
    setError(null);
    try {
      const blob = await compressImage(file, 1500, 0.82);
      const url = await uploadBanner(profile.id, blob);
      if (url) {
        await updateProfile(profile.id, { banner_url: url });
        await refreshProfile();
      } else {
        setError(t('settings.errUploadBanner'));
      }
    } catch {
      setError(t('settings.errProcessImage'));
    }
    setBannerUploading(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);

    if (!displayName.trim()) {
      setError(t('settings.errDisplayNameEmpty'));
      setSaving(false);
      return;
    }
    if (username.length < 3 || username.length > 20 || !/^[a-zA-Z0-9_]+$/.test(username)) {
      setError(t('settings.errUsernameFormat'));
      setSaving(false);
      return;
    }
    if (username.toLowerCase() !== profile.username && !usernameAvailable) {
      setError(t('settings.errUsernameTaken'));
      setSaving(false);
      return;
    }

    const { error: updateError } = await updateProfile(profile.id, {
      username: username.toLowerCase(),
      display_name: displayName,
      bio: bio.trim() || null,
    });

    if (updateError) {
      setError(updateError);
    } else {
      setSaved(true);
      await refreshProfile();
      setTimeout(() => setSaved(false), 3000);
    }
    setSaving(false);
  };

  const handleChangePassword = async () => {
    setPasswordSaving(true);
    setPasswordError(null);
    setPasswordSaved(false);

    if (newPassword.length < 6) {
      setPasswordError(t('settings.errPasswordLength'));
      setPasswordSaving(false);
      return;
    }

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPasswordError(error.message);
      } else {
        setPasswordSaved(true);
        setNewPassword('');
        setTimeout(() => setPasswordSaved(false), 3000);
      }
    } catch {
      setPasswordError(t('settings.errUpdatePassword'));
    }
    setPasswordSaving(false);
  };

  const handleLanguageChange = async (newLang: Language) => {
    setLanguageOpen(false);
    if (newLang === lang) return;
    setLang(newLang);
    setLanguageSaving(true);
    await updateLanguage(profile.id, newLang);
    setLanguageSaving(false);
  };

  const handleTogglePrivate = async () => {
    if (!profile) return;
    const newVal = !isPrivate;
    setIsPrivate(newVal);
    setPrivacySaving(true);
    setPrivacyError(null);
    const { error } = await updatePrivacySettings(profile.id, { is_private: newVal });
    if (error) {
      setPrivacyError(error);
      setIsPrivate(!newVal);
    } else {
      setPrivacySaved(true);
      setTimeout(() => setPrivacySaved(false), 3000);
      await refreshProfile();
    }
    setPrivacySaving(false);
  };

  const handleDmPermissionChange = async (perm: DmPermission) => {
    if (!profile) return;
    setDmPermission(perm);
    setPrivacySaving(true);
    setPrivacyError(null);
    if (perm === 'selected') {
      // Don't save yet — open the selection dialog
      setTempSelectedIds(new Set(allowedUserIds));
      setSelectedUsersOpen(true);
      setPrivacySaving(false);
      return;
    }
    const { error } = await updatePrivacySettings(profile.id, { dm_permission: perm });
    if (error) {
      setPrivacyError(error);
      setDmPermission(profile.dm_permission ?? 'all');
    } else {
      setPrivacySaved(true);
      setTimeout(() => setPrivacySaved(false), 3000);
      await refreshProfile();
    }
    setPrivacySaving(false);
  };

  const handleSaveSelectedUsers = async () => {
    if (!profile) return;
    setSelectedUsersSaving(true);
    await saveMessageAllowedUsers(profile.id, [...tempSelectedIds]);
    setAllowedUserIds(new Set(tempSelectedIds));
    const { error } = await updatePrivacySettings(profile.id, { dm_permission: 'selected' });
    if (error) {
      setPrivacyError(error);
    } else {
      setDmPermission('selected');
      setPrivacySaved(true);
      setTimeout(() => setPrivacySaved(false), 3000);
      await refreshProfile();
    }
    setSelectedUsersSaving(false);
    setSelectedUsersOpen(false);
  };

  const handleCancelSelectedUsers = () => {
    setSelectedUsersOpen(false);
    setTempSelectedIds(new Set());
    setDmPermission(profile.dm_permission ?? 'all');
  };

  const RELATIONSHIP_OPTIONS = [
    'Женат', 'Замужем', 'Нет, не ищу', 'Есть любимый человек', 'Ищу отношения',
  ];

  const handleSavePersonalInfo = async () => {
    setPersonalInfoError(null);
    setPersonalInfoSaving(true);
    const ageNum = age.trim() ? parseInt(age.trim(), 10) : null;
    if (age.trim() && (isNaN(ageNum!) || ageNum! < 1 || ageNum! > 120 || String(ageNum) !== age.trim())) {
      setPersonalInfoError('Возраст должен быть целым числом от 1 до 120');
      setPersonalInfoSaving(false);
      return;
    }
    const hobbies = hobbiesInput.split(',').map((h) => h.trim()).filter(Boolean);
    const { error } = await updatePersonalInfo(profile.id, {
      relationship_status: relationshipStatus || null,
      age: ageNum,
      city: city.trim() || null,
      hobbies: hobbies.length > 0 ? hobbies : null,
    });
    if (error) {
      setPersonalInfoError(error);
    } else {
      setPersonalInfoSaved(true);
      await refreshProfile();
      setTimeout(() => setPersonalInfoSaved(false), 3000);
    }
    setPersonalInfoSaving(false);
  };

  const handleFollowingVisibilityChange = async (vis: FollowingVisibility) => {
    if (!profile) return;
    setFollowingVisibility(vis);
    setPrivacySaving(true);
    setPrivacyError(null);
    const { error } = await updatePrivacySettings(profile.id, { following_visibility: vis });
    if (error) {
      setPrivacyError(error);
      setFollowingVisibility(profile.following_visibility ?? 'all');
    } else {
      setPrivacySaved(true);
      setTimeout(() => setPrivacySaved(false), 3000);
      await refreshProfile();
    }
    setPrivacySaving(false);
  };

  const handleVisibilityChange = async (kind: 'likes' | 'reposts', vis: ContentVisibility) => {
    if (!profile) return;
    if (kind === 'likes') setLikesVisibility(vis); else setRepostsVisibility(vis);
    setPrivacySaving(true);
    setPrivacyError(null);
    if (vis === 'selected') {
      const current = kind === 'likes' ? likesSelectedIds : repostsSelectedIds;
      setTempVisibilityIds(new Set(current));
      setVisibilityUsersOpen(kind);
      setPrivacySaving(false);
      return;
    }
    const { error } = await updateContentVisibility(profile.id, kind === 'likes' ? { likes_visibility: vis } : { reposts_visibility: vis });
    if (error) {
      setPrivacyError(error);
      if (kind === 'likes') setLikesVisibility(profile.likes_visibility ?? 'all');
      else setRepostsVisibility(profile.reposts_visibility ?? 'all');
    } else {
      setPrivacySaved(true);
      setTimeout(() => setPrivacySaved(false), 3000);
      await refreshProfile();
    }
    setPrivacySaving(false);
  };

  const openVisibilityUsers = async (kind: 'likes' | 'reposts') => {
    if (!profile) return;
    if (friendsList.length === 0) getFriends(profile.id).then(setFriendsList);
    const ids = await getVisibilitySelectedUsers(profile.id, kind);
    const idSet = new Set(ids.map((p) => p.id));
    if (kind === 'likes') setLikesSelectedIds(idSet); else setRepostsSelectedIds(idSet);
    setTempVisibilityIds(idSet);
    setVisibilityUsersOpen(kind);
  };

  const handleSaveVisibilityUsers = async () => {
    if (!profile || !visibilityUsersOpen) return;
    const kind = visibilityUsersOpen;
    await saveVisibilitySelectedUsers(profile.id, kind, [...tempVisibilityIds]);
    const { error } = await updateContentVisibility(profile.id, kind === 'likes' ? { likes_visibility: 'selected' } : { reposts_visibility: 'selected' });
    if (!error) {
      if (kind === 'likes') setLikesVisibility('selected'); else setRepostsVisibility('selected');
      setPrivacySaved(true);
      setTimeout(() => setPrivacySaved(false), 3000);
      await refreshProfile();
    } else {
      setPrivacyError(error);
    }
    setVisibilityUsersOpen(null);
  };

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate(`/profile/${profile.username}`)} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('settings.backToProfile')}
      </button>

      <h1 className="text-2xl font-bold mb-6 px-1">{t('settings.title')}</h1>

      {/* App Language */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('settings.appLanguage')}</h2>
        <button
          onClick={() => setLanguageOpen(true)}
          className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] transition-all text-left"
        >
          <Globe size={20} className="text-brand-violet flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white">{t('settings.appLanguage')}</p>
            <p className="text-xs text-gray-500 mt-0.5">{t('settings.languageDescription')}</p>
          </div>
          <span className="text-sm text-gray-400 flex-shrink-0">
            {lang === 'en' ? t('settings.languageEnglish') : t('settings.languageRussian')}
          </span>
        </button>
      </section>

      {/* Media Section */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('settings.profileMedia')}</h2>

        {/* Banner */}
        <div className="mb-5">
          <label className="text-xs text-gray-500 mb-2 block">{t('settings.banner')}</label>
          <div className="relative h-32 rounded-xl overflow-hidden bg-gradient-to-br from-brand-purple via-brand-violet to-brand-blue group">
            {profile.banner_url && <img src={profile.banner_url} alt="banner" className="w-full h-full object-cover" />}
            <button
              onClick={() => bannerRef.current?.click()}
              className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-colors"
            >
              <span className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-2 text-sm text-white">
                {bannerUploading ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                {t('settings.changeBanner')}
              </span>
            </button>
            <input ref={bannerRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" onChange={handleBannerUpload} className="hidden" />
          </div>
        </div>

        {/* Avatar */}
        <div>
          <label className="text-xs text-gray-500 mb-2 block">{t('settings.avatar')}</label>
          <div className="flex items-center gap-4">
            <div className="relative group">
              <Avatar src={profile.avatar_url} username={profile.username} size="xl" frameStyle={profile.frame_style} />
              <button
                onClick={() => avatarRef.current?.click()}
                className="absolute inset-0 rounded-full flex items-center justify-center bg-black/0 group-hover:bg-black/50 transition-colors"
              >
                {avatarUploading
                  ? <Loader2 size={20} className="animate-spin text-white opacity-0 group-hover:opacity-100" />
                  : <Camera size={20} className="text-white opacity-0 group-hover:opacity-100" />
                }
              </button>
              <input ref={avatarRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" onChange={handleAvatarUpload} className="hidden" />
            </div>
            <div>
              <p className="text-sm text-gray-300">{t('settings.clickChangeAvatar')}</p>
              <p className="text-xs text-gray-500 mt-1">{t('settings.avatarHint')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Profile Info */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('settings.profileInfo')}</h2>
        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('settings.displayName')}</label>
            <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} className="input-field" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('settings.username')}</label>
            <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} className="input-field" />
            {username.toLowerCase() !== profile.username && username.length >= 3 && (
              <p className={`text-xs mt-1 ${usernameAvailable ? 'text-green-400' : 'text-red-400'}`}>
                {usernameAvailable ? t('settings.usernameAvailable') : t('settings.usernameTaken')}
              </p>
            )}
            <p className="text-xs text-gray-600 mt-1">{t('settings.usernameHint')}</p>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('settings.bio')}</label>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={200} rows={3} className="input-field resize-none" placeholder={t('settings.bioPlaceholder')} />
            <p className="text-xs text-gray-600 mt-1">{bio.length}/200</p>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 mt-4 animate-fade-in">
            <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        <div className="flex items-center gap-3 mt-4">
          <button onClick={handleSave} disabled={saving} className="btn-primary">
            {saving ? <Loader2 size={16} className="animate-spin" /> : null}
            {t('settings.saveChanges')}
          </button>
          {saved && (
            <span className="flex items-center gap-1 text-sm text-green-400 animate-fade-in">
              <Check size={16} /> {t('settings.saved')}
            </span>
          )}
        </div>
      </section>

      {/* Privacy */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('settings.privacy')}</h2>

        {/* Private Profile */}
        <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.03] mb-3">
          <div className="flex items-center gap-3">
            <Lock size={18} className="text-gray-400 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">{t('settings.privateProfile')}</p>
              <p className="text-xs text-gray-500 mt-0.5">{t('settings.privateProfileHint')}</p>
            </div>
          </div>
          <button
            onClick={handleTogglePrivate}
            disabled={privacySaving}
            className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${isPrivate ? 'bg-brand-violet' : 'bg-gray-700'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${isPrivate ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        {/* DM Permission */}
        <div className="p-3.5 rounded-xl bg-white/[0.03]">
          <div className="flex items-center gap-3 mb-3">
            <MessageCircle size={18} className="text-gray-400 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">{t('settings.whoCanMessageMe')}</p>
              <p className="text-xs text-gray-500 mt-0.5">{t('settings.whoCanMessageHint')}</p>
            </div>
          </div>
          <div className="space-y-2 ml-7">
            {([
              { value: 'all', label: t('settings.dmAll') },
              { value: 'friends', label: t('settings.dmFriends') },
              { value: 'selected', label: t('settings.dmSelected') },
              { value: 'nobody', label: t('settings.dmNobody') },
            ] as { value: DmPermission; label: string }[]).map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleDmPermissionChange(opt.value)}
                disabled={privacySaving}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-all text-left ${
                  dmPermission === opt.value
                    ? 'bg-brand-violet/10 text-white ring-1 ring-brand-violet/30'
                    : 'text-gray-400 hover:bg-white/[0.03]'
                }`}
              >
                <span className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                  dmPermission === opt.value ? 'border-brand-violet' : 'border-gray-600'
                }`}>
                  {dmPermission === opt.value && <span className="w-2 h-2 rounded-full bg-brand-violet" />}
                </span>
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Following Visibility */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] mt-3">
          <div className="flex items-center gap-3 mb-3">
            <Users size={18} className="text-gray-400 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">{t('settings.whoCanSeeFollowing')}</p>
              <p className="text-xs text-gray-500 mt-0.5">{t('settings.whoCanSeeFollowingHint')}</p>
            </div>
          </div>
          <div className="space-y-2 ml-7">
            {([
              { value: 'all', label: t('settings.followingVisAll') },
              { value: 'friends', label: t('settings.followingVisFriends') },
              { value: 'me', label: t('settings.followingVisMe') },
            ] as { value: FollowingVisibility; label: string }[]).map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleFollowingVisibilityChange(opt.value)}
                disabled={privacySaving}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-all text-left ${
                  followingVisibility === opt.value
                    ? 'bg-brand-violet/10 text-white ring-1 ring-brand-violet/30'
                    : 'text-gray-400 hover:bg-white/[0.03]'
                }`}
              >
                <span className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                  followingVisibility === opt.value ? 'border-brand-violet' : 'border-gray-600'
                }`}>
                  {followingVisibility === opt.value && <span className="w-2 h-2 rounded-full bg-brand-violet" />}
                </span>
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Likes Visibility */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] mt-3">
          <div className="flex items-center gap-3 mb-3">
            <Heart size={18} className="text-gray-400 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">{t('settings.whoCanSeeLikes')}</p>
              <p className="text-xs text-gray-500 mt-0.5">{t('settings.whoCanSeeLikesHint')}</p>
            </div>
          </div>
          <div className="space-y-2 ml-7">
            {([
              { value: 'all', label: t('settings.visAll') },
              { value: 'friends', label: t('settings.visFriends') },
              { value: 'selected', label: t('settings.visSelected') },
              { value: 'nobody', label: t('settings.visNobody') },
            ] as { value: ContentVisibility; label: string }[]).map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleVisibilityChange('likes', opt.value)}
                disabled={privacySaving}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-all text-left ${
                  likesVisibility === opt.value
                    ? 'bg-brand-violet/10 text-white ring-1 ring-brand-violet/30'
                    : 'text-gray-400 hover:bg-white/[0.03]'
                }`}
              >
                <span className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                  likesVisibility === opt.value ? 'border-brand-violet' : 'border-gray-600'
                }`}>
                  {likesVisibility === opt.value && <span className="w-2 h-2 rounded-full bg-brand-violet" />}
                </span>
                {opt.label}
              </button>
            ))}
            {likesVisibility === 'selected' && (
              <button
                onClick={() => openVisibilityUsers('likes')}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-brand-violet hover:bg-white/[0.03] transition-all text-left ml-6"
              >
                <Users size={16} /> {t('settings.chooseSelectedUsers')}
              </button>
            )}
          </div>
        </div>

        {/* Reposts Visibility */}
        <div className="p-3.5 rounded-xl bg-white/[0.03] mt-3">
          <div className="flex items-center gap-3 mb-3">
            <Repeat2 size={18} className="text-gray-400 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">{t('settings.whoCanSeeReposts')}</p>
              <p className="text-xs text-gray-500 mt-0.5">{t('settings.whoCanSeeRepostsHint')}</p>
            </div>
          </div>
          <div className="space-y-2 ml-7">
            {([
              { value: 'all', label: t('settings.visAll') },
              { value: 'friends', label: t('settings.visFriends') },
              { value: 'selected', label: t('settings.visSelected') },
              { value: 'nobody', label: t('settings.visNobody') },
            ] as { value: ContentVisibility; label: string }[]).map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleVisibilityChange('reposts', opt.value)}
                disabled={privacySaving}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-all text-left ${
                  repostsVisibility === opt.value
                    ? 'bg-brand-violet/10 text-white ring-1 ring-brand-violet/30'
                    : 'text-gray-400 hover:bg-white/[0.03]'
                }`}
              >
                <span className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                  repostsVisibility === opt.value ? 'border-brand-violet' : 'border-gray-600'
                }`}>
                  {repostsVisibility === opt.value && <span className="w-2 h-2 rounded-full bg-brand-violet" />}
                </span>
                {opt.label}
              </button>
            ))}
            {repostsVisibility === 'selected' && (
              <button
                onClick={() => openVisibilityUsers('reposts')}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-brand-violet hover:bg-white/[0.03] transition-all text-left ml-6"
              >
                <Users size={16} /> {t('settings.chooseSelectedUsers')}
              </button>
            )}
          </div>
        </div>

        {privacyError && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 mt-3 animate-fade-in">
            <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">{privacyError}</p>
          </div>
        )}
        {privacySaved && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-green-500/10 border border-green-500/20 mt-3 animate-fade-in">
            <Check size={16} className="text-green-400" />
            <p className="text-sm text-green-300">{t('settings.privacySaved')}</p>
          </div>
        )}
      </section>

      {/* Blocked Users */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4 flex items-center gap-2">
          <ShieldOff size={16} /> {t('settings.blockedUsers')}
        </h2>
        <p className="text-xs text-gray-500 mb-4">{t('settings.blockedUsersHint')}</p>
        {blockedUsers.length === 0 ? (
          <p className="text-sm text-gray-600 py-3 text-center">{t('settings.noBlockedUsers')}</p>
        ) : (
          <div className="space-y-2">
            {blockedUsers.map((blocked) => (
              <div key={blocked.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03]">
                <Avatar src={blocked.avatar_url} username={blocked.username} size="sm" frameStyle={blocked.frame_style} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-white truncate">{blocked.display_name}</span>
                    {blocked.badges && blocked.badges.length > 0 && <Badges badges={blocked.badges} size={12} />}
                  </div>
                  <p className="text-xs text-gray-500 truncate">@{blocked.username}</p>
                </div>
                <button
                  onClick={() => handleUnblock(blocked.id)}
                  disabled={unblockingId === blocked.id}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-gray-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.1] transition-all disabled:opacity-50 flex-shrink-0"
                >
                  {unblockingId === blocked.id ? <Loader2 size={12} className="animate-spin" /> : t('settings.unblock')}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Personal Info */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">Личная информация</h2>
        <div className="space-y-4">
          {/* Relationship status */}
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1.5 block">
              <Heart size={13} className="text-red-400" /> Семейное положение
            </label>
            <div className="flex flex-wrap gap-2">
              {RELATIONSHIP_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  onClick={() => setRelationshipStatus(relationshipStatus === opt ? '' : opt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${
                    relationshipStatus === opt
                      ? 'bg-red-500/10 border-red-500/30 text-red-400'
                      : 'border-white/10 text-gray-400 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {opt}
                </button>
              ))}
              {relationshipStatus && (
                <button onClick={() => setRelationshipStatus('')} className="px-3 py-1.5 rounded-lg text-xs text-gray-500 hover:text-red-400 transition-colors">
                  Очистить
                </button>
              )}
            </div>
          </div>
          {/* Age */}
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1.5 block">
              <Calendar size={13} /> Возраст
            </label>
            <input
              type="number"
              min={1} max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="Например: 25"
              className="input-field w-32"
            />
          </div>
          {/* City */}
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1.5 block">
              <MapPin size={13} className="text-brand-violet" /> Город
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Например: Москва"
              maxLength={100}
              className="input-field"
            />
          </div>
          {/* Hobbies */}
          <div>
            <label className="text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1.5 block">
              <Tag size={13} className="text-emerald-400" /> Увлечения
            </label>
            <input
              type="text"
              value={hobbiesInput}
              onChange={(e) => setHobbiesInput(e.target.value)}
              placeholder="Музыка, спорт, путешествия"
              maxLength={300}
              className="input-field"
            />
            <p className="text-xs text-gray-600 mt-1">Перечислите через запятую</p>
            {hobbiesInput.trim() && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {hobbiesInput.split(',').map((h) => h.trim()).filter(Boolean).map((h) => (
                  <span key={h} className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-xs">{h}</span>
                ))}
              </div>
            )}
          </div>
        </div>
        {personalInfoError && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 mt-4">
            <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">{personalInfoError}</p>
          </div>
        )}
        <div className="flex items-center gap-3 mt-4">
          <button onClick={handleSavePersonalInfo} disabled={personalInfoSaving} className="btn-primary">
            {personalInfoSaving ? <Loader2 size={16} className="animate-spin" /> : null}
            Сохранить
          </button>
          {personalInfoSaved && (
            <span className="flex items-center gap-1 text-sm text-green-400 animate-fade-in">
              <Check size={16} /> Сохранено
            </span>
          )}
        </div>
      </section>

      {/* Password */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('settings.changePassword')}</h2>
        <div>
          <label className="text-xs font-medium text-gray-400 mb-1.5 block">{t('settings.newPassword')}</label>
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" className="input-field" />
        </div>
        {passwordError && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 mt-4 animate-fade-in">
            <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">{passwordError}</p>
          </div>
        )}
        <div className="flex items-center gap-3 mt-4">
          <button onClick={handleChangePassword} disabled={passwordSaving} className="btn-primary">
            {passwordSaving ? <Loader2 size={16} className="animate-spin" /> : null}
            {t('settings.updatePassword')}
          </button>
          {passwordSaved && (
            <span className="flex items-center gap-1 text-sm text-green-400 animate-fade-in">
              <Check size={16} /> {t('settings.passwordUpdated')}
            </span>
          )}
        </div>
      </section>

      {/* Creator Analytics */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">Для креаторов</h2>
        <button
          onClick={() => navigate('/creator-analytics')}
          className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] transition-all text-left"
        >
          <BarChart3 size={20} className="text-brand-violet flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white">Аналитика для креаторов</p>
            <p className="text-xs text-gray-500 mt-0.5">Просмотры, лайки, комментарии и рост подписчиков</p>
          </div>
          <ArrowLeft size={18} className="text-gray-600 rotate-180 flex-shrink-0" />
        </button>
      </section>

      {/* Account Info */}
      <section className="card p-5 mb-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">{t('settings.account')}</h2>
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Calendar size={16} />
          <span>{t('settings.memberSince', { date: formatDate(profile.created_at, lang) })}</span>
        </div>
        <button
          onClick={async () => { await signOut(); navigate('/'); }}
          className="mt-4 px-4 py-2.5 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/10 transition-all"
        >
          {t('settings.signOut')}
        </button>
      </section>

      {/* Language Selection Modal */}
      {languageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setLanguageOpen(false)}>
          <div className="card p-5 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">{t('settings.appLanguage')}</h2>
              <button onClick={() => setLanguageOpen(false)} className="text-gray-500 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-2">
              {LANGUAGES.map((opt) => (
                <button
                  key={opt.code}
                  onClick={() => handleLanguageChange(opt.code)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all ${
                    lang === opt.code
                      ? 'bg-brand-violet/10 border border-brand-violet/30'
                      : 'bg-white/[0.03] hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  <Globe size={18} className={lang === opt.code ? 'text-brand-violet' : 'text-gray-500'} />
                  <span className={`text-sm font-medium ${lang === opt.code ? 'text-white' : 'text-gray-300'}`}>
                    {opt.nativeLabel}
                  </span>
                  {lang === opt.code && <Check size={16} className="ml-auto text-brand-violet" />}
                </button>
              ))}
            </div>
            {languageSaving && (
              <p className="text-xs text-gray-500 mt-3 text-center flex items-center justify-center gap-1.5">
                <Loader2 size={12} className="animate-spin" />
              </p>
            )}
          </div>
        </div>
      )}

      {avatarFile && (
        <AvatarEditor
          file={avatarFile}
          onSave={handleAvatarSave}
          onCancel={() => setAvatarFile(null)}
        />
      )}

      {/* Selected Users Modal */}
      {selectedUsersOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={handleCancelSelectedUsers}>
          <div className="card p-5 max-w-md w-full max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">{t('settings.selectFriends')}</h2>
              <button onClick={handleCancelSelectedUsers} className="text-gray-500 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-3">{t('settings.selectFriendsHint')}</p>
            <div className="flex-1 overflow-y-auto space-y-1 mb-4">
              {friendsList.length === 0 ? (
                <div className="text-center py-8">
                  <Users size={32} className="text-gray-600 mx-auto mb-2" />
                  <p className="text-sm text-gray-500">{t('settings.noFriends')}</p>
                </div>
              ) : (
                friendsList.map((friend) => {
                  const selected = tempSelectedIds.has(friend.id);
                  return (
                    <button
                      key={friend.id}
                      onClick={() => {
                        setTempSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(friend.id)) next.delete(friend.id);
                          else next.add(friend.id);
                          return next;
                        });
                      }}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-all text-left ${
                        selected ? 'bg-brand-violet/10 ring-1 ring-brand-violet/30' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <Avatar src={friend.avatar_url} username={friend.username} size="sm" frameStyle={friend.frame_style} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{friend.display_name}</p>
                        <p className="text-xs text-gray-500 truncate">@{friend.username}</p>
                      </div>
                      {friend.badges && friend.badges.length > 0 && <Badges badges={friend.badges} size={12} />}
                      <span className={`w-5 h-5 rounded-md border-2 flex-shrink-0 flex items-center justify-center ${
                        selected ? 'bg-brand-violet border-brand-violet' : 'border-gray-600'
                      }`}>
                        {selected && <Check size={14} className="text-white" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex gap-2">
              <button onClick={handleCancelSelectedUsers} className="btn-ghost flex-1">{t('settings.cancel')}</button>
              <button onClick={handleSaveSelectedUsers} disabled={selectedUsersSaving} className="btn-primary flex-1">
                {selectedUsersSaving ? <Loader2 size={16} className="animate-spin" /> : null}
                {t('settings.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visibility Selected Users Modal */}
      {visibilityUsersOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setVisibilityUsersOpen(null)}>
          <div className="card p-5 max-w-md w-full max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-white">{t('settings.selectFriends')}</h2>
              <button onClick={() => setVisibilityUsersOpen(null)} className="text-gray-500 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-3">{t('settings.selectFriendsHint')}</p>
            <div className="flex-1 overflow-y-auto space-y-1 mb-4">
              {friendsList.length === 0 ? (
                <div className="text-center py-8">
                  <Users size={32} className="text-gray-600 mx-auto mb-2" />
                  <p className="text-sm text-gray-500">{t('settings.noFriends')}</p>
                </div>
              ) : (
                friendsList.map((friend) => {
                  const selected = tempVisibilityIds.has(friend.id);
                  return (
                    <button
                      key={friend.id}
                      onClick={() => {
                        setTempVisibilityIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(friend.id)) next.delete(friend.id);
                          else next.add(friend.id);
                          return next;
                        });
                      }}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-all text-left ${
                        selected ? 'bg-brand-violet/10 ring-1 ring-brand-violet/30' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <Avatar src={friend.avatar_url} username={friend.username} size="sm" frameStyle={friend.frame_style} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{friend.display_name}</p>
                        <p className="text-xs text-gray-500 truncate">@{friend.username}</p>
                      </div>
                      <span className={`w-5 h-5 rounded-md border-2 flex-shrink-0 flex items-center justify-center ${
                        selected ? 'bg-brand-violet border-brand-violet' : 'border-gray-600'
                      }`}>
                        {selected && <Check size={14} className="text-white" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setVisibilityUsersOpen(null)} className="btn-ghost flex-1">{t('settings.cancel')}</button>
              <button onClick={handleSaveVisibilityUsers} className="btn-primary flex-1">{t('settings.save')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
