import { AuthProvider, useAuth } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { Layout } from '@/components/Layout';
import { AuthPage } from '@/components/AuthPage';
import { FeedPage } from '@/components/FeedPage';
import { ProfilePage } from '@/components/ProfilePage';
import { FollowersPage } from '@/components/FollowersPage';
import { SettingsPage } from '@/components/SettingsPage';
import { CreatorAnalyticsPage } from '@/components/CreatorAnalyticsPage';
import { FrameShopPage } from '@/components/FrameShopPage';
import { SearchPage } from '@/components/SearchPage';
import { PostDetailPage } from '@/components/PostDetailPage';
import { AdminPage } from '@/components/AdminPage';
import { NotificationsPage } from '@/components/NotificationsPage';
import { SupportPage } from '@/components/SupportPage';
import { ChatListPage } from '@/components/ChatListPage';
import { ChatPage } from '@/components/ChatPage';
import { HashtagPage } from '@/components/HashtagPage';
import { AdminSupportPage } from '@/components/AdminSupportPage';
import { AdminPeoplePage } from '@/components/AdminPeoplePage';
import { CommunitiesPage } from '@/components/CommunitiesPage';
import { CommunityPage } from '@/components/CommunityPage';
import { CommunitySettingsPage } from '@/components/CommunitySettingsPage';
import { CommunityRequestsPage } from '@/components/CommunityRequestsPage';
import { PrivacyPolicyPage } from '@/components/PrivacyPolicyPage';
import { FeelsPage } from '@/components/FeelsPage';
import { Spinner } from '@/components/ui';
import { BanModal } from '@/components/BanModal';
import { MuteModal } from '@/components/MuteModal';
import { useState, useEffect } from 'react';
import { getShopVisibility } from '@/lib/api';

function AppContent() {
  const { session, profile, loading } = useAuth();
  const { route, navigate } = useRouter();
  const [shopVisibility, setShopVisibility] = useState<'hidden' | 'published'>('hidden');

  useEffect(() => {
    getShopVisibility().then(setShopVisibility);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner className="w-10 h-10" />
      </div>
    );
  }

  if (!session) {
    return <AuthPage />;
  }

  if (profile?.banned) {
    // Banned users can only access the Support chat — everything else is blocked.
    if (route.path === 'support') {
      return <SupportPage navigate={navigate} />;
    }
    return <BanModal profile={profile} navigate={navigate} />;
  }

  let page: React.ReactNode;
  switch (route.path) {
    case 'search':
      page = <SearchPage query={route.params.q ?? ''} navigate={navigate} />;
      break;
    case 'settings':
      page = <SettingsPage navigate={navigate} />;
      break;
    case 'creator-analytics':
      page = <CreatorAnalyticsPage navigate={navigate} />;
      break;
    case 'shop':
      // Only the owner can access the shop when it's hidden (test mode)
      if (shopVisibility === 'hidden' && profile?.role !== 'owner') {
        page = <FeedPage navigate={navigate} />;
      } else {
        page = <FrameShopPage navigate={navigate} />;
      }
      break;
    case 'admin':
      page = <AdminPage navigate={navigate} />;
      break;
    case 'admin-support':
      page = <AdminSupportPage chatId={route.params.chatId ?? ''} navigate={navigate} />;
      break;
    case 'admin-people':
      page = <AdminPeoplePage navigate={navigate} />;
      break;
    case 'support':
      page = <SupportPage navigate={navigate} />;
      break;
    case 'messages':
      page = <ChatListPage navigate={navigate} />;
      break;
    case 'chat':
      page = <ChatPage conversationId={route.params.id ?? ''} navigate={navigate} />;
      break;
    case 'new-chat':
      page = <ChatPage recipientUsername={route.params.username ?? ''} navigate={navigate} />;
      break;
    case 'communities':
      page = <CommunitiesPage navigate={navigate} />;
      break;
    case 'community':
      page = <CommunityPage username={route.params.username ?? ''} navigate={navigate} />;
      break;
    case 'community-settings':
      page = <CommunitySettingsPage username={route.params.username ?? ''} navigate={navigate} />;
      break;
    case 'community-requests':
      page = <CommunityRequestsPage username={route.params.username ?? ''} navigate={navigate} />;
      break;
    case 'hashtag':
      page = <HashtagPage tag={route.params.tag ?? ''} navigate={navigate} />;
      break;
    case 'feels':
      page = <FeelsPage navigate={navigate} />;
      break;
    case 'notifications':
      page = <NotificationsPage navigate={navigate} />;
      break;
    case 'profile':
      page = <ProfilePage username={route.params.username ?? ''} navigate={navigate} />;
      break;
    case 'followers':
      page = <FollowersPage username={route.params.username ?? ''} tab="followers" navigate={navigate} />;
      break;
    case 'following':
      page = <FollowersPage username={route.params.username ?? ''} tab="following" navigate={navigate} />;
      break;
    case 'post':
      page = <PostDetailPage postId={route.params.id ?? ''} navigate={navigate} />;
      break;
    case 'privacy':
      return <PrivacyPolicyPage navigate={navigate} />;
    default:
      page = <FeedPage navigate={navigate} />;
  }

  return (
    <>
      <Layout route={route} navigate={navigate}>
        {page}
      </Layout>
      {profile?.muted && <MuteModal profile={profile} navigate={navigate} currentPath={route.path} />}
    </>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </I18nProvider>
  );
}
