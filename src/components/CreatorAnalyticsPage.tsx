import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Eye, Heart, MessageCircle, Users, FileText, TrendingUp, BarChart3, Clock, Loader2, ChevronRight, ImageIcon, Mic } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { getCreatorAnalytics, trackPostView } from '@/lib/api';
import type { AnalyticsPeriod, AnalyticsData, AnalyticsPost } from '@/lib/api';
import { timeAgo } from '@/lib/format';

interface CreatorAnalyticsPageProps {
  navigate: (path: string) => void;
}

const PERIODS: { value: AnalyticsPeriod; label: string }[] = [
  { value: '15m', label: '15 минут' },
  { value: '24h', label: '24 часа' },
  { value: '7d', label: '7 дней' },
  { value: '30d', label: '30 дней' },
  { value: '1y', label: '1 год' },
];

function formatChange(current: number, previous: number | null): { text: string; positive: boolean | null } {
  if (previous === null) return { text: '—', positive: null };
  if (previous === 0) {
    if (current === 0) return { text: '0%', positive: null };
    return { text: '+∞', positive: true };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { text: '0%', positive: null };
  const sign = pct > 0 ? '+' : '';
  return { text: `${sign}${pct}%`, positive: pct > 0 };
}

function MiniBarChart({ data, labels, color }: { data: number[]; labels: string[]; color: string }) {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end gap-1 h-32 w-full">
      {data.map((v, i) => (
        <div key={i} className="flex-1 flex flex-col items-center justify-end group relative min-w-0">
          <div
            className={`w-full rounded-t transition-all duration-300 ${color}`}
            style={{ height: `${Math.max(2, (v / max) * 100)}%`, opacity: v > 0 ? 1 : 0.3 }}
          />
          {v > 0 && (
            <div className="absolute -top-6 opacity-0 group-hover:opacity-100 transition-opacity bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap z-10 pointer-events-none">
              {v}
            </div>
          )}
          {i % Math.max(1, Math.floor(data.length / 6)) === 0 && (
            <span className="text-[8px] text-gray-600 mt-1 truncate w-full text-center hidden sm:block">{labels[i]}</span>
          )}
        </div>
      ))}
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  change,
  color,
}: {
  icon: typeof Eye;
  label: string;
  value: string | number;
  change: { text: string; positive: boolean | null };
  color: string;
}) {
  return (
    <div className="card p-4 hover:bg-white/[0.04] transition-all">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${color}`}>
          <Icon size={18} />
        </div>
        <span className={`text-xs font-semibold tabular-nums ${
          change.positive === true ? 'text-green-400' :
          change.positive === false ? 'text-red-400' :
          'text-gray-600'
        }`}>
          {change.text}
        </span>
      </div>
      <p className="text-2xl font-bold text-white tabular-nums">{value}</p>
      <p className="text-xs text-gray-500 mt-1">{label}</p>
    </div>
  );
}

function TopPostCard({
  title,
  post,
  navigate,
  metricLabel,
  metricValue,
}: {
  title: string;
  post: AnalyticsPost | null;
  navigate: (path: string) => void;
  metricLabel: string;
  metricValue: number;
}) {
  if (!post || metricValue === 0) {
    return (
      <div className="card p-4">
        <h3 className="text-sm font-semibold text-gray-400 mb-3">{title}</h3>
        <div className="flex items-center justify-center py-6 text-gray-600 text-sm">
          Нет данных за этот период
        </div>
      </div>
    );
  }

  return (
    <div className="card p-4 hover:bg-white/[0.04] transition-all cursor-pointer" onClick={() => navigate(`/post/${post.id}`)}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-400">{title}</h3>
        <ChevronRight size={16} className="text-gray-600" />
      </div>
      <div className="flex gap-3">
        <div className="w-12 h-12 rounded-lg bg-white/[0.06] flex items-center justify-center flex-shrink-0 overflow-hidden">
          {post.image_url ? (
            <img src={post.image_url} alt="" className="w-full h-full object-cover" />
          ) : post.audio_url ? (
            <Mic size={20} className="text-brand-violet" />
          ) : (
            <ImageIcon size={20} className="text-gray-600" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-white truncate">{post.content || 'Без текста'}</p>
          <p className="text-xs text-gray-600 mt-0.5">{timeAgo(post.created_at)}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-white/[0.06]">
        <div className="text-center">
          <p className="text-lg font-bold text-white tabular-nums">{post.view_count}</p>
          <p className="text-[10px] text-gray-600">Просмотры</p>
        </div>
        <div className="text-center">
          <p className="text-lg font-bold text-white tabular-nums">{post.like_count}</p>
          <p className="text-[10px] text-gray-600">Лайки</p>
        </div>
        <div className="text-center">
          <p className="text-lg font-bold text-white tabular-nums">{post.comment_count}</p>
          <p className="text-[10px] text-gray-600">Комментарии</p>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-xs">
        <span className="text-gray-500">{metricLabel}:</span>
        <span className="font-semibold text-brand-violet">{metricValue}</span>
      </div>
    </div>
  );
}

export function CreatorAnalyticsPage({ navigate }: CreatorAnalyticsPageProps) {
  const { profile } = useAuth();
  const [period, setPeriod] = useState<AnalyticsPeriod>('24h');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getCreatorAnalytics(profile.id, period);
      setData(result);
    } catch {
      setError('Не удалось загрузить аналитику');
    }
    setLoading(false);
  }, [profile, period]);

  useEffect(() => { load(); }, [load]);

  if (!profile) return null;

  const s = data?.summary;
  const ts = data?.timeSeries;

  return (
    <div className="animate-fade-in max-w-4xl mx-auto">
      <button onClick={() => navigate('/settings')} className="btn-ghost mb-4 -ml-2">
        <ArrowLeft size={18} /> Назад к настройкам
      </button>

      <div className="flex items-center gap-3 mb-6 px-1">
        <div className="w-10 h-10 rounded-xl bg-brand-violet/20 flex items-center justify-center">
          <BarChart3 size={22} className="text-brand-violet" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Для креаторов</h1>
          <p className="text-sm text-gray-500">Аналитика вашего аккаунта</p>
        </div>
      </div>

      {/* Period selector */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {PERIODS.map((p) => (
          <button
            key={p.value}
            onClick={() => setPeriod(p.value)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
              period === p.value
                ? 'bg-brand-violet text-white'
                : 'bg-white/[0.04] text-gray-400 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={32} className="animate-spin text-brand-violet" />
        </div>
      )}

      {error && !loading && (
        <div className="card p-6 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <button onClick={load} className="btn-primary mt-3">Повторить</button>
        </div>
      )}

      {data && !loading && (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            <SummaryCard
              icon={Eye}
              label="Просмотры"
              value={s?.totalViews ?? 0}
              change={formatChange(s?.totalViews ?? 0, s?.prevViews ?? null)}
              color="bg-blue-500/15 text-blue-400"
            />
            <SummaryCard
              icon={Heart}
              label="Лайки"
              value={s?.totalLikes ?? 0}
              change={formatChange(s?.totalLikes ?? 0, s?.prevLikes ?? null)}
              color="bg-red-500/15 text-red-400"
            />
            <SummaryCard
              icon={MessageCircle}
              label="Комментарии"
              value={s?.totalComments ?? 0}
              change={formatChange(s?.totalComments ?? 0, s?.prevComments ?? null)}
              color="bg-emerald-500/15 text-emerald-400"
            />
            <SummaryCard
              icon={Users}
              label="Новые подписчики"
              value={s?.newFollowers ?? 0}
              change={formatChange(s?.newFollowers ?? 0, s?.prevFollowers ?? null)}
              color="bg-brand-violet/15 text-brand-violet"
            />
          </div>

          {/* Secondary stats */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
            <div className="card p-4">
              <div className="flex items-center gap-2 mb-2">
                <FileText size={16} className="text-gray-500" />
                <span className="text-xs text-gray-500">Опубликовано постов</span>
              </div>
              <p className="text-xl font-bold text-white tabular-nums">{s?.totalPosts ?? 0}</p>
            </div>
            <div className="card p-4">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp size={16} className="text-gray-500" />
                <span className="text-xs text-gray-500">Средние просмотры / пост</span>
              </div>
              <p className="text-xl font-bold text-white tabular-nums">{s?.avgViewsPerPost ?? 0}</p>
            </div>
            <div className="card p-4 col-span-2 md:col-span-1">
              <div className="flex items-center gap-2 mb-2">
                <BarChart3 size={16} className="text-gray-500" />
                <span className="text-xs text-gray-500">Вовлечённость</span>
              </div>
              <p className="text-xl font-bold text-white tabular-nums">{s?.engagementRate ?? 0}%</p>
              <p className="text-[10px] text-gray-600 mt-1">(лайки + комментарии) / просмотры</p>
            </div>
          </div>

          {/* Charts */}
          <div className="card p-5 mb-6">
            <h3 className="text-sm font-semibold text-gray-400 mb-4 flex items-center gap-2">
              <Eye size={16} className="text-blue-400" /> Просмотры за период
            </h3>
            {ts && ts.views.some((v) => v > 0) ? (
              <MiniBarChart data={ts.views} labels={ts.labels} color="bg-blue-500/60" />
            ) : (
              <div className="flex items-center justify-center h-32 text-gray-600 text-sm">Нет просмотров за этот период</div>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-4 mb-6">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-gray-400 mb-4 flex items-center gap-2">
                <Heart size={16} className="text-red-400" /> Лайки и комментарии
              </h3>
              {ts && (ts.likes.some((v) => v > 0) || ts.comments.some((v) => v > 0)) ? (
                <>
                  <p className="text-xs text-gray-600 mb-2">Лайки</p>
                  <MiniBarChart data={ts.likes} labels={ts.labels} color="bg-red-500/60" />
                  <p className="text-xs text-gray-600 mb-2 mt-4">Комментарии</p>
                  <MiniBarChart data={ts.comments} labels={ts.labels} color="bg-emerald-500/60" />
                </>
              ) : (
                <div className="flex items-center justify-center h-32 text-gray-600 text-sm">Нет данных за этот период</div>
              )}
            </div>
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-gray-400 mb-4 flex items-center gap-2">
                <Users size={16} className="text-brand-violet" /> Рост подписчиков
              </h3>
              {ts && ts.follows.some((v) => v > 0) ? (
                <MiniBarChart data={ts.follows} labels={ts.labels} color="bg-brand-violet/60" />
              ) : (
                <div className="flex items-center justify-center h-32 text-gray-600 text-sm">Нет новых подписчиков за этот период</div>
              )}
            </div>
          </div>

          {/* Top posts */}
          <h2 className="text-lg font-bold text-white mb-4 px-1">Лучшие публикации</h2>
          <div className="grid md:grid-cols-3 gap-4 mb-6">
            <TopPostCard
              title="Самый просматриваемый"
              post={data.topPosts.mostViewed}
              navigate={navigate}
              metricLabel="Просмотров"
              metricValue={data.topPosts.mostViewed?.view_count ?? 0}
            />
            <TopPostCard
              title="Самый обсуждаемый"
              post={data.topPosts.mostCommented}
              navigate={navigate}
              metricLabel="Комментариев"
              metricValue={data.topPosts.mostCommented?.comment_count ?? 0}
            />
            <TopPostCard
              title="Самый залайканный"
              post={data.topPosts.mostLiked}
              navigate={navigate}
              metricLabel="Лайков"
              metricValue={data.topPosts.mostLiked?.like_count ?? 0}
            />
          </div>

          {/* Follower attribution note */}
          <div className="card p-4 mb-6">
            <div className="flex items-start gap-3">
              <Clock size={18} className="text-gray-500 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-gray-300 mb-1">Пост, привлекший больше всего подписчиков</h3>
                <p className="text-xs text-gray-600 leading-relaxed">
                  Отслеживание атрибуции подписчиков по постам пока недоступно. 
                  Для точного определения того, какой пост привлёк нового подписчика, 
                  требуется дополнительная система отслеживания просмотров перед подпиской. 
                  Эта функция будет добавлена в будущем.
                </p>
              </div>
            </div>
          </div>

          {/* Empty state for periods with no data */}
          {(s?.totalViews === 0 && s?.totalLikes === 0 && s?.totalComments === 0 && s?.newFollowers === 0 && s?.totalPosts === 0) && (
            <div className="card p-8 text-center mb-6">
              <BarChart3 size={40} className="text-gray-700 mx-auto mb-3" />
              <p className="text-sm text-gray-500 font-medium">Нет активности за выбранный период</p>
              <p className="text-xs text-gray-600 mt-1">Попробуйте выбрать больший диапазон времени</p>
            </div>
          )}

          {/* Data collection notice */}
          <div className="card p-4">
            <div className="flex items-start gap-3">
              <Eye size={16} className="text-gray-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-gray-600 leading-relaxed">
                Просмотры записываются с момента включения системы отслеживания. 
                Данные за периоды до её запуска недоступны. 
                Каждый просмотр учитывается один раз для каждого пользователя — 
                повторные загрузки поста не увеличивают счётчик.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
