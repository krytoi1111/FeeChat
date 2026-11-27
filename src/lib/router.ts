import { useEffect, useState, useCallback } from 'react';

export interface Route {
  path: string;
  params: Record<string, string>;
}

function parseHash(): Route {
  const hash = window.location.hash.slice(1) || '/';
  const parts = hash.split('/').filter(Boolean);

  if (parts.length === 0) return { path: 'home', params: {} };
  if (parts[0] === 'search') return { path: 'search', params: { q: parts[1] ? decodeURIComponent(parts[1]) : '' } };
  if (parts[0] === 'notifications') return { path: 'notifications', params: {} };
  if (parts[0] === 'settings') return { path: 'settings', params: {} };
  if (parts[0] === 'creator-analytics') return { path: 'creator-analytics', params: {} };
  if (parts[0] === 'shop') return { path: 'shop', params: {} };
  if (parts[0] === 'admin') return { path: 'admin', params: {} };
  if (parts[0] === 'admin-support') return { path: 'admin-support', params: { chatId: parts[1] ? decodeURIComponent(parts[1]) : '' } };
  if (parts[0] === 'admin-people') return { path: 'admin-people', params: {} };
  if (parts[0] === 'support') return { path: 'support', params: {} };
  if (parts[0] === 'messages') return { path: 'messages', params: {} };
  if (parts[0] === 'chat' && parts[1]) return { path: 'chat', params: { id: decodeURIComponent(parts[1].split('?')[0]) } };
  if (parts[0] === 'new-chat' && parts[1]) return { path: 'new-chat', params: { username: decodeURIComponent(parts[1]) } };
  if (parts[0] === 'communities') return { path: 'communities', params: {} };
  if (parts[0] === 'community' && parts[1]) {
    if (parts[2] === 'settings') return { path: 'community-settings', params: { username: decodeURIComponent(parts[1]) } };
    if (parts[2] === 'requests') return { path: 'community-requests', params: { username: decodeURIComponent(parts[1]) } };
    return { path: 'community', params: { username: decodeURIComponent(parts[1]) } };
  }
  if (parts[0] === 'hashtag' && parts[1]) return { path: 'hashtag', params: { tag: decodeURIComponent(parts[1]) } };
  if (parts[0] === 'feels') return { path: 'feels', params: {} };
  if (parts[0] === 'videos') return { path: 'videos', params: {} };
  if (parts[0] === 'profile' && parts[1]) {
    if (parts[2] === 'followers') return { path: 'followers', params: { username: decodeURIComponent(parts[1]) } };
    if (parts[2] === 'following') return { path: 'following', params: { username: decodeURIComponent(parts[1]) } };
    return { path: 'profile', params: { username: decodeURIComponent(parts[1]) } };
  }
  if (parts[0] === 'post' && parts[1]) return { path: 'post', params: { id: decodeURIComponent(parts[1]) } };
  if (parts[0] === 'privacy') return { path: 'privacy', params: {} };

  return { path: 'home', params: {} };
}

export function useRouter() {
  const [route, setRoute] = useState<Route>(parseHash);

  useEffect(() => {
    const handler = () => setRoute(parseHash());
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, []);

  const navigate = useCallback((to: string) => {
    window.location.hash = to;
    window.scrollTo(0, 0);
  }, []);

  return { route, navigate };
}
