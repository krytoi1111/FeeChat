import { useState, useEffect, useCallback } from 'react';
import { Plus } from 'lucide-react';
import type { Story } from '@/lib/types';
import { getFollowingStories, markStoryViewed } from '@/lib/api';
import type { FollowingStoryGroup } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Avatar, Badges } from '@/components/ui';

interface StoriesBarProps {
  onOpenViewer: (stories: Story[], index: number, authorId: string) => void;
  onOpenCreator: () => void;
}

export function StoriesBar({ onOpenViewer, onOpenCreator }: StoriesBarProps) {
  const { user, profile } = useAuth();
  const { t } = useI18n();
  const [groups, setGroups] = useState<FollowingStoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const data = await getFollowingStories(user.id);
    setGroups(data);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 60000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    let previousY = window.scrollY;
    const handleScroll = () => {
      const currentY = window.scrollY;
      if (currentY <= 12) setHidden(false);
      else if (currentY > previousY + 4) setHidden(true);
      else if (currentY < previousY - 4) setHidden(false);
      previousY = currentY;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleClick = async (group: FollowingStoryGroup) => {
    const index = 0;
    onOpenViewer(group.stories, index, group.author.id);

    // Mark unviewed stories as viewed
    const unviewed = group.stories.filter((s: Story) => !s.viewed_by_me);
    for (const s of unviewed) {
      await markStoryViewed(s.id);
    }

    // Update local state
    setGroups((prev) =>
      prev.map((g: FollowingStoryGroup) => {
        if (g.author.id !== group.author.id) return g;
        return {
          ...g,
          stories: g.stories.map((s: Story) => ({ ...s, viewed_by_me: true })),
          allViewed: true,
        };
      }),
    );
  };

  if (loading || groups.length === 0) return null;

  const ownGroup = groups.find((group) => group.author.id === user?.id);
  const otherGroups = groups.filter((group) => group.author.id !== user?.id);
  const handleOwnClick = () => {
    if (ownGroup) handleClick(ownGroup);
    else onOpenCreator();
  };

  return (
    <div className={`sticky top-0 z-20 mb-4 -mx-4 px-4 py-2 bg-ink-950/90 backdrop-blur-md transition-all duration-300 ${hidden ? '-translate-y-full opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'}`}>
      <div className="flex items-center gap-4 overflow-x-auto pb-1 scrollbar-hide" style={{ scrollbarWidth: 'none' }}>
        <button onClick={handleOwnClick} className="flex flex-col items-center gap-1.5 flex-shrink-0">
          <div className="relative w-16 h-16 rounded-full p-[2px] bg-[#c084fc] shadow-lg shadow-brand-violet/20">
            <div className="w-full h-full rounded-full overflow-hidden">
              <Avatar src={ownGroup?.author.avatar_url ?? profile?.avatar_url} username={ownGroup?.author.username ?? profile?.username ?? 'user'} size="lg" frameStyle={ownGroup?.author.frame_style ?? profile?.frame_style} className="!w-full !h-full !ring-0" />
            </div>
            <span onClick={(event) => { event.stopPropagation(); onOpenCreator(); }} className="absolute -right-0.5 -bottom-0.5 w-6 h-6 rounded-full bg-brand-violet border-2 border-ink-950 flex items-center justify-center"><Plus size={14} className="text-white" /></span>
          </div>
          <span className="text-[10px] text-brand-violet max-w-[80px] truncate">{t('story.addStory')}</span>
        </button>

        {otherGroups.map((group) => (
          <button key={group.author.id} onClick={() => handleClick(group)} className="flex flex-col items-center gap-1.5 flex-shrink-0">
            <div className={`relative w-16 h-16 rounded-full p-[2px] transition-all ${group.allViewed ? 'bg-gray-300' : 'bg-[#c084fc]'}`}>
              <div className="w-full h-full rounded-full overflow-hidden"><Avatar src={group.author.avatar_url} username={group.author.username} size="lg" frameStyle={group.author.frame_style} className="!w-full !h-full !ring-0" /></div>
            </div>
            <span className="text-[10px] text-gray-400 max-w-[72px] truncate text-center">{group.author.display_name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
