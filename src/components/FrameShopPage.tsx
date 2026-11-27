import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Check, Loader2, Sparkles, ShoppingBag, Lock, Crown, X } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Avatar } from '@/components/ui';
import { getAvatarFrames, getUserFrames, purchaseFrame, equipFrame, unequipFrame } from '@/lib/api';
import type { AvatarFrame } from '@/lib/types';

interface FrameShopPageProps {
  navigate: (path: string) => void;
}

const framePreviewClass: Record<string, string> = {
  gold: 'ring-2 ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.5)]',
  gold2: 'ring-4 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.7)]',
  silver: 'ring-2 ring-gray-300 shadow-[0_0_10px_rgba(203,213,225,0.4)]',
  silver2: 'ring-4 ring-gray-300 shadow-[0_0_14px_rgba(203,213,225,0.6)]',
  neon: 'ring-2 ring-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.6)]',
  neon2: 'ring-4 ring-fuchsia-400 shadow-[0_0_18px_rgba(232,121,249,0.7)]',
};

const frameLabelKey: Record<string, string> = {
  gold: 'shop.frameGold',
  gold2: 'shop.frameGoldPro',
  silver: 'shop.frameSilver',
  silver2: 'shop.frameSilverPro',
  neon: 'shop.frameNeon',
  neon2: 'shop.frameNeonPro',
};

const frameBadgeColor: Record<string, string> = {
  gold: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  gold2: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  silver: 'bg-gray-400/10 text-gray-300 border-gray-400/20',
  silver2: 'bg-gray-300/15 text-gray-200 border-gray-300/30',
  neon: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  neon2: 'bg-fuchsia-500/10 text-fuchsia-400 border-fuchsia-500/20',
};

