import { useState, useEffect } from 'react';
import { Home, Search, User, Users, Settings, LogOut, Sparkles, Menu, X, Shield, Bell, LifeBuoy, ShoppingBag, MessageCircle, Film } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Avatar, Badges } from './ui';
import { getUnreadNotificationCount, updatePresence, getShopVisibility, getUnreadMessageCount } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { Route } from '@/lib/router';
import { PushNotifications } from '@/components/PushNotifications';

interface LayoutProps {
  route: Route;
  navigate: (path: string) => void;
  children: React.ReactNode;
}

export function Layout({ route, navigate, children }: LayoutProps) {
  const { profile, signOut } = useAuth();
  const { t } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [shopVisible, setShopVisible] = useState(false);

  useEffect(() => {
    if (!profile) { setUnreadCount(0); setUnreadMessages(0); return; }
    getUnreadNotificationCount(profile.id).then(setUnreadCount);
    getUnreadMessageCount().then(setUnreadMessages);

    // Realtime: update unread message count when messages change
    const msgChannel = supabase
      .channel('layout-unread-messages')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => { getUnreadMessageCount().then(setUnreadMessages); },
      )
      .subscribe();

    // Keep notification polling (no realtime on notifications table in this app)
    const interval = setInterval(() => {
      getUnreadNotificationCount(profile.id).then(setUnreadCount);
    }, 30000);
    return () => {
      clearInterval(interval);
      supabase.removeChannel(msgChannel);
    };
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    updatePresence(profile.id);
    const interval = setInterval(() => {
      updatePresence(profile.id);
    }, 30000);
    return () => clearInterval(interval);
  }, [profile]);

  useEffect(() => {
    getShopVisibility().then((v) => {
      setShopVisible(v === 'published' || profile?.role === 'owner');
    });
  }, [profile?.role]);

  const navItems = [
    { icon: Home, label: t('nav.home'), path: 'home', active: route.path === 'home' },
    { icon: Film, label: t('nav.feels'), path: 'feels', active: route.path === 'feels' },
    { icon: Search, label: t('nav.search'), path: 'search', active: route.path === 'search' },
    { icon: Users, label: t('community.title'), path: 'communities', active: route.path === 'communities' || route.path === 'community' || route.path === 'community-settings' },
    { icon: Bell, label: t('nav.notifications'), path: 'notifications', active: route.path === 'notifications', badge: unreadCount },
    { icon: MessageCircle, label: t('nav.messages'), path: 'messages', active: route.path === 'messages' || route.path === 'chat', badge: unreadMessages },
    { icon: LifeBuoy, label: t('nav.support'), path: 'support', active: route.path === 'support' },
    { icon: User, label: t('nav.profile'), path: `profile/${profile?.username ?? ''}`, active: route.path === 'profile' },
    { icon: Settings, label: t('nav.settings'), path: 'settings', active: route.path === 'settings' },
  ];

  if (shopVisible) {
    navItems.push({ icon: ShoppingBag, label: t('shop.title'), path: 'shop', active: route.path === 'shop' });
  }

  const isAdmin = profile?.role === 'owner' || profile?.role === 'moderator';
  if (isAdmin) {
    navItems.push({ icon: Shield, label: t('nav.adminPanel'), path: 'admin', active: route.path === 'admin' });
  }

  const handleNav = (path: string) => {
    navigate(`/${path}`);
    setMobileMenuOpen(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const isStatic = route.path === 'feels' || route.path === 'chat';

  return (
    <div className="min-h-screen flex">
      <PushNotifications profile={profile} />
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 lg:w-72 fixed left-0 top-0 bottom-0 p-4 border-r border-white/[0.06]">
        <button onClick={() => handleNav('home')} className="flex items-center gap-2 px-2 py-3 mb-4">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-violet to-brand-purple flex items-center justify-center shadow-lg shadow-brand-violet/20">
            <Sparkles size={18} className="text-white" />
          </div>
          <span className="text-xl font-bold">FeeChat</span>
        </button>

        <nav className="flex flex-col gap-1 flex-1">
          {navItems.map((item) => (
            <button
              key={item.label}
              onClick={() => handleNav(item.path)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all relative ${
                item.active
                  ? 'bg-white/[0.08] text-white'
                  : 'text-gray-400 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <item.icon size={20} />
              <span>{item.label}</span>
              {'badge' in item && item.badge ? (
                <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-brand-violet text-white text-[10px] font-bold flex items-center justify-center">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        {profile && (
          <div className="mt-auto space-y-2">
            <button
              onClick={() => handleNav(`profile/${profile.username}`)}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.04] transition-colors"
            >
              <Avatar src={profile.avatar_url} username={profile.username} size="sm" frameStyle={profile.frame_style} />
              <div className="flex-1 min-w-0 text-left">
                <div className="flex items-center gap-1">
                  <p className="text-sm font-medium text-white truncate">{profile.display_name}</p>
                  {((profile.badges && profile.badges.length > 0)) && <Badges badges={profile.badges} size={12} />}
                </div>
                <p className="text-xs text-gray-500 truncate">@{profile.username}</p>
              </div>
            </button>
            <button
              onClick={handleSignOut}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-400 hover:bg-red-500/10 hover:text-red-400 transition-all"
            >
              <LogOut size={18} />
              <span>{t('nav.signOut')}</span>
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-30 glass-strong px-4 h-14 flex items-center justify-between">
        <button onClick={() => handleNav('home')} className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-violet to-brand-purple flex items-center justify-center">
            <Sparkles size={16} className="text-white" />
          </div>
          <span className="text-lg font-bold">FeeChat</span>
        </button>
        <div className="flex items-center gap-1">
          <button onClick={() => handleNav('messages')} className="relative p-2 rounded-lg hover:bg-white/10 transition-colors">
            <MessageCircle size={20} />
            {unreadMessages > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-violet text-white text-[9px] font-bold flex items-center justify-center">
                {unreadMessages > 99 ? '99+' : unreadMessages}
              </span>
            )}
          </button>
          <button onClick={() => handleNav('notifications')} className="relative p-2 rounded-lg hover:bg-white/10 transition-colors">
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-violet text-white text-[9px] font-bold flex items-center justify-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 rounded-lg hover:bg-white/10 transition-colors">
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-20 pt-14 animate-fade-in" onClick={() => setMobileMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative glass-strong border-t border-white/10 p-4 space-y-1" onClick={(e) => e.stopPropagation()}>
            {navItems.map((item) => (
              <button
                key={item.label}
                onClick={() => handleNav(item.path)}
                className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-all relative ${
                  item.active ? 'bg-white/[0.08] text-white' : 'text-gray-400 hover:bg-white/[0.04]'
                }`}
              >
                <item.icon size={20} />
                <span>{item.label}</span>
                {'badge' in item && item.badge ? (
                  <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-brand-violet text-white text-[10px] font-bold flex items-center justify-center">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </button>
            ))}
            {profile && (
              <button
                onClick={handleSignOut}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-red-400 hover:bg-red-500/10 transition-all"
              >
                <LogOut size={20} />
                <span>{t('nav.signOut')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 nav-solid flex items-center justify-around px-2 h-14">
        {navItems.slice(0, 5).map((item) => (
          <button
            key={item.label}
            onClick={() => handleNav(item.path)}
            className={`relative flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-lg transition-colors ${
              item.active ? 'text-brand-violet' : 'text-gray-500'
            }`}
          >
            <item.icon size={20} />
            {'badge' in item && item.badge ? (
              <span className="absolute top-0 right-1 min-w-[14px] h-3.5 px-1 rounded-full bg-brand-violet text-white text-[8px] font-bold flex items-center justify-center">
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      {/* Main Content */}
      <main
        className={
          isStatic
            ? 'flex-1 md:ml-64 lg:ml-72 pt-14 md:pt-0 h-[100dvh] overflow-hidden'
            : 'flex-1 md:ml-64 lg:ml-72 pt-14 md:pt-0 min-h-screen pb-20 md:pb-0'
        }
      >
        {isStatic ? (
          <div className="max-w-2xl mx-auto h-full">{children}</div>
        ) : (
          <div className="max-w-2xl mx-auto px-4 py-6">
            {children}
            <footer className="mt-8 pt-6 border-t border-white/[0.06] text-center">
              <a
                href="#/privacy"
                className="text-xs text-gray-600 hover:text-brand-violet transition-colors underline"
              >
                Политика конфиденциальности
              </a>
            </footer>
          </div>
        )}
      </main>
    </div>
  );
}
