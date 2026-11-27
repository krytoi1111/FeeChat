import { useState } from 'react';
import { Hammer, LifeBuoy, Clock, X } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format';

interface MuteModalProps {
  profile: Profile;
  navigate: (path: string) => void;
  currentPath: string;
}

export function MuteModal({ profile, navigate, currentPath }: MuteModalProps) {
  const { t, lang } = useI18n();
  const [dismissed, setDismissed] = useState(false);

  // Don't show the modal on the support page — muted users can still contact support
  if (dismissed || currentPath === 'support') return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
      <div className="card p-8 max-w-md w-full text-center relative">
        <button
          onClick={() => setDismissed(true)}
          className="absolute top-4 right-4 text-gray-500 hover:text-white transition-colors"
        >
          <X size={20} />
        </button>
        <div className="w-16 h-16 mx-auto rounded-full bg-yellow-500/10 flex items-center justify-center mb-5">
          <Hammer size={32} className="text-yellow-400" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-3">{t('mute.title')}</h1>
        {profile.mute_reason && (
          <div className="mb-5">
            <p className="text-xs font-medium text-gray-500 mb-1">{t('mute.reason')}</p>
            <p className="text-sm text-gray-300 leading-relaxed bg-white/[0.03] rounded-xl p-3 border border-white/[0.06]">
              {profile.mute_reason}
            </p>
          </div>
        )}
        <div className="mb-6">
          <p className="text-xs font-medium text-gray-500 mb-1 flex items-center justify-center gap-1.5">
            <Clock size={12} />
            {t('mute.expiration')}
          </p>
          <p className="text-sm text-gray-300">{formatDateTime(profile.mute_expires_at, lang)}</p>
        </div>
        <div className="space-y-2">
          <button
            onClick={() => navigate('/support')}
            className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-brand-violet to-brand-purple transition-all hover:brightness-110 active:scale-[0.98]"
          >
            <LifeBuoy size={18} />
            {t('mute.contactSupport')}
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="w-full px-4 py-2.5 rounded-xl text-sm text-gray-400 hover:text-white transition-colors"
          >
            {t('mute.continue')}
          </button>
        </div>
      </div>
    </div>
  );
}