export function FrameShopPage({ navigate }: FrameShopPageProps) {
  const { profile, refreshProfile } = useAuth();
  const { t } = useI18n();
  const [frames, setFrames] = useState<AvatarFrame[]>([]);
  const [ownedFrames, setOwnedFrames] = useState<AvatarFrame[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [previewStyle, setPreviewStyle] = useState<string | null>(null);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [allFrames, myFrames] = await Promise.all([
        getAvatarFrames(),
        getUserFrames(profile.id),
      ]);
      setFrames(allFrames);
      setOwnedFrames(myFrames);
    } catch {
      /* ignore */
    }
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!profile) {
    return null;
  }

  const isOwned = (frameId: string) => ownedFrames.some((f) => f.id === frameId);
  const isEquipped = (style: string) => profile.frame_style === style;

  const handlePurchase = async (frame: AvatarFrame) => {
    if (actionLoading || isOwned(frame.id)) return;
    if (!confirm(t('shop.purchaseConfirm', { price: frame.price }))) return;
    setActionLoading(frame.id);
    setResult(null);
    try {
      const success = await purchaseFrame(profile.id, frame.id);
      if (success) {
        setOwnedFrames([...ownedFrames, frame]);
        setResult({ success: true, message: t('shop.purchased') });
      } else {
        setResult({ success: false, message: t('shop.insufficient') });
      }
    } catch {
      setResult({ success: false, message: t('admin.networkError') });
    }
    setActionLoading(null);
  };

  const handleEquip = async (frame: AvatarFrame) => {
    if (actionLoading) return;
    setActionLoading(frame.id);
    setResult(null);
    try {
      const success = await equipFrame(profile.id, frame.id);
      if (success) {
        await refreshProfile();
        setResult({ success: true, message: t('shop.equipSuccess') });
      } else {
        setResult({ success: false, message: t('admin.actionFailed') });
      }
    } catch {
      setResult({ success: false, message: t('admin.networkError') });
    }
    setActionLoading(null);
  };

  const handleUnequip = async () => {
    if (actionLoading) return;
    setActionLoading('unequip');
    setResult(null);
    try {
      const success = await unequipFrame(profile.id);
      if (success) {
        await refreshProfile();
        setResult({ success: true, message: t('shop.unequipSuccess') });
      } else {
        setResult({ success: false, message: t('admin.actionFailed') });
      }
    } catch {
      setResult({ success: false, message: t('admin.networkError') });
    }
    setActionLoading(null);
  };

  const previewFrameStyle = previewStyle ?? profile.frame_style ?? null;

  return (
    <div className="animate-fade-in max-w-4xl mx-auto">
      <button onClick={() => navigate('/home')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('admin.back')}
      </button>

      <div className="flex items-center gap-2 mb-2 px-1">
        <ShoppingBag size={24} className="text-brand-violet" />
        <h1 className="text-2xl font-bold">{t('shop.title')}</h1>
      </div>
      <p className="text-sm text-gray-500 mb-6 px-1">{t('shop.subtitle')}</p>

      {/* Live Preview */}
      <div className="card p-6 mb-6">
        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-400">
            <Sparkles size={12} className="text-brand-violet" /> {t('shop.preview')}
          </div>
          <Avatar
            src={profile.avatar_url}
            username={profile.username}
            size="2xl"
            frameStyle={previewFrameStyle}
          />
          <div className="text-center">
            <p className="font-semibold text-white">{profile.display_name}</p>
            <p className="text-sm text-gray-500">@{profile.username}</p>
          </div>
          {profile.frame_style && !previewStyle && (
            <button onClick={handleUnequip} disabled={actionLoading === 'unequip'}
              className="btn-ghost text-xs">
              {actionLoading === 'unequip' ? <Loader2 size={12} className="animate-spin" /> : <X size={12} />}
              {t('shop.unequip')}
            </button>
          )}
        </div>
      </div>

      {result && (
        <div className={`flex items-start gap-2 p-3 rounded-xl mb-4 animate-fade-in border ${
          result.success ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20'
        }`}>
          {result.success ? <Check size={16} className="text-green-400 flex-shrink-0 mt-0.5" /> : <Lock size={16} className="text-red-400 flex-shrink-0 mt-0.5" />}
          <p className={`text-sm ${result.success ? 'text-green-300' : 'text-red-300'}`}>{result.message}</p>
        </div>
      )}

      {/* Owned Frames */}
      <h2 className="text-sm font-semibold text-gray-400 mb-3 px-1 flex items-center gap-1.5">
        <Crown size={14} /> {t('shop.ownedFrames')}
      </h2>
      {ownedFrames.length === 0 ? (
        <div className="card p-6 mb-6 text-center">
          <p className="text-sm text-gray-500">{t('shop.noOwnedFrames')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
          {ownedFrames.map((frame) => {
            const equipped = isEquipped(frame.style);
            return (
              <button
                key={frame.id}
                onClick={() => setPreviewStyle(frame.style)}
                onMouseEnter={() => setPreviewStyle(frame.style)}
                onMouseLeave={() => setPreviewStyle(null)}
                className={`card p-4 flex flex-col items-center gap-3 transition-all hover:brightness-110 ${
                  previewFrameStyle === frame.style ? 'ring-1 ring-brand-violet/50' : ''
                }`}
              >
                <div className={`w-16 h-16 rounded-full ${framePreviewClass[frame.style] ?? ''} p-1`}>
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt="preview" className="w-full h-full object-cover rounded-full" />
                  ) : (
                    <div className="w-full h-full rounded-full bg-gradient-to-br from-brand-violet to-brand-purple flex items-center justify-center text-white font-semibold text-sm">
                      {profile.username.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <p className="text-sm font-medium text-white text-center">{t((frameLabelKey[frame.style] ?? frame.name) as never)}</p>
                {equipped ? (
                  <span className="text-xs px-2 py-1 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 flex items-center gap-1">
                    <Check size={10} /> {t('shop.equipped')}
                  </span>
                ) : (
                  <button
                    onClick={(e) => { e.stopPropagation(); handleEquip(frame); }}
                    disabled={actionLoading === frame.id}
                    className="text-xs px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 transition-all"
                  >
                    {actionLoading === frame.id ? <Loader2 size={10} className="animate-spin" /> : t('shop.equip')}
                  </button>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Available Frames */}
      <h2 className="text-sm font-semibold text-gray-400 mb-3 px-1 flex items-center gap-1.5">
        <ShoppingBag size={14} /> {t('shop.availableFrames')}
      </h2>
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={24} className="animate-spin text-brand-violet" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {frames.map((frame) => {
            const owned = isOwned(frame.id);
            const equipped = isEquipped(frame.style);
            return (
              <div
                key={frame.id}
                className="card p-5 flex items-center gap-4 transition-all hover:brightness-105"
                onMouseEnter={() => setPreviewStyle(frame.style)}
                onMouseLeave={() => setPreviewStyle(null)}
              >
                {/* Preview avatar with this frame */}
                <div className={`w-20 h-20 rounded-full ${framePreviewClass[frame.style] ?? ''} p-1.5 flex-shrink-0`}>
                  {profile.avatar_url ? (
                    <img src={profile.avatar_url} alt="preview" className="w-full h-full object-cover rounded-full" />
                  ) : (
                    <div className="w-full h-full rounded-full bg-gradient-to-br from-brand-violet to-brand-purple flex items-center justify-center text-white font-semibold">
                      {profile.username.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-semibold text-white">{t((frameLabelKey[frame.style] ?? frame.name) as never)}</h3>
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${frameBadgeColor[frame.style] ?? ''}`}>
                      {frame.price === 0 ? t('shop.free') : `${frame.price} ${t('shop.coins')}`}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mb-3 line-clamp-2">{frame.description}</p>

                  {owned ? (
                    equipped ? (
                      <span className="text-xs px-3 py-1.5 rounded-full bg-green-500/10 text-green-400 border border-green-500/20 flex items-center gap-1 w-fit">
                        <Check size={12} /> {t('shop.equipped')}
                      </span>
                    ) : (
                      <button
                        onClick={() => handleEquip(frame)}
                        disabled={actionLoading === frame.id}
                        className="text-xs px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 transition-all"
                      >
                        {actionLoading === frame.id ? <Loader2 size={12} className="animate-spin" /> : t('shop.equip')}
                      </button>
                    )
                  ) : (
                    <button
                      onClick={() => handlePurchase(frame)}
                      disabled={actionLoading === frame.id}
                      className="text-xs px-3 py-1.5 rounded-full bg-gradient-to-r from-brand-violet to-brand-purple text-white font-medium transition-all hover:brightness-110 active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
                    >
                      {actionLoading === frame.id ? <Loader2 size={12} className="animate-spin" /> : <ShoppingBag size={12} />}
                      {t('shop.purchase')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
