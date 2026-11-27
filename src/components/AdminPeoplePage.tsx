import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Users, Wifi, FileText } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { getAdminStats } from '@/lib/api';
import { formatCount } from '@/lib/format';
import { Spinner } from '@/components/ui';

interface AdminPeoplePageProps {
  navigate: (path: string) => void;
}

export function AdminPeoplePage({ navigate }: AdminPeoplePageProps) {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [stats, setStats] = useState({ totalAccounts: 0, onlineAccounts: 0, totalPosts: 0 });
  const [loading, setLoading] = useState(true);

  const isOwner = profile?.role === 'owner';

  const load = useCallback(async () => {
    setLoading(true);
    const data = await getAdminStats();
    setStats(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isOwner) { setLoading(false); return; }
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [load, isOwner]);

  if (!isOwner) {
    return (
      <div className="flex flex-col items-center justify-center py-20 animate-fade-in">
        <Users size={48} className="text-gray-600 mb-4" />
        <h1 className="text-xl font-bold text-gray-300">{t('adminPeople.accessDenied')}</h1>
        <p className="text-sm text-gray-500 mt-2">{t('adminPeople.noPermission')}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="w-8 h-8" />
      </div>
    );
  }

  const cards = [
    {
      label: t('adminPeople.totalAccounts'),
      value: stats.totalAccounts,
      Icon: Users,
      bg: 'bg-brand-violet/10',
      iconColor: 'text-brand-violet',
    },
    {
      label: t('adminPeople.onlineAccounts'),
      value: stats.onlineAccounts,
      Icon: Wifi,
      bg: 'bg-emerald-500/10',
      iconColor: 'text-emerald-400',
    },
    {
      label: t('adminPeople.totalPosts'),
      value: stats.totalPosts,
      Icon: FileText,
      bg: 'bg-brand-blue/10',
      iconColor: 'text-brand-blue',
    },
  ];

  return (
    <div className="animate-fade-in">
      <button onClick={() => navigate('/admin')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> {t('adminPeople.back')}
      </button>

      <div className="flex items-center gap-2 mb-6 px-1">
        <Users size={22} className="text-brand-violet" />
        <h1 className="text-xl font-bold">{t('adminPeople.title')}</h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {cards.map((card) => (
          <div key={card.label} className="card p-5 animate-fade-in">
            <div className={'w-12 h-12 rounded-xl ' + card.bg + ' flex items-center justify-center mb-4'}>
              <card.Icon size={24} className={card.iconColor} />
            </div>
            <p className="text-3xl font-bold text-white">{formatCount(card.value)}</p>
            <p className="text-sm text-gray-500 mt-1">{card.label}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-gray-600 mt-6 px-1">
        {t('adminPeople.statsNote')}
      </p>
    </div>
  );
}
