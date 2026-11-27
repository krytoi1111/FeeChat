import { type ReactNode } from 'react';
import { BadgeCheck, Star, Heart, Code, Shield } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { BadgeType, FrameStyle } from '@/lib/types';

interface AvatarProps {
  src?: string | null;
  username: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  onClick?: () => void;
  frameStyle?: string | null;
  className?: string;
}

const sizeMap = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
  '2xl': 'w-28 h-28 text-3xl',
};

const framePadding: Record<string, string> = {
  xs: 'p-0.5',
  sm: 'p-0.5',
  md: 'p-1',
  lg: 'p-1.5',
  xl: 'p-2',
  '2xl': 'p-2.5',
};

const frameClass: Record<string, string> = {
  gold: 'ring-2 ring-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)]',
  gold2: 'ring-4 ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.7)]',
  silver: 'ring-2 ring-gray-300 shadow-[0_0_8px_rgba(203,213,225,0.4)]',
  silver2: 'ring-4 ring-gray-300 shadow-[0_0_12px_rgba(203,213,225,0.6)]',
  neon: 'ring-2 ring-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.6)]',
  neon2: 'ring-4 ring-fuchsia-400 shadow-[0_0_16px_rgba(232,121,249,0.7)]',
};

export function Avatar({ src, username, size = 'md', onClick, frameStyle, className = '' }: AvatarProps) {
  const initials = username.slice(0, 2).toUpperCase();
  const frame = frameStyle && frameClass[frameStyle] ? frameClass[frameStyle] : 'ring-1 ring-white/10';
  const isImageFrame = frameStyle?.startsWith('img:');

  return (
    <div
      className={`relative ${sizeMap[size]} rounded-full flex-shrink-0 ${!isImageFrame ? `${frame} ${frameStyle ? framePadding[size] : ''}` : 'p-0'} ${onClick ? 'cursor-pointer transition-all' : ''} ${onClick && !frameStyle ? 'hover:ring-brand-violet/50' : ''} ${className}`}
      onClick={onClick}
    >
      {isImageFrame ? (
        <>
          <div className="absolute inset-0 z-10 pointer-events-none">
            <img src={frameStyle!.slice(4)} alt="" className="w-full h-full object-contain" />
          </div>
          <div className="w-full h-full rounded-full overflow-hidden">
            {src ? (
              <img src={src} alt={username} className="w-full h-full object-cover rounded-full" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-brand-violet to-brand-purple text-white font-semibold rounded-full">
                {initials}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {src ? (
            <img src={src} alt={username} className="w-full h-full object-cover rounded-full" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-brand-violet to-brand-purple text-white font-semibold rounded-full">
              {initials}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div className={`animate-spin rounded-full border-2 border-white/10 border-t-brand-violet ${className}`} />
  );
}

export function EmptyState({ icon, title, subtitle, action }: { icon?: ReactNode; title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center animate-fade-in">
      {icon && <div className="mb-4 text-gray-500">{icon}</div>}
      <h3 className="text-lg font-semibold text-gray-200">{title}</h3>
      {subtitle && <p className="mt-1 text-sm text-gray-500 max-w-sm">{subtitle}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-lg ${className}`} />;
}

const BADGE_CONFIG: Record<BadgeType, { icon: typeof BadgeCheck; titleKey: 'verified.official' | 'verified.contentCreator' | 'verified.sponsor' | 'verified.dev'; className: string }> = {
  official: { icon: BadgeCheck, titleKey: 'verified.official', className: 'text-brand-violet fill-brand-violet/20' },
  content_creator: { icon: Star, titleKey: 'verified.contentCreator', className: 'text-amber-400 fill-amber-400/20' },
  sponsor: { icon: Heart, titleKey: 'verified.sponsor', className: 'text-pink-400 fill-pink-400/20' },
  dev: { icon: Code, titleKey: 'verified.dev', className: 'text-green-400 fill-green-400/20' },
};

export function Badges({ badges, size = 14 }: { badges?: BadgeType[] | null; size?: number }) {
  const { t } = useI18n();
  if (!badges || badges.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 flex-shrink-0">
      {badges.map((badge) => {
        const cfg = BADGE_CONFIG[badge];
        if (!cfg) return null;
        const Icon = cfg.icon;
        return (
          <span key={badge} title={t(cfg.titleKey)} className="inline-flex items-center flex-shrink-0 cursor-default">
            <Icon size={size} className={cfg.className} />
          </span>
        );
      })}
    </span>
  );
}

export function CommunityVerifiedBadge({ size = 14 }: { size?: number }) {
  const { t } = useI18n();
  return (
    <span
      title={t('community.verifiedBadge')}
      className="inline-flex items-center flex-shrink-0 cursor-default"
    >
      <BadgeCheck size={size} className="text-brand-blue fill-brand-blue/20" />
    </span>
  );
}

interface HashtagTextProps {
  text: string;
  onHashtagClick: (tag: string) => void;
  className?: string;
}

export function HashtagText({ text, onHashtagClick, className = '' }: HashtagTextProps) {
  const parts = text.split(/(#[A-Za-z0-9_А-Яа-яёЁ]+)/g);
  return (
    <span className={className}>
      {parts.map((part, i) => {
        if (/^#[A-Za-z0-9_А-Яа-яёЁ]+$/.test(part)) {
          const tag = part.slice(1);
          return (
            <button
              key={i}
              onClick={(e) => {
                e.stopPropagation();
                onHashtagClick(tag);
              }}
              className="text-brand-violet hover:underline inline"
            >
              {part}
            </button>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}
