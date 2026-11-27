import { Ban, LifeBuoy, Clock, ShieldAlert } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format';

interface BanModalProps {
  profile: Profile;
  navigate: (path: string) => void;
}

export function BanModal({ profile, navigate }: BanModalProps) {
  const { t, lang } = useI18n();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md animate-fade-in">
        <div className="card p-8 text-center overflow-hidden">
          {/* Glow accent */}
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full bg-red-500/20 blur-3xl pointer-events-none" />

          <div className="relative">
            {/* Icon */}
            <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-red-500/20 to-red-600/10 border border-red-500/20 flex items-center justify-center mb-6">
              <ShieldAlert size={40} className="text-red-400" />
            </div>

            {/* Title */}
            <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2">
              {t('ban.title')}
            </h1>

            {/* Description */}
            <p className="text-sm text-gray-400 mb-6 leading-relaxed">
              {t('ban.description')}
            </p>

            {/* Reason */}
            <div className="mb-4 text-left">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Ban size={12} />
                {t('ban.reason')}
              </p>
              <div className="bg-white/[0.03] border border-white/[0.06] rounded-2xl px-4 py-3">
                <p className="text-sm text-gray-200 leading-relaxed">
                  {profile.ban_reason?.trim() || t('ban.noReason')}
                </p>
              </div>
            </div>

            {/* Expiration */}
            <div className="mb-8 text-left">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Clock size={12} />
                {t('ban.expiration')}
              </p>
              <div className="bg-white/[0.03] border border-white/[0.06] rounded-2xl px-4 py-3">
                <p className="text-sm text-gray-200 font-medium">
                  {formatDateTime(profile.ban_expires_at, lang)}
                </p>
              </div>
            </div>

            {/* Support button */}
            <button
              onClick={() => navigate('/support')}
              className="w-full flex items-center justify-center gap-2.5 px-5 py-4 rounded-2xl text-base font-semibold text-white bg-gradient-to-r from-brand-violet to-brand-purple transition-all duration-200 hover:brightness-110 hover:shadow-lg hover:shadow-brand-violet/20 active:scale-[0.98]"
            >
              <LifeBuoy size={20} />
              {t('ban.contactSupport')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
