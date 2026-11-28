import { supabase, FUNCTIONS_URL } from './supabase';
import type { Profile, Post, Comment, AppNotification, SupportChat, SupportMessage, Community, CommunityMember, CommunityPost, CommunityRole, CommunityChatMessage, CommunityJoinRequest, CommunityChatBan, AvatarFrame, Conversation, Message, MessageReaction, DmPermission, FollowingVisibility, ContentVisibility, Story, StoryType, CallSignal, CallStatus, Feel, FeelComment, VideoEntry, VideoComment, Channel } from './types';

// ===================== Profiles =====================

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username.toLowerCase())
    .maybeSingle();
  return data as Profile | null;
}

export async function getProfileById(id: string): Promise<Profile | null> {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  return data as Profile | null;
}

export async function searchProfiles(query: string): Promise<Profile[]> {
  if (!query.trim()) return [];
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .or(`username.ilike.%${query}%,display_name.ilike.%${query}%`)
    .limit(20);
  return (data as Profile[]) ?? [];
}

export async function checkUsernameAvailable(username: string): Promise<boolean> {
  const { data } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username.toLowerCase())
    .maybeSingle();
  return !data;
}

export async function updateProfile(
  userId: string,
  updates: Partial<Pick<Profile, 'username' | 'display_name' | 'bio' | 'avatar_url' | 'banner_url'>>,
): Promise<{ error: string | null }> {
  const cleanUpdates: Record<string, unknown> = {};
  if (updates.username !== undefined) cleanUpdates.username = updates.username.toLowerCase().trim();
  if (updates.display_name !== undefined) cleanUpdates.display_name = updates.display_name.trim();
  if (updates.bio !== undefined) cleanUpdates.bio = updates.bio?.trim() || null;
  if (updates.avatar_url !== undefined) cleanUpdates.avatar_url = updates.avatar_url;
  if (updates.banner_url !== undefined) cleanUpdates.banner_url = updates.banner_url;

  const { error } = await supabase.from('profiles').update(cleanUpdates).eq('id', userId);
  if (error) {
    if (error.code === '23505') return { error: 'This username is already taken.' };
    return { error: error.message };
  }
  return { error: null };
}

export async function updatePersonalInfo(
  userId: string,
  info: { relationship_status?: string | null; age?: number | null; city?: string | null; hobbies?: string[] | null },
): Promise<{ error: string | null }> {
  const updates: Record<string, unknown> = {};
  if ('relationship_status' in info) updates.relationship_status = info.relationship_status ?? null;
  if ('age' in info) updates.age = info.age ?? null;
  if ('city' in info) updates.city = (info.city ?? '').trim() || null;
  if ('hobbies' in info) updates.hobbies = info.hobbies ?? null;
  const { error } = await supabase.from('profiles').update(updates).eq('id', userId);
  if (error) return { error: error.message };
  return { error: null };
}

export async function updateLanguage(userId: string, language: string): Promise<boolean> {
  const { error } = await supabase.from('profiles').update({ language }).eq('id', userId);
  return !error;
}

// ===================== Posts =====================

export async function getFeed(cursor?: string, currentUserId?: string): Promise<{ posts: Post[]; nextCursor: string | null }> {
  let query = supabase
    .from('posts')
    .select(`
      *,
      author:profiles!posts_user_id_fkey(*),
      likes!likes_post_id_fkey(user_id),
      comments!comments_post_id_fkey(id),
      reposts(user_id)
    `)
    .order('created_at', { ascending: false })
    .limit(20);

  if (cursor) query = query.lt('created_at', cursor);

  const { data, error } = await query;
  if (error) return { posts: [], nextCursor: null };

  const posts = (data ?? []).map((raw) => transformPost(raw as Record<string, unknown>, currentUserId));
  const nextCursor = posts.length === 20 ? posts[posts.length - 1].created_at : null;
  return { posts, nextCursor };
}

export async function getUserPosts(userId: string, currentUserId?: string): Promise<Post[]> {
  const { data } = await supabase
    .from('posts')
    .select(`
      *,
      author:profiles!posts_user_id_fkey(*),
      likes!likes_post_id_fkey(user_id),
      comments!comments_post_id_fkey(id),
      reposts(user_id)
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  return (data ?? []).map((raw) => transformPost(raw as Record<string, unknown>, currentUserId));
}

export async function getFollowingFeed(userId: string, cursor?: string, currentUserId?: string): Promise<{ posts: Post[]; nextCursor: string | null }> {
  // First get the IDs of users this user follows
  const { data: follows } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', userId);

  const followingIds = (follows ?? []).map((f: { following_id: string }) => f.following_id);
  followingIds.push(userId); // include own posts

  if (followingIds.length === 0) return { posts: [], nextCursor: null };

  let query = supabase
    .from('posts')
    .select(`
      *,
      author:profiles!posts_user_id_fkey(*),
      likes!likes_post_id_fkey(user_id),
      comments!comments_post_id_fkey(id),
      reposts(user_id)
    `)
    .in('user_id', followingIds)
    .order('created_at', { ascending: false })
    .limit(20);

  if (cursor) query = query.lt('created_at', cursor);

  const { data } = await query;
  const posts = (data ?? []).map((raw) => transformPost(raw as Record<string, unknown>, currentUserId));
  const nextCursor = posts.length === 20 ? posts[posts.length - 1].created_at : null;
  return { posts, nextCursor };
}

export async function getPostById(id: string, currentUserId?: string): Promise<Post | null> {
  const { data } = await supabase
    .from('posts')
    .select(`
      *,
      author:profiles!posts_user_id_fkey(*),
      likes!likes_post_id_fkey(user_id),
      comments!comments_post_id_fkey(id),
      reposts(user_id)
    `)
    .eq('id', id)
    .maybeSingle();
  return data ? transformPost(data as Record<string, unknown>, currentUserId) : null;
}

export async function createPost(userId: string, content: string, imageUrl?: string | null, currentUserId?: string, audioUrl?: string | null, audioDuration?: number | null, imageUrls?: string[], videoUrl?: string | null): Promise<Post | null> {
  const insertData: Record<string, unknown> = { user_id: userId, content: content.trim(), image_url: imageUrl ?? null };
  if (audioUrl) insertData.audio_url = audioUrl;
  if (audioDuration != null) insertData.audio_duration = audioDuration;
  if (imageUrls && imageUrls.length > 0) insertData.image_urls = imageUrls;
  if (videoUrl) insertData.video_url = videoUrl;
  const { data } = await supabase
    .from('posts')
    .insert(insertData)
    .select(`
      *,
      author:profiles!posts_user_id_fkey(*),
      likes!likes_post_id_fkey(user_id),
      comments!comments_post_id_fkey(id),
      reposts(user_id)
    `)
    .single();
  return data ? transformPost(data as Record<string, unknown>, currentUserId) : null;
}

export async function deletePost(id: string): Promise<boolean> {
  const { error } = await supabase.from('posts').delete().eq('id', id);
  return !error;
}

// ===================== Reposts =====================

export async function toggleRepost(postId: string, userId: string, currentlyReposted: boolean): Promise<boolean> {
  if (currentlyReposted) {
    const { error } = await supabase.from('reposts').delete().eq('post_id', postId).eq('user_id', userId);
    return !error ? false : currentlyReposted;
  }
  const { error } = await supabase.from('reposts').insert({ post_id: postId, user_id: userId });
  return !error ? true : currentlyReposted;
}

export async function getRepostedPosts(userId: string, currentUserId?: string): Promise<Post[]> {
  const { data } = await supabase
    .from('reposts')
    .select(`
      created_at,
      post:posts!reposts_post_id_fkey(
        *,
        author:profiles!posts_user_id_fkey(*),
        likes!likes_post_id_fkey(user_id),
        comments!comments_post_id_fkey(id),
        reposts(user_id)
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  const rawAll = (data ?? []) as unknown as Array<Record<string, unknown>>;
  const posts: Post[] = [];
  for (const row of rawAll) {
    const post = row.post as Record<string, unknown>;
    if (post) posts.push(transformPost(post, currentUserId));
  }
  return posts;
}

// ===================== Comments =====================

export async function getComments(postId: string, currentUserId?: string): Promise<Comment[]> {
  const { data } = await supabase
    .from('comments')
    .select(`
      *,
      author:profiles!comments_user_id_fkey(*),
      likes:comment_likes!comment_likes_comment_id_fkey(user_id)
    `)
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  const rawAll = (data ?? []) as unknown as Array<Record<string, unknown>>;
  const all: Comment[] = rawAll.map((raw) => {
    const likes = (raw.likes as { user_id: string }[]) ?? [];
    return {
      id: raw.id as string,
      post_id: raw.post_id as string,
      user_id: raw.user_id as string,
      content: raw.content as string,
      created_at: raw.created_at as string,
      author: raw.author as Profile,
      parent_comment_id: (raw.parent_comment_id as string) ?? null,
      like_count: likes.length,
      liked_by_me: currentUserId ? likes.some((l) => l.user_id === currentUserId) : false,
      replies: [],
    };
  });
  const byId = new Map(all.map((c) => [c.id, c]));
  const topLevel: Comment[] = [];
  for (const c of all) {
    if (c.parent_comment_id) {
      const parent = byId.get(c.parent_comment_id);
      if (parent) parent.replies!.push(c);
      else topLevel.push(c);
    } else {
      topLevel.push(c);
    }
  }
  return topLevel;
}

export async function createComment(
  postId: string,
  userId: string,
  content: string,
  parentCommentId?: string,
  audioUrl?: string | null,
  audioDuration?: number | null,
): Promise<Comment | null> {
  const insertData: Record<string, unknown> = {
    post_id: postId,
    user_id: userId,
    content: content.trim(),
    parent_comment_id: parentCommentId ?? null,
  };
  if (audioUrl) insertData.audio_url = audioUrl;
  if (audioDuration != null) insertData.audio_duration = audioDuration;
  const { data } = await supabase
    .from('comments')
    .insert(insertData)
    .select('*, author:profiles!comments_user_id_fkey(*)')
    .single();
  if (!data) return null;
  return { ...(data as Comment), like_count: 0, liked_by_me: false, replies: [] };
}

export async function toggleCommentLike(
  commentId: string,
  userId: string,
  currentlyLiked: boolean,
): Promise<boolean> {
  if (currentlyLiked) {
    const { error } = await supabase.from('comment_likes').delete().eq('comment_id', commentId).eq('user_id', userId);
    return !error ? false : currentlyLiked;
  } else {
    const { error } = await supabase.from('comment_likes').insert({ comment_id: commentId, user_id: userId });
    return !error ? true : currentlyLiked;
  }
}

export async function deleteComment(id: string): Promise<boolean> {
  const { error } = await supabase.from('comments').delete().eq('id', id);
  return !error;
}

// ===================== Likes =====================

export async function toggleLike(postId: string, userId: string, currentlyLiked: boolean): Promise<boolean> {
  if (currentlyLiked) {
    const { error } = await supabase.from('likes').delete().eq('post_id', postId).eq('user_id', userId);
    return !error ? false : currentlyLiked;
  } else {
    // Use upsert with onConflict to prevent double-liking (PK: post_id, user_id)
    const { error } = await supabase
      .from('likes')
      .upsert({ post_id: postId, user_id: userId }, { onConflict: 'post_id,user_id', ignoreDuplicates: true });
    return !error ? true : currentlyLiked;
  }
}

// ===================== Follows =====================

export async function isFollowing(followerId: string, followingId: string): Promise<boolean> {
  const { data } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', followerId)
    .eq('following_id', followingId)
    .maybeSingle();
  return !!data;
}

export async function toggleFollow(followerId: string, followingId: string, currentlyFollowing: boolean): Promise<boolean> {
  if (currentlyFollowing) {
    await supabase.from('follows').delete().eq('follower_id', followerId).eq('following_id', followingId);
    return false;
  } else {
    await supabase.from('follows').insert({ follower_id: followerId, following_id: followingId });
    return true;
  }
}

export async function getFollowerCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('following_id', userId);
  const realCount = count ?? 0;
  // Fetch offset (may not be present if profile not loaded yet)
  const { data: profile } = await supabase
    .from('profiles')
    .select('follower_offset')
    .eq('id', userId)
    .maybeSingle();
  const offset = (profile as { follower_offset?: number } | null)?.follower_offset ?? 0;
  return Math.max(0, realCount + offset);
}

export async function getFollowingCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('follower_id', userId);
  return count ?? 0;
}

export async function getFollowers(userId: string): Promise<Profile[]> {
  const { data } = await supabase
    .from('follows')
    .select(`
      follower:profiles!follows_follower_id_fkey(*)
    `)
    .eq('following_id', userId)
    .order('created_at', { ascending: false });
  return ((data ?? []) as unknown as Array<{ follower: Profile }>).map((r) => r.follower);
}

export async function getFollowing(userId: string): Promise<Profile[]> {
  const { data } = await supabase
    .from('follows')
    .select(`
      following:profiles!follows_following_id_fkey(*)
    `)
    .eq('follower_id', userId)
    .order('created_at', { ascending: false });
  return ((data ?? []) as unknown as Array<{ following: Profile }>).map((r) => r.following);
}

export async function getPostCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('posts')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);
  return count ?? 0;
}

export async function getLikedPosts(userId: string, currentUserId?: string): Promise<Post[]> {
  const { data } = await supabase
    .from('likes')
    .select(`
      created_at,
      post:posts!likes_post_id_fkey(
        *,
        author:profiles!posts_user_id_fkey(*),
        likes!likes_post_id_fkey(user_id),
        comments!comments_post_id_fkey(id)
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  const rawAll = (data ?? []) as unknown as Array<Record<string, unknown>>;
  const posts: Post[] = [];
  for (const row of rawAll) {
    const post = row.post as Record<string, unknown>;
    if (post) posts.push(transformPost(post, currentUserId));
  }
  return posts;
}

// ============================================================
// NOTIFICATIONS
// ============================================================

export async function getNotifications(userId: string): Promise<AppNotification[]> {
  const { data } = await supabase
    .from('notifications')
    .select('*, actor:profiles!notifications_actor_id_fkey(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  return (data ?? []) as unknown as AppNotification[];
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('read', false);
  return count ?? 0;
}

export async function markNotificationRead(id: string): Promise<void> {
  await supabase.from('notifications').update({ read: true }).eq('id', id);
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false);
}

// ===================== Storage =====================

export async function uploadAvatar(userId: string, blob: Blob): Promise<string | null> {
  const ext = 'jpg';
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('avatars').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadBanner(userId: string, blob: Blob): Promise<string | null> {
  const ext = 'jpg';
  const path = `${userId}/banner-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('banners').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('banners').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadPostImage(userId: string, blob: Blob): Promise<string | null> {
  const path = `${userId}/post-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('post-images').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('post-images').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadPostAudio(userId: string, blob: Blob): Promise<string | null> {
  const path = `${userId}/post-${Date.now()}.webm`;
  const { error } = await supabase.storage.from('post-audio').upload(path, blob, {
    contentType: 'audio/webm',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('post-audio').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadCommentAudio(userId: string, blob: Blob): Promise<string | null> {
  const path = `${userId}/comment-${Date.now()}.webm`;
  const { error } = await supabase.storage.from('comment-audio').upload(path, blob, {
    contentType: 'audio/webm',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('comment-audio').getPublicUrl(path);
  return data.publicUrl;
}

// ===================== Avatar Frames =====================

export async function getAvatarFrames(): Promise<AvatarFrame[]> {
  const { data } = await supabase
    .from('avatar_frames')
    .select('*')
    .eq('is_published', true)
    .order('price', { ascending: true });
  return (data as AvatarFrame[]) ?? [];
}

export async function getUserFrames(userId: string): Promise<AvatarFrame[]> {
  const { data } = await supabase
    .from('user_frames')
    .select('frame:avatar_frames(*)')
    .eq('user_id', userId);
  return ((data ?? []) as unknown as Array<{ frame: AvatarFrame }>).map((r) => r.frame);
}

export async function purchaseFrame(userId: string, frameId: string): Promise<boolean> {
  const { error } = await supabase
    .from('user_frames')
    .insert({ user_id: userId, frame_id: frameId });
  if (error) return false;
  return true;
}

export async function equipFrame(userId: string, frameId: string): Promise<boolean> {
  try {
    const { data: session } = await supabase.auth.getSession();
    const accessToken = session.session?.access_token;
    if (!accessToken) return false;

    const res = await fetch(`${FUNCTIONS_URL}/frame-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ action: 'equip', frameId }),
    });
    const data = await res.json();
    return res.ok && data.success === true;
  } catch {
    return false;
  }
}

export async function unequipFrame(userId: string): Promise<boolean> {
  try {
    const { data: session } = await supabase.auth.getSession();
    const accessToken = session.session?.access_token;
    if (!accessToken) return false;

    const res = await fetch(`${FUNCTIONS_URL}/frame-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ action: 'unequip' }),
    });
    const data = await res.json();
    return res.ok && data.success === true;
  } catch {
    return false;
  }
}

// ===================== Helpers =====================

function transformPost(raw: Record<string, unknown>, currentUserId?: string): Post {
  const likes = (raw.likes as { user_id: string }[]) ?? [];
  const comments = (raw.comments as { id: string }[]) ?? [];
  const reposts = (raw.reposts as { post_id: string }[]) ?? [];
  return {
    id: raw.id as string,
    user_id: raw.user_id as string,
    content: raw.content as string,
    image_url: (raw.image_url as string) ?? null,
    image_urls: (raw.image_urls as string[] | null) ?? null,
    video_url: (raw.video_url as string | null) ?? null,
    audio_url: (raw.audio_url as string | null) ?? null,
    audio_duration: (raw.audio_duration as number | null) ?? null,
    is_hidden: (raw.is_hidden as boolean | null) ?? false,
    created_at: raw.created_at as string,
    author: raw.author as Profile,
    like_count: likes.length,
    comment_count: comments.length,
    repost_count: reposts.length,
    liked_by_me: currentUserId ? likes.some((l) => l.user_id === currentUserId) : false,
    reposted_by_me: currentUserId ? reposts.some((r) => (r as { user_id?: string }).user_id === currentUserId) : false,
  };
}

// ===================== Hashtags =====================

export async function getPostsByHashtag(tag: string, currentUserId?: string): Promise<Post[]> {
  const { data } = await supabase
    .from('post_hashtags')
    .select(`
      post:posts!post_hashtags_post_id_fkey(
        *,
        author:profiles!posts_user_id_fkey(*),
        likes!likes_post_id_fkey(user_id),
        comments!comments_post_id_fkey(id)
      )
    `)
    .eq('tag', tag.toLowerCase())
    .order('created_at', { ascending: false });
  return (data ?? []).map((row) => transformPost((row as Record<string, unknown>).post as Record<string, unknown>, currentUserId));
}

// ===================== Support Chat =====================

export async function getOrCreateSupportChat(userId: string): Promise<SupportChat | null> {
  // Try to find an existing chat first
  const { data: existing, error: selectErr } = await supabase
    .from('support_chats')
    .select('*, user:profiles!support_chats_user_id_fkey(*)')
    .eq('user_id', userId)
    .maybeSingle();
  if (selectErr) {
    console.error('[getOrCreateSupportChat] select failed:', selectErr.message);
  }
  if (existing) return existing as unknown as SupportChat;

  // Chat doesn't exist — create it. Handle race condition: another request
  // might create the same chat concurrently, causing a unique constraint violation.
  const { data: created, error: insertErr } = await supabase
    .from('support_chats')
    .insert({ user_id: userId })
    .select('*, user:profiles!support_chats_user_id_fkey(*)')
    .single();
  if (insertErr) {
    // If the row was created by a concurrent request, select it now
    const { data: retry } = await supabase
      .from('support_chats')
      .select('*, user:profiles!support_chats_user_id_fkey(*)')
      .eq('user_id', userId)
      .maybeSingle();
    if (retry) return retry as unknown as SupportChat;
    console.error('[getOrCreateSupportChat] insert failed:', insertErr.message);
    return null;
  }
  return created as unknown as SupportChat;
}

export async function getSupportMessages(chatId: string): Promise<SupportMessage[]> {
  const { data } = await supabase
    .from('support_messages')
    .select('*, sender:profiles!support_messages_sender_id_fkey(*)')
    .eq('chat_id', chatId)
    .order('created_at', { ascending: true });
  return (data ?? []) as unknown as SupportMessage[];
}

export async function sendSupportMessage(
  chatId: string,
  senderId: string,
  content: string,
  isFromSupport: boolean = false,
): Promise<SupportMessage | null> {
  const { data, error } = await supabase
    .from('support_messages')
    .insert({
      chat_id: chatId,
      sender_id: senderId,
      content: content.trim(),
      is_from_support: isFromSupport,
    })
    .select('*, sender:profiles!support_messages_sender_id_fkey(*)')
    .single();
  if (error) {
    console.error('[sendSupportMessage] insert failed:', error.message, { chatId, senderId, isFromSupport });
    return null;
  }
  return data as unknown as SupportMessage | null;
}

export async function markChatMessagesRead(chatId: string): Promise<void> {
  await supabase
    .from('support_messages')
    .update({ read: true })
    .eq('chat_id', chatId)
    .eq('read', false);
}

// ===================== Admin Support =====================

export async function getAllSupportChats(): Promise<SupportChat[]> {
  const { data } = await supabase
    .from('support_chats')
    .select('*, user:profiles!support_chats_user_id_fkey(*)')
    .order('last_message_at', { ascending: false });
  return (data ?? []) as unknown as SupportChat[];
}

export async function getUnreadSupportMessageCount(): Promise<number> {
  const { count } = await supabase
    .from('support_messages')
    .select('*', { count: 'exact', head: true })
    .eq('is_from_support', false)
    .eq('read', false);
  return count ?? 0;
}

// ===================== Presence =====================

export async function updatePresence(userId: string): Promise<void> {
  await supabase
    .from('user_presence')
    .upsert({ user_id: userId, last_seen: new Date().toISOString() });
}

export async function getUserPresence(userId: string): Promise<string | null> {
  const { data } = await supabase
    .from('user_presence')
    .select('last_seen')
    .eq('user_id', userId)
    .maybeSingle();
  return (data as { last_seen: string | null } | null)?.last_seen ?? null;
}

export async function markMessageDelivered(messageId: string): Promise<void> {
  await supabase
    .from('messages')
    .update({ delivered_at: new Date().toISOString() })
    .eq('id', messageId)
    .is('delivered_at', null);
}

export async function markMessagesDeliveredBatch(messageIds: string[]): Promise<void> {
  if (messageIds.length === 0) return;
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return;
  const { res, data } = await chatFetch(token, { action: 'mark_delivered', messageIds });
  if (!res.ok || !data.success) {
    // Fallback: direct update (works if RLS allows)
    const now = new Date().toISOString();
    await supabase
      .from('messages')
      .update({ delivered_at: now })
      .in('id', messageIds)
      .is('delivered_at', null);
  }
}

export async function getOnlineUserCount(): Promise<number> {
  const { count } = await supabase
    .from('user_presence')
    .select('*', { count: 'exact', head: true })
    .gt('last_seen', new Date(Date.now() - 2 * 60 * 1000).toISOString());
  return count ?? 0;
}

// ===================== Admin Stats =====================

export async function getAdminStats(): Promise<{ totalAccounts: number; onlineAccounts: number; totalPosts: number }> {
  const [accounts, online, posts] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('user_presence').select('*', { count: 'exact', head: true }).gt('last_seen', new Date(Date.now() - 2 * 60 * 1000).toISOString()),
    supabase.from('posts').select('*', { count: 'exact', head: true }),
  ]);
  return {
    totalAccounts: accounts.count ?? 0,
    onlineAccounts: online.count ?? 0,
    totalPosts: posts.count ?? 0,
  };
}

// ===================== Communities =====================

export async function searchCommunities(query: string): Promise<Community[]> {
  const select = '*, owner:profiles!communities_owner_id_fkey(*), member_count:community_members(count)';
  let q = supabase.from('communities').select(select);
  if (query.trim()) {
    q = q.or(`username.ilike.%${query}%,display_name.ilike.%${query}%`);
  } else {
    q = q.order('created_at', { ascending: false }).limit(20);
  }
  const { data } = await q;
  return ((data as unknown as Array<Record<string, unknown>>) ?? []).map((row) => {
    const mc = row.member_count;
    const count = Array.isArray(mc) && mc.length > 0 ? (mc[0] as { count: number }).count : 0;
    const offset = (row as Record<string, unknown>).member_offset as number | undefined ?? 0;
    return { ...row, member_count: Math.max(0, count + offset) } as unknown as Community;
  });
}

export async function getCommunityByUsername(username: string, currentUserId?: string): Promise<Community | null> {
  const { data } = await supabase
    .from('communities')
    .select('*, owner:profiles!communities_owner_id_fkey(*)')
    .eq('username', username.toLowerCase())
    .maybeSingle();
  if (!data) return null;
  const comm = data as unknown as Community;

  // Get member count
  const { count } = await supabase
    .from('community_members')
    .select('*', { count: 'exact', head: true })
    .eq('community_id', comm.id);
  const offset = (comm as Community).member_offset ?? 0;
  comm.member_count = Math.max(0, (count ?? 0) + offset);

  // Get my role
  if (currentUserId) {
    const { data: membership } = await supabase
      .from('community_members')
      .select('role')
      .eq('community_id', comm.id)
      .eq('user_id', currentUserId)
      .maybeSingle();
    comm.my_role = (membership as { role: CommunityRole } | null)?.role ?? null;
  } else {
    comm.my_role = null;
  }

  return comm;
}

export async function checkCommunityUsernameAvailable(username: string): Promise<boolean> {
  const { data } = await supabase
    .from('communities')
    .select('id')
    .eq('username', username.toLowerCase())
    .maybeSingle();
  return !data;
}

export async function createCommunity(
  ownerId: string,
  username: string,
  displayName: string,
  description?: string,
): Promise<Community | null> {
  const { data, error } = await supabase
    .from('communities')
    .insert({
      owner_id: ownerId,
      username: username.toLowerCase().trim(),
      display_name: displayName.trim(),
      description: description?.trim() || null,
    })
    .select('*, owner:profiles!communities_owner_id_fkey(*)')
    .single();
  if (error || !data) return null;

  // Add owner as a member with 'owner' role
  await supabase
    .from('community_members')
    .insert({ community_id: data.id, user_id: ownerId, role: 'owner' });

  return data as unknown as Community;
}

export async function updateCommunity(
  communityId: string,
  updates: Partial<Pick<Community, 'username' | 'display_name' | 'description' | 'avatar_url' | 'banner_url'>>,
): Promise<{ success: boolean; error?: string }> {
  const clean: Record<string, unknown> = {};
  if (updates.username !== undefined) clean.username = updates.username.toLowerCase().trim();
  if (updates.display_name !== undefined) clean.display_name = updates.display_name.trim();
  if (updates.description !== undefined) clean.description = updates.description?.trim() || null;
  if (updates.avatar_url !== undefined) clean.avatar_url = updates.avatar_url;
  if (updates.banner_url !== undefined) clean.banner_url = updates.banner_url;
  const { error } = await supabase.from('communities').update(clean).eq('id', communityId);
  if (error) {
    if (error.code === '23505') return { success: false, error: 'This username is already taken.' };
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function joinCommunity(communityId: string, userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('community_members')
    .upsert({ community_id: communityId, user_id: userId, role: 'member' }, { onConflict: 'community_id,user_id', ignoreDuplicates: true });
  return !error;
}

export async function leaveCommunity(communityId: string, userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('community_members')
    .delete()
    .eq('community_id', communityId)
    .eq('user_id', userId);
  return !error;
}

export async function getCommunityMembers(communityId: string): Promise<CommunityMember[]> {
  const { data } = await supabase
    .from('community_members')
    .select('*, profile:profiles!community_members_user_id_fkey(*)')
    .eq('community_id', communityId)
    .order('created_at', { ascending: true });
  return (data as unknown as CommunityMember[]) ?? [];
}

export async function getCommunityPosts(communityId: string): Promise<CommunityPost[]> {
  const { data } = await supabase
    .from('community_posts')
    .select('*, author:profiles!community_posts_user_id_fkey(*)')
    .eq('community_id', communityId)
    .order('created_at', { ascending: false });
  return (data as unknown as CommunityPost[]) ?? [];
}

export async function createCommunityPost(
  communityId: string,
  userId: string,
  content: string,
  imageUrl?: string | null,
): Promise<CommunityPost | null> {
  const { data } = await supabase
    .from('community_posts')
    .insert({
      community_id: communityId,
      user_id: userId,
      content: content.trim(),
      image_url: imageUrl ?? null,
    })
    .select('*, author:profiles!community_posts_user_id_fkey(*)')
    .single();
  return data as unknown as CommunityPost | null;
}

export async function deleteCommunityPost(id: string): Promise<boolean> {
  const { error } = await supabase.from('community_posts').delete().eq('id', id);
  return !error;
}

export async function uploadCommunityAvatar(ownerId: string, blob: Blob): Promise<string | null> {
  const path = `${ownerId}/comm-avatar-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('community-avatars').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('community-avatars').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadCommunityBanner(ownerId: string, blob: Blob): Promise<string | null> {
  const path = `${ownerId}/comm-banner-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('community-banners').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('community-banners').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadCommunityPostImage(ownerId: string, blob: Blob): Promise<string | null> {
  const path = `${ownerId}/comm-post-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('post-images').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('post-images').getPublicUrl(path);
  return data.publicUrl;
}

export async function getUserCommunities(userId: string): Promise<Community[]> {
  const { data } = await supabase
    .from('community_members')
    .select('community:communities(*, owner:profiles!communities_owner_id_fkey(*), member_count:community_members(count))')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  return ((data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => {
    const comm = row.community as Record<string, unknown>;
    const mc = comm.member_count;
    const count = Array.isArray(mc) && mc.length > 0 ? (mc[0] as { count: number }).count : 0;
    const offset = (comm as Record<string, unknown>).member_offset as number | undefined ?? 0;
    return { ...comm, member_count: Math.max(0, count + offset) } as unknown as Community;
  });
}

// ============================================================
// Community Join Requests (private communities)
// ============================================================

export async function requestJoinCommunity(communityId: string, userId: string): Promise<boolean> {
  const { error } = await supabase
    .from('community_join_requests')
    .insert({ community_id: communityId, user_id: userId, status: 'pending' });
  return !error;
}

export async function checkHasPendingRequest(communityId: string, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from('community_join_requests')
    .select('status')
    .eq('community_id', communityId)
    .eq('user_id', userId)
    .eq('status', 'pending')
    .maybeSingle();
  return !!data;
}

export async function getCommunityJoinRequests(communityId: string): Promise<CommunityJoinRequest[]> {
  const { data } = await supabase
    .from('community_join_requests')
    .select('*, profile:profiles!community_join_requests_user_id_fkey(*)')
    .eq('community_id', communityId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  return (data as CommunityJoinRequest[]) ?? [];
}

// ============================================================
// Community Chat
// ============================================================

export async function getCommunityChatMessages(communityId: string): Promise<CommunityChatMessage[]> {
  const { data } = await supabase
    .from('community_chat_messages')
    .select('*, sender:profiles!community_chat_messages_sender_id_fkey(*)')
    .eq('community_id', communityId)
    .order('created_at', { ascending: true })
    .limit(200);
  return (data as CommunityChatMessage[]) ?? [];
}

export async function sendCommunityChatMessage(communityId: string, content: string): Promise<CommunityChatMessage | null> {
  const { data, error } = await supabase
    .from('community_chat_messages')
    .insert({ community_id: communityId, content })
    .select('*, sender:profiles!community_chat_messages_sender_id_fkey(*)')
    .single();
  if (error) return null;
  return data as CommunityChatMessage;
}

export async function deleteCommunityChatMessage(messageId: string): Promise<boolean> {
  const { error } = await supabase.from('community_chat_messages').delete().eq('id', messageId);
  return !error;
}

// ============================================================
// Community Chat Moderation
// ============================================================

export async function getCommunityChatBans(communityId: string): Promise<CommunityChatBan[]> {
  const { data } = await supabase
    .from('community_chat_bans')
    .select('*, profile:profiles!community_chat_bans_user_id_fkey(*), banned_by_profile:profiles!community_chat_bans_banned_by_fkey(*)')
    .eq('community_id', communityId)
    .order('created_at', { ascending: false });
  return (data as CommunityChatBan[]) ?? [];
}

async function communityManageFetch(accessToken: string, payload: Record<string, unknown>) {
  const res = await fetch(`${FUNCTIONS_URL}/community-manage`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  return { res, data };
}

export async function approveJoinRequest(communityId: string, targetUserId: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return false;
  const { res, data } = await communityManageFetch(token, { action: 'approve_request', communityId, targetUserId });
  return res.ok && data.success;
}

export async function rejectJoinRequest(communityId: string, targetUserId: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return false;
  const { res, data } = await communityManageFetch(token, { action: 'reject_request', communityId, targetUserId });
  return res.ok && data.success;
}

export async function approveAllJoinRequests(communityId: string): Promise<{ success: boolean; approved?: number }> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return { success: false };
  const { res, data } = await communityManageFetch(token, { action: 'approve_all_requests', communityId });
  if (res.ok && data.success) return { success: true, approved: data.approved };
  return { success: false };
}

export async function chatBanUser(communityId: string, targetUserId: string, reason: string, durationMinutes: number | null): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return false;
  const { res, data } = await communityManageFetch(token, { action: 'chat_ban', communityId, targetUserId, reason, durationMinutes });
  return res.ok && data.success;
}

export async function chatUnbanUser(communityId: string, targetUserId: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return false;
  const { res, data } = await communityManageFetch(token, { action: 'chat_unban', communityId, targetUserId });
  return res.ok && data.success;
}

export async function toggleCommunityChat(communityId: string, chatEnabled: boolean): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return false;
  const { res, data } = await communityManageFetch(token, { action: 'toggle_chat', communityId, chatEnabled });
  return res.ok && data.success;
}

// ============================================================
// Admin: Avatar Frame Management
// ============================================================

export async function uploadFrameImage(file: File): Promise<string | null> {
  const fileName = `frames/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
  const { error } = await supabase.storage
    .from('frame-images')
    .upload(fileName, file, { contentType: file.type, upsert: false });
  if (error) return null;
  const { data: urlData } = supabase.storage.from('frame-images').getPublicUrl(fileName);
  return urlData.publicUrl;
}

async function adminFetch(accessToken: string, payload: Record<string, unknown>) {
  const res = await fetch(`${FUNCTIONS_URL}/admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  return { res, data };
}

export async function adminListFrames(accessToken: string): Promise<AvatarFrame[]> {
  const { res, data } = await adminFetch(accessToken, { action: 'list_frames' });
  if (res.ok && data.success) return data.frames as AvatarFrame[];
  return [];
}

export async function adminCreateFrame(
  accessToken: string,
  params: { name: string; style: string; price: number; description: string; imageUrl?: string | null },
): Promise<{ success: boolean; error?: string }> {
  const { res, data } = await adminFetch(accessToken, { action: 'create_frame', ...params });
  if (res.ok && data.success) return { success: true };
  return { success: false, error: data.error };
}

export async function adminUpdateFrame(
  accessToken: string,
  params: {
    frameId: string;
    name?: string;
    style?: string;
    price?: number;
    description?: string;
    imageUrl?: string | null;
    isPublished?: boolean;
  },
): Promise<{ success: boolean; error?: string }> {
  const { res, data } = await adminFetch(accessToken, { action: 'update_frame', ...params });
  if (res.ok && data.success) return { success: true };
  return { success: false, error: data.error };
}

export async function adminDeleteFrame(accessToken: string, frameId: string): Promise<{ success: boolean; error?: string }> {
  const { res, data } = await adminFetch(accessToken, { action: 'delete_frame', frameId });
  if (res.ok && data.success) return { success: true };
  return { success: false, error: data.error };
}

// ============================================================
// Shop Visibility
// ============================================================

export async function getShopVisibility(): Promise<'hidden' | 'published'> {
  const { data } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'shop_visibility')
    .maybeSingle();
  return (data?.value as 'hidden' | 'published') ?? 'hidden';
}

export async function adminSetShopVisibility(
  accessToken: string,
  visibility: 'hidden' | 'published',
): Promise<{ success: boolean; error?: string }> {
  const { res, data } = await adminFetch(accessToken, { action: 'set_shop_visibility', visibility });
  if (res.ok && data.success) return { success: true };
  return { success: false, error: data.error };
}

export async function adminGetShopVisibility(accessToken: string): Promise<'hidden' | 'published'> {
  const { res, data } = await adminFetch(accessToken, { action: 'get_shop_visibility' });
  if (res.ok && data.success) return data.visibility as 'hidden' | 'published';
  return 'hidden';
}

// ============================================================
// Direct Messages
// ============================================================

async function chatFetch(accessToken: string, payload: Record<string, unknown>) {
  const res = await fetch(`${FUNCTIONS_URL}/chat-action`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  return { res, data };
}

export async function getConversations(): Promise<Conversation[]> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return [];
  const { res, data } = await chatFetch(token, { action: 'get_conversations' });
  if (res.ok && data.success) return data.conversations as Conversation[];
  return [];
}

export async function getMessages(conversationId: string): Promise<Message[]> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return [];
  const { res, data } = await chatFetch(token, { action: 'get_messages', conversationId });
  if (res.ok && data.success) return data.messages as Message[];
  return [];
}

export async function sendMessage(conversationId: string, content: string, sharedPostId?: string, replyToId?: string, imageUrl?: string, audioUrl?: string, audioDuration?: number, storyReplyToId?: string, imageUrls?: string[]): Promise<Message | null> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return null;
  const payload: Record<string, unknown> = { action: 'send_message', conversationId, content };
  if (sharedPostId) payload.sharedPostId = sharedPostId;
  if (replyToId) payload.replyToId = replyToId;
  if (imageUrl) payload.imageUrl = imageUrl;
  if (audioUrl) payload.audioUrl = audioUrl;
  if (audioDuration !== undefined) payload.audioDuration = audioDuration;
  if (storyReplyToId) payload.storyReplyToId = storyReplyToId;
  if (imageUrls && imageUrls.length > 0) payload.imageUrls = imageUrls;
  const { res, data } = await chatFetch(token, payload);
  if (res.ok && data.success) return data.message as Message;
  return null;
}

export async function createConversation(recipientUsername: string): Promise<{ success: boolean; conversationId?: string; error?: string; existing?: boolean }> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return { success: false, error: 'Not authenticated.' };
  const { res, data } = await chatFetch(token, { action: 'create_conversation', recipientUsername });
  if (res.ok && data.success) return { success: true, conversationId: data.conversationId, existing: data.existing };
  return { success: false, error: data.error || 'Failed to create conversation.' };
}

export async function sendFirstMessage(recipientUsername: string, content: string, sharedPostId?: string, replyToId?: string, imageUrl?: string, audioUrl?: string, audioDuration?: number, storyReplyToId?: string, imageUrls?: string[]): Promise<{ success: boolean; conversationId?: string; message?: Message; error?: string }> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return { success: false, error: 'Not authenticated.' };
  const payload: Record<string, unknown> = { action: 'send_first_message', recipientUsername, content };
  if (sharedPostId) payload.sharedPostId = sharedPostId;
  if (replyToId) payload.replyToId = replyToId;
  if (imageUrl) payload.imageUrl = imageUrl;
  if (audioUrl) payload.audioUrl = audioUrl;
  if (audioDuration) payload.audioDuration = audioDuration;
  if (storyReplyToId) payload.storyReplyToId = storyReplyToId;
  if (imageUrls && imageUrls.length > 0) payload.imageUrls = imageUrls;
  const { res, data } = await chatFetch(token, payload);
  if (res.ok && data.success) return { success: true, conversationId: data.conversationId, message: data.message as Message };
  return { success: false, error: data.error || 'Failed to send message.' };
}

export async function checkCanMessage(recipientUsername: string): Promise<{ canMessage: boolean; reason: string }> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return { canMessage: false, reason: 'not_authenticated' };
  const { res, data } = await chatFetch(token, { action: 'check_can_message', recipientUsername });
  if (res.ok) return { canMessage: data.canMessage, reason: data.reason };
  return { canMessage: false, reason: 'error' };
}

// ============================================================
// Privacy Settings
// ============================================================

export async function updatePrivacySettings(
  userId: string,
  updates: { is_private?: boolean; dm_permission?: DmPermission; following_visibility?: FollowingVisibility },
): Promise<{ error: string | null }> {
  const cleanUpdates: Record<string, unknown> = {};
  if (updates.is_private !== undefined) cleanUpdates.is_private = updates.is_private;
  if (updates.dm_permission !== undefined) cleanUpdates.dm_permission = updates.dm_permission;
  if (updates.following_visibility !== undefined) cleanUpdates.following_visibility = updates.following_visibility;
  const { error } = await supabase.from('profiles').update(cleanUpdates).eq('id', userId);
  if (error) return { error: error.message };
  return { error: null };
}

export async function getMessageAllowedUsers(userId: string): Promise<string[]> {
  const { data } = await supabase
    .from('message_allowed_users')
    .select('allowed_user_id')
    .eq('user_id', userId);
  return (data ?? []).map((r: { allowed_user_id: string }) => r.allowed_user_id);
}

export async function saveMessageAllowedUsers(userId: string, allowedUserIds: string[]): Promise<void> {
  // Get current allowed users
  const { data: current } = await supabase
    .from('message_allowed_users')
    .select('allowed_user_id')
    .eq('user_id', userId);
  const currentIds = new Set((current ?? []).map((r: { allowed_user_id: string }) => r.allowed_user_id));
  const newIds = new Set(allowedUserIds);

  // Delete removed
  const toDelete = [...currentIds].filter((id) => !newIds.has(id));
  // Insert new
  const toInsert = [...newIds].filter((id) => !currentIds.has(id));

  if (toDelete.length > 0) {
    await supabase.from('message_allowed_users').delete().eq('user_id', userId).in('allowed_user_id', toDelete);
  }
  if (toInsert.length > 0) {
    await supabase.from('message_allowed_users').insert(toInsert.map((id) => ({ user_id: userId, allowed_user_id: id })));
  }
}

export async function getFriends(userId: string): Promise<Profile[]> {
  // Get users that the current user follows
  const { data: following } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', userId);
  const followingIds = (following ?? []).map((f: { following_id: string }) => f.following_id);
  if (followingIds.length === 0) return [];

  // Get users that follow the current user back (mutual = friends)
  const { data: followers } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('following_id', userId)
    .in('follower_id', followingIds);
  const friendIds = (followers ?? []).map((f: { follower_id: string }) => f.follower_id);
  if (friendIds.length === 0) return [];

  // Fetch profiles
  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .in('id', friendIds)
    .order('display_name', { ascending: true });
  return (profiles as Profile[]) ?? [];
}

export async function getUnreadMessageCount(): Promise<number> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return 0;
  const { res, data } = await chatFetch(token, { action: 'get_conversations' });
  if (res.ok && data.success) {
    const convs = data.conversations as Conversation[];
    return convs.reduce((sum, c) => sum + (c.unread_count || 0), 0);
  }
  return 0;
}

export async function toggleReaction(messageId: string, emoji: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return false;
  const { res, data } = await chatFetch(token, { action: 'toggle_reaction', messageId, emoji });
  return res.ok && data.success;
}

export async function getMessageReactions(messageId: string): Promise<MessageReaction[]> {
  const { data, error } = await supabase
    .from('message_reactions')
    .select('message_id, user_id, emoji, created_at')
    .eq('message_id', messageId);
  if (error) return [];
  return (data ?? []) as MessageReaction[];
}

// ===================== User Blocking =====================

export async function blockUser(blockedUserId: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) return false;
  const { error } = await supabase
    .from('user_blocks')
    .insert({ blocker_id: userId, blocked_id: blockedUserId });
  return !error;
}

export async function unblockUser(blockedUserId: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) return false;
  const { error } = await supabase
    .from('user_blocks')
    .delete()
    .eq('blocker_id', userId)
    .eq('blocked_id', blockedUserId);
  return !error;
}

export async function isUserBlocked(blockedUserId: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) return false;
  const { data } = await supabase
    .from('user_blocks')
    .select('blocker_id')
    .eq('blocker_id', userId)
    .eq('blocked_id', blockedUserId)
    .maybeSingle();
  return !!data;
}

export async function getBlockedUsers(): Promise<Profile[]> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) return [];
  const { data } = await supabase
    .from('user_blocks')
    .select('blocked:profiles!user_blocks_blocked_id_fkey(id, username, display_name, avatar_url, frame_style, badges)')
    .eq('blocker_id', userId)
    .order('created_at', { ascending: false });
  if (!data) return [];
  return data.map((row: Record<string, unknown>) => row.blocked as Profile).filter(Boolean);
}

// ===================== Chat Deletion =====================

export async function deleteConversation(conversationId: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return false;
  const { res, data } = await chatFetch(token, { action: 'delete_conversation', conversationId });
  return res.ok && data.success;
}

export async function uploadChatImage(file: File, userId: string): Promise<string | null> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const fileName = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from('chat-images')
    .upload(fileName, file, { contentType: file.type, upsert: false });
  if (error) return null;
  const { data: urlData } = await supabase.storage
    .from('chat-images')
    .createSignedUrl(fileName, 60 * 60 * 24 * 365);
  return urlData?.signedUrl ?? null;
}

export async function uploadVoiceMessage(blob: Blob, userId: string): Promise<string | null> {
  const fileName = `${userId}/${crypto.randomUUID()}.webm`;
  const { error } = await supabase.storage
    .from('voice-messages')
    .upload(fileName, blob, { contentType: 'audio/webm', upsert: false });
  if (error) return null;
  const { data: urlData } = await supabase.storage
    .from('voice-messages')
    .createSignedUrl(fileName, 60 * 60 * 24 * 365); // 1 year signed URL
  return urlData?.signedUrl ?? null;
}

// ============================================================
// Stories
// ============================================================

async function attachStoryAuthors(stories: Story[]): Promise<Story[]> {
  const userIds = [...new Set(stories.map((story) => story.user_id))];
  if (userIds.length === 0) return stories;
  const { data: profiles } = await supabase.from('profiles').select('*').in('id', userIds);
  const profileMap = new Map((profiles as Profile[] | null ?? []).map((profile) => [profile.id, profile]));
  return stories.map((story) => ({ ...story, author: profileMap.get(story.user_id) }));
}

export async function getStoriesByUser(userId: string): Promise<Story[]> {
  const { data } = await supabase
    .from('stories')
    .select('*')
    .eq('user_id', userId)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: true });
  return attachStoryAuthors((data as Story[]) ?? []);
}

export async function createStory(story: {
  type: StoryType;
  media_url?: string | null;
  text_content?: string | null;
  bg_color?: string;
  text_color?: string;
}): Promise<Story | null> {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) return null;
  const { data, error } = await supabase
    .from('stories')
    .insert({ user_id: userId, ...story })
    .select('*')
    .single();
  if (error) return null;
  return data as Story;
}

export async function deleteStory(storyId: string): Promise<boolean> {
  const { error } = await supabase.from('stories').delete().eq('id', storyId);
  return !error;
}

export async function uploadStoryMedia(file: File, userId: string): Promise<string | null> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
  const fileName = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from('stories')
    .upload(fileName, file, { contentType: file.type, upsert: false });
  if (error) return null;
  const { data: urlData } = supabase.storage.from('stories').getPublicUrl(fileName);
  return urlData.publicUrl;
}

export async function markStoryViewed(storyId: string): Promise<void> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) return;
  await supabase
    .from('story_views')
    .upsert({ story_id: storyId, viewer_id: userId, viewed_at: new Date().toISOString() }, { onConflict: 'story_id,viewer_id', ignoreDuplicates: true });
}

export async function getStoryViewedIds(storyIds: string[]): Promise<Set<string>> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId || storyIds.length === 0) return new Set();
  const { data } = await supabase
    .from('story_views')
    .select('story_id')
    .eq('viewer_id', userId)
    .in('story_id', storyIds);
  return new Set((data ?? []).map((r: { story_id: string }) => r.story_id));
}

export interface FollowingStoryGroup {
  author: Profile;
  stories: Story[];
  allViewed: boolean;
}

export async function getFollowingStories(userId: string): Promise<FollowingStoryGroup[]> {
  // Get users that the current user follows
  const { data: following } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', userId);
  const followingIds = (following ?? []).map((f: { following_id: string }) => f.following_id);

  // Include own stories too
  const allIds = [...followingIds, userId];

  // Fetch active stories from followed users + self
  const { data: storyRows } = await supabase
    .from('stories')
    .select('*')
    .in('user_id', allIds)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: true });

  const stories = await attachStoryAuthors((storyRows as Story[]) ?? []);
  if (stories.length === 0) return [];

  // Fetch viewed status for all stories
  const storyIds = stories.map((s: { id: string }) => s.id);
  const viewedSet = await getStoryViewedIds(storyIds);

  // Group by author, preserving order of first story appearance
  const groupMap = new Map<string, FollowingStoryGroup>();
  for (const s of stories as (Story & { author: Profile })[]) {
    const authorId = s.user_id;
    if (!groupMap.has(authorId)) {
      groupMap.set(authorId, {
        author: s.author,
        stories: [],
        allViewed: true,
      });
    }
    const group = groupMap.get(authorId)!;
    group.stories.push({ ...s, viewed_by_me: viewedSet.has(s.id) });
    if (!viewedSet.has(s.id)) group.allViewed = false;
  }

  // Sort: unviewed first, then by most recent story
  const groups = Array.from(groupMap.values());
  groups.sort((a, b) => {
    if (a.allViewed !== b.allViewed) return a.allViewed ? 1 : -1;
    const aLatest = a.stories[a.stories.length - 1].created_at;
    const bLatest = b.stories[b.stories.length - 1].created_at;
    return bLatest.localeCompare(aLatest);
  });

  return groups;
}

// ===================== Post Views (Analytics) =====================

export async function trackPostView(postId: string, viewerId: string): Promise<void> {
  // Upsert with ignoreDuplicates — PK (post_id, viewer_id) deduplicates views
  await supabase
    .from('post_views')
    .upsert({ post_id: postId, viewer_id: viewerId }, { onConflict: 'post_id,viewer_id', ignoreDuplicates: true });
}

// ===================== Creator Analytics =====================

export type AnalyticsPeriod = '15m' | '24h' | '7d' | '30d' | '1y';

export interface AnalyticsSummary {
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  newFollowers: number;
  totalPosts: number;
  avgViewsPerPost: number;
  engagementRate: number;
  // Previous period comparison (null if insufficient data)
  prevViews: number | null;
  prevLikes: number | null;
  prevComments: number | null;
  prevFollowers: number | null;
}

export interface AnalyticsPost {
  id: string;
  content: string;
  image_url: string | null;
  audio_url: string | null;
  created_at: string;
  view_count: number;
  like_count: number;
  comment_count: number;
}

export interface AnalyticsTimeSeries {
  labels: string[];
  views: number[];
  likes: number[];
  comments: number[];
  follows: number[];
}

export interface AnalyticsData {
  summary: AnalyticsSummary;
  topPosts: {
    mostViewed: AnalyticsPost | null;
    mostCommented: AnalyticsPost | null;
    mostLiked: AnalyticsPost | null;
  };
  timeSeries: AnalyticsTimeSeries;
}

function periodToInterval(period: AnalyticsPeriod): { start: Date; prevStart: Date; bucketSeconds: number } {
  const now = new Date();
  const start = new Date(now);
  const prevStart = new Date(now);
  let durationMs: number;
  let bucketSeconds: number;

  switch (period) {
    case '15m':
      start.setMinutes(now.getMinutes() - 15);
      prevStart.setMinutes(now.getMinutes() - 30);
      durationMs = 15 * 60 * 1000;
      bucketSeconds = 60; // 1-minute buckets
      break;
    case '24h':
      start.setHours(now.getHours() - 24);
      prevStart.setHours(now.getHours() - 48);
      durationMs = 24 * 60 * 60 * 1000;
      bucketSeconds = 3600; // 1-hour buckets
      break;
    case '7d':
      start.setDate(now.getDate() - 7);
      prevStart.setDate(now.getDate() - 14);
      durationMs = 7 * 24 * 60 * 60 * 1000;
      bucketSeconds = 86400; // 1-day buckets
      break;
    case '30d':
      start.setDate(now.getDate() - 30);
      prevStart.setDate(now.getDate() - 60);
      durationMs = 30 * 24 * 60 * 60 * 1000;
      bucketSeconds = 86400; // 1-day buckets
      break;
    case '1y':
      start.setFullYear(now.getFullYear() - 1);
      prevStart.setFullYear(now.getFullYear() - 2);
      durationMs = 365 * 24 * 60 * 60 * 1000;
      bucketSeconds = 7 * 86400; // 1-week buckets
      break;
  }

  return { start, prevStart, bucketSeconds };
}

function formatBucketLabel(date: Date, period: AnalyticsPeriod): string {
  if (period === '15m') {
    return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  } else if (period === '24h') {
    return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  } else if (period === '7d' || period === '30d') {
    return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  } else {
    return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  }
}

export async function getCreatorAnalytics(userId: string, period: AnalyticsPeriod): Promise<AnalyticsData> {
  const { start, prevStart, bucketSeconds } = periodToInterval(period);
  const now = new Date();

  // Fetch user's posts in the period
  const { data: posts } = await supabase
    .from('posts')
    .select('id, content, image_url, audio_url, created_at')
    .eq('user_id', userId)
    .gte('created_at', start.toISOString())
    .order('created_at', { ascending: false });

  const postIds = (posts ?? []).map((p: Record<string, unknown>) => p.id as string);

  // Fetch all user's posts (not just in period) for view counts on top posts
  const { data: allPosts } = await supabase
    .from('posts')
    .select('id, content, image_url, audio_url, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);

  const allPostIds = (allPosts ?? []).map((p: Record<string, unknown>) => p.id as string);

  // Fetch views for user's posts (in the selected period)
  let viewsInPeriod: Record<string, string>[] = [];
  if (allPostIds.length > 0) {
    const { data } = await supabase
      .from('post_views')
      .select('post_id, created_at')
      .in('post_id', allPostIds)
      .gte('created_at', start.toISOString());
    viewsInPeriod = (data as Record<string, string>[]) ?? [];
  }

  // Fetch views for previous period
  let prevViewsCount = 0;
  if (allPostIds.length > 0) {
    const { count } = await supabase
      .from('post_views')
      .select('post_id', { count: 'exact', head: true })
      .in('post_id', allPostIds)
      .gte('created_at', prevStart.toISOString())
      .lt('created_at', start.toISOString());
    prevViewsCount = count ?? 0;
  }

  // Fetch likes in period
  let likesInPeriod: Record<string, string>[] = [];
  if (allPostIds.length > 0) {
    const { data } = await supabase
      .from('likes')
      .select('post_id, created_at')
      .in('post_id', allPostIds)
      .gte('created_at', start.toISOString());
    likesInPeriod = (data as Record<string, string>[]) ?? [];
  }

  // Fetch likes in previous period
  let prevLikesCount = 0;
  if (allPostIds.length > 0) {
    const { count } = await supabase
      .from('likes')
      .select('post_id', { count: 'exact', head: true })
      .in('post_id', allPostIds)
      .gte('created_at', prevStart.toISOString())
      .lt('created_at', start.toISOString());
    prevLikesCount = count ?? 0;
  }

  // Fetch comments in period
  let commentsInPeriod: Record<string, string>[] = [];
  if (allPostIds.length > 0) {
    const { data } = await supabase
      .from('comments')
      .select('post_id, created_at')
      .in('post_id', allPostIds)
      .gte('created_at', start.toISOString());
    commentsInPeriod = (data as Record<string, string>[]) ?? [];
  }

  // Fetch comments in previous period
  let prevCommentsCount = 0;
  if (allPostIds.length > 0) {
    const { count } = await supabase
      .from('comments')
      .select('post_id', { count: 'exact', head: true })
      .in('post_id', allPostIds)
      .gte('created_at', prevStart.toISOString())
      .lt('created_at', start.toISOString());
    prevCommentsCount = count ?? 0;
  }

  // Fetch new followers in period
  const { count: newFollowersCount } = await supabase
    .from('follows')
    .select('follower_id', { count: 'exact', head: true })
    .eq('following_id', userId)
    .gte('created_at', start.toISOString());

  // Fetch new followers in previous period
  const { count: prevFollowersCount } = await supabase
    .from('follows')
    .select('follower_id', { count: 'exact', head: true })
    .eq('following_id', userId)
    .gte('created_at', prevStart.toISOString())
    .lt('created_at', start.toISOString());

  // Build per-post aggregates for top posts
  const viewCounts = new Map<string, number>();
  const likeCounts = new Map<string, number>();
  const commentCounts = new Map<string, number>();

  for (const v of viewsInPeriod) {
    const pid = v.post_id as string;
    viewCounts.set(pid, (viewCounts.get(pid) ?? 0) + 1);
  }
  for (const l of likesInPeriod) {
    const pid = l.post_id as string;
    likeCounts.set(pid, (likeCounts.get(pid) ?? 0) + 1);
  }
  for (const c of commentsInPeriod) {
    const pid = c.post_id as string;
    commentCounts.set(pid, (commentCounts.get(pid) ?? 0) + 1);
  }

  // Build AnalyticsPost list
  const analyticsPosts: AnalyticsPost[] = (allPosts ?? []).map((p: Record<string, unknown>) => ({
    id: p.id as string,
    content: p.content as string,
    image_url: (p.image_url as string | null) ?? null,
    audio_url: (p.audio_url as string | null) ?? null,
    created_at: p.created_at as string,
    view_count: viewCounts.get(p.id as string) ?? 0,
    like_count: likeCounts.get(p.id as string) ?? 0,
    comment_count: commentCounts.get(p.id as string) ?? 0,
  }));

  // Top posts
  const mostViewed = analyticsPosts.length > 0
    ? [...analyticsPosts].sort((a, b) => b.view_count - a.view_count)[0]
    : null;
  const mostCommented = analyticsPosts.length > 0
    ? [...analyticsPosts].sort((a, b) => b.comment_count - a.comment_count)[0]
    : null;
  const mostLiked = analyticsPosts.length > 0
    ? [...analyticsPosts].sort((a, b) => b.like_count - a.like_count)[0]
    : null;

  // Summary
  const totalViews = viewsInPeriod.length;
  const totalLikes = likesInPeriod.length;
  const totalComments = commentsInPeriod.length;
  const newFollowers = newFollowersCount ?? 0;
  const totalPosts = (posts ?? []).length;
  const avgViewsPerPost = totalPosts > 0 ? Math.round(totalViews / totalPosts) : (totalViews > 0 ? totalViews : 0);
  const engagementRate = totalViews > 0
    ? Math.round(((totalLikes + totalComments) / totalViews) * 1000) / 10
    : 0;

  // Time series buckets
  const bucketCount = Math.min(Math.ceil((now.getTime() - start.getTime()) / (bucketSeconds * 1000)), period === '15m' ? 15 : period === '24h' ? 24 : period === '7d' ? 7 : period === '30d' ? 30 : 52);
  const labels: string[] = [];
  const viewsBuckets: number[] = new Array(bucketCount).fill(0);
  const likesBuckets: number[] = new Array(bucketCount).fill(0);
  const commentsBuckets: number[] = new Array(bucketCount).fill(0);
  const followsBuckets: number[] = new Array(bucketCount).fill(0);

  for (let i = 0; i < bucketCount; i++) {
    const bucketStart = new Date(start.getTime() + i * bucketSeconds * 1000);
    labels.push(formatBucketLabel(bucketStart, period));
  }

  const bucketIndex = (timestamp: string): number => {
    const t = new Date(timestamp).getTime();
    const idx = Math.floor((t - start.getTime()) / (bucketSeconds * 1000));
    return Math.max(0, Math.min(bucketCount - 1, idx));
  };

  for (const v of viewsInPeriod) {
    viewsBuckets[bucketIndex(v.created_at as string)]++;
  }
  for (const l of likesInPeriod) {
    likesBuckets[bucketIndex(l.created_at as string)]++;
  }
  for (const c of commentsInPeriod) {
    commentsBuckets[bucketIndex(c.created_at as string)]++;
  }

  // Fetch follows in period for time series
  const { data: followsData } = await supabase
    .from('follows')
    .select('created_at')
    .eq('following_id', userId)
    .gte('created_at', start.toISOString());

  for (const f of (followsData as Record<string, string>[] | null) ?? []) {
    followsBuckets[bucketIndex(f.created_at as string)]++;
  }

  return {
    summary: {
      totalViews,
      totalLikes,
      totalComments,
      newFollowers,
      totalPosts,
      avgViewsPerPost,
      engagementRate,
      prevViews: totalViews > 0 || prevViewsCount > 0 ? prevViewsCount : null,
      prevLikes: totalLikes > 0 || prevLikesCount > 0 ? prevLikesCount : null,
      prevComments: totalComments > 0 || prevCommentsCount > 0 ? prevCommentsCount : null,
      prevFollowers: newFollowers > 0 || (prevFollowersCount ?? 0) > 0 ? prevFollowersCount ?? 0 : null,
    },
    topPosts: {
      mostViewed: mostViewed && mostViewed.view_count > 0 ? mostViewed : null,
      mostCommented: mostCommented && mostCommented.comment_count > 0 ? mostCommented : null,
      mostLiked: mostLiked && mostLiked.like_count > 0 ? mostLiked : null,
    },
    timeSeries: {
      labels,
      views: viewsBuckets,
      likes: likesBuckets,
      comments: commentsBuckets,
      follows: followsBuckets,
    },
  };
}

// ============================================================
// Privacy Policy & App Content
// ============================================================

export async function getPrivacyPolicy(): Promise<string> {
  const { data } = await supabase
    .from('app_content')
    .select('content')
    .eq('key', 'privacy_policy')
    .maybeSingle();
  return (data as { content: string } | null)?.content ?? '';
}

export async function savePrivacyPolicy(accessToken: string, content: string): Promise<boolean> {
  const res = await fetch(`${FUNCTIONS_URL}/admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ action: 'save_privacy_policy', content }),
  });
  const data = await res.json();
  return res.ok && data.success;
}

// ============================================================
// Admin Password
// ============================================================

export async function isAdminPasswordSet(): Promise<boolean> {
  const { data } = await supabase.rpc('is_admin_password_set');
  return data === true;
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  const { data } = await supabase.rpc('verify_admin_password', { p_password: password });
  return data === true;
}

export async function setAdminPassword(accessToken: string, password: string): Promise<{ success: boolean; error?: string }> {
  const res = await fetch(`${FUNCTIONS_URL}/admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ action: 'set_admin_password', password }),
  });
  const data = await res.json();
  return { success: res.ok && data.success, error: data.error };
}

export async function changeAdminPassword(accessToken: string, oldPassword: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
  const res = await fetch(`${FUNCTIONS_URL}/admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ action: 'change_admin_password', oldPassword, newPassword }),
  });
  const data = await res.json();
  return { success: res.ok && data.success, error: data.error };
}

export async function removeAdminPassword(accessToken: string, oldPassword: string): Promise<{ success: boolean; error?: string }> {
  const res = await fetch(`${FUNCTIONS_URL}/admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ action: 'remove_admin_password', oldPassword }),
  });
  const data = await res.json();
  return { success: res.ok && data.success, error: data.error };
}

// ============================================================
// Admin: hide / unhide posts
// ============================================================

export async function adminSetPostHidden(postId: string, isHidden: boolean): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) return false;
  // Client-side role check: only owner/moderator see the button; RLS enforces server-side
  const { error } = await supabase.from('posts').update({ is_hidden: isHidden } as never).eq('id', postId);
  return !error;
}

// ============================================================
// Video uploads
// ============================================================

export async function uploadPostVideo(userId: string, blob: Blob): Promise<string | null> {
  const path = `${userId}/post-video-${Date.now()}.webm`;
  const { error } = await supabase.storage.from('post-videos').upload(path, blob, {
    contentType: blob.type || 'video/webm',
    upsert: false,
  });
  if (error) return null;
  const { data } = supabase.storage.from('post-videos').getPublicUrl(path);
  return data.publicUrl;
}

// ============================================================
// Likes/Reposts Privacy
// ============================================================

export async function updateContentVisibility(
  userId: string,
  updates: { likes_visibility?: ContentVisibility; reposts_visibility?: ContentVisibility },
): Promise<{ error: string | null }> {
  const cleanUpdates: Record<string, unknown> = {};
  if (updates.likes_visibility !== undefined) cleanUpdates.likes_visibility = updates.likes_visibility;
  if (updates.reposts_visibility !== undefined) cleanUpdates.reposts_visibility = updates.reposts_visibility;
  const { error } = await supabase.from('profiles').update(cleanUpdates).eq('id', userId);
  if (error) return { error: error.message };
  return { error: null };
}

async function getVisibilityAllowed(profileId: string, viewerId: string, table: 'likes_visibility_selected' | 'reposts_visibility_selected'): Promise<boolean> {
  const { data } = await supabase
    .from(table)
    .select('allowed_user_id')
    .eq('user_id', profileId)
    .eq('allowed_user_id', viewerId)
    .maybeSingle();
  return !!data;
}

export async function canViewLikes(profile: Profile, viewerId?: string): Promise<boolean> {
  if (!viewerId) return (profile.likes_visibility ?? 'all') === 'all';
  if (viewerId === profile.id) return true;
  if (profile.role === 'owner' || profile.role === 'moderator') return true;
  const vis = profile.likes_visibility ?? 'all';
  if (vis === 'all') return true;
  if (vis === 'nobody') return false;
  if (vis === 'friends') {
    const f1 = await isFollowing(viewerId, profile.id);
    const f2 = await isFollowing(profile.id, viewerId);
    return f1 && f2;
  }
  return getVisibilityAllowed(profile.id, viewerId, 'likes_visibility_selected');
}

export async function canViewReposts(profile: Profile, viewerId?: string): Promise<boolean> {
  if (!viewerId) return (profile.reposts_visibility ?? 'all') === 'all';
  if (viewerId === profile.id) return true;
  if (profile.role === 'owner' || profile.role === 'moderator') return true;
  const vis = profile.reposts_visibility ?? 'all';
  if (vis === 'all') return true;
  if (vis === 'nobody') return false;
  if (vis === 'friends') {
    const f1 = await isFollowing(viewerId, profile.id);
    const f2 = await isFollowing(profile.id, viewerId);
    return f1 && f2;
  }
  return getVisibilityAllowed(profile.id, viewerId, 'reposts_visibility_selected');
}

export async function getVisibilitySelectedUsers(userId: string, kind: 'likes' | 'reposts'): Promise<Profile[]> {
  const table = kind === 'likes' ? 'likes_visibility_selected' : 'reposts_visibility_selected';
  const fkName = kind === 'likes' ? 'likes_visibility_selected_allowed_user_id_fkey' : 'reposts_visibility_selected_allowed_user_id_fkey';
  const { data } = await supabase
    .from(table)
    .select(`allowed:profiles!${fkName}(*)`)
    .eq('user_id', userId);
  return ((data ?? []) as unknown as Array<{ allowed: Profile }>).map((r) => r.allowed);
}

export async function saveVisibilitySelectedUsers(
  userId: string,
  kind: 'likes' | 'reposts',
  allowedUserIds: string[],
): Promise<void> {
  const table = kind === 'likes' ? 'likes_visibility_selected' : 'reposts_visibility_selected';
  const { data: current } = await supabase
    .from(table)
    .select('allowed_user_id')
    .eq('user_id', userId);
  const currentIds = new Set((current ?? []).map((r: { allowed_user_id: string }) => r.allowed_user_id));
  const newIds = new Set(allowedUserIds);

  const toDelete = [...currentIds].filter((id) => !newIds.has(id));
  const toInsert = [...newIds].filter((id) => !currentIds.has(id));

  if (toDelete.length > 0) {
    await supabase.from(table).delete().eq('user_id', userId).in('allowed_user_id', toDelete);
  }
  if (toInsert.length > 0) {
    await supabase.from(table).insert(toInsert.map((id) => ({ user_id: userId, allowed_user_id: id })));
  }
}

// ============================================================
// Calls (WebRTC signaling over Supabase Realtime + call_signals)
// ============================================================

export async function sendCallSignal(
  conversationId: string,
  senderId: string,
  type: CallSignal['type'],
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit | Record<string, unknown>,
): Promise<boolean> {
  const { error } = await supabase.from('call_signals').insert({
    conversation_id: conversationId,
    sender_id: senderId,
    type,
    payload: payload as Record<string, unknown>,
  });
  return !error;
}

export async function clearCallSignals(conversationId: string): Promise<void> {
  await supabase.from('call_signals').delete().eq('conversation_id', conversationId);
}

export async function logCallStart(conversationId: string, callerId: string, calleeId: string): Promise<string | null> {
  const { data } = await supabase
    .from('call_log')
    .insert({ conversation_id: conversationId, caller_id: callerId, callee_id: calleeId, status: 'ringing' })
    .select('id')
    .single();
  return (data as { id: string } | null)?.id ?? null;
}

export async function logCallUpdate(callId: string, status: CallStatus): Promise<void> {
  await supabase
    .from('call_log')
    .update({ status, ended_at: status !== 'ringing' && status !== 'accepted' ? new Date().toISOString() : null })
    .eq('id', callId);
}

// ============================================================
// Group calls (multi-participant rooms)
// ============================================================

export async function createGroupCall(hostId: string): Promise<string | null> {
  const { data } = await supabase
    .from('group_calls')
    .insert({ host_id: hostId })
    .select('id')
    .single();
  return (data as { id: string } | null)?.id ?? null;
}

export async function joinGroupCall(callId: string, userId: string): Promise<boolean> {
  const { error } = await supabase.from('group_call_members').insert({ call_id: callId, user_id: userId });
  return !error;
}

export async function leaveGroupCall(callId: string, userId: string): Promise<void> {
  await supabase.from('group_call_members').delete().eq('call_id', callId).eq('user_id', userId);
}

export async function endGroupCall(callId: string): Promise<void> {
  await supabase.from('group_calls').delete().eq('id', callId);
}

export async function sendGroupSignal(
  callId: string,
  senderId: string,
  type: import('@/lib/types').GroupCallSignal['type'],
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit | Record<string, unknown>,
  targetId?: string | null,
): Promise<boolean> {
  const { error } = await supabase.from('group_call_signals').insert({
    call_id: callId,
    sender_id: senderId,
    target_id: targetId ?? null,
    type,
    payload: payload as Record<string, unknown>,
  });
  return !error;
}

export async function getGroupCallMembers(callId: string): Promise<Profile[]> {
  const { data } = await supabase
    .from('group_call_members')
    .select('user:profiles!group_call_members_user_id_fkey(id, username, display_name, avatar_url, frame_style, badges)')
    .eq('call_id', callId);
  return ((data ?? []) as unknown as Array<{ user: Profile }>).map((r) => r.user);
}

/** Drop an invite-to-join message into the invitee's DM so their chat rings. */
export async function sendGroupInvite(conversationId: string, callId: string, inviteeUsername: string): Promise<boolean> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return false;
  const { res, data } = await chatFetch(token, {
    action: 'send_message',
    conversationId,
    content: `Пользователь приглашает вас в групповой звонок. Зайдите в чат и позвоните, чтобы присоединиться (звонок ${callId}).`,
  });
  void inviteeUsername;
  return res.ok && !!data;
}

// ============================================================
// Feels (short vertical videos, max 3 min) & Videos (long-form)
// ============================================================

const FEELS_EMBED = 'id, user_id, video_url, thumbnail_url, caption, duration_seconds, views_count, created_at, author:profiles!feels_user_id_fkey(id, username, display_name, avatar_url, frame_style, badges), feels_reposts(user_id)';
const VIDEOS_EMBED = 'id, user_id, video_url, thumbnail_url, title, description, views_count, created_at, author:profiles!videos_user_id_fkey(id, username, display_name, avatar_url, frame_style, badges)';

interface FeelRow {
  id: string;
  user_id: string;
  video_url: string;
  thumbnail_url: string | null;
  caption: string | null;
  duration_seconds: number | null;
  views_count: number;
  created_at: string;
  author?: Profile | Profile[];
  feels_likes?: { user_id: string }[];
  feels_comments?: { id: string }[];
  feels_reposts?: { user_id: string }[];
}

interface VideoRow {
  id: string;
  user_id: string;
  video_url: string;
  thumbnail_url: string | null;
  title: string | null;
  description: string | null;
  views_count: number;
  created_at: string;
  author?: Profile | Profile[];
  videos_likes?: { user_id: string }[];
  videos_comments?: { id: string }[];
}

function transformFeel(row: FeelRow, currentUserId?: string | null): Feel {
  const likes = row.feels_likes ?? [];
  return {
    id: row.id,
    user_id: row.user_id,
    video_url: row.video_url,
    thumbnail_url: row.thumbnail_url,
    caption: row.caption,
    duration_seconds: row.duration_seconds,
    views_count: row.views_count,
    created_at: row.created_at,
    author: Array.isArray(row.author) ? row.author[0] : row.author,
    liked_by_me: likes.some((l) => l.user_id === currentUserId),
    likes_count: likes.length,
    comments_count: (row.feels_comments ?? []).length,
    reposted_by_me: (row.feels_reposts ?? []).some((r) => r.user_id === currentUserId),
    repost_count: (row.feels_reposts ?? []).length,
  };
}

function transformVideo(row: VideoRow, currentUserId?: string | null): VideoEntry {
  const likes = row.videos_likes ?? [];
  return {
    id: row.id,
    user_id: row.user_id,
    video_url: row.video_url,
    thumbnail_url: row.thumbnail_url,
    title: row.title,
    description: row.description,
    views_count: row.views_count,
    created_at: row.created_at,
    author: Array.isArray(row.author) ? row.author[0] : row.author,
    liked_by_me: likes.some((l) => l.user_id === currentUserId),
    likes_count: likes.length,
    comments_count: (row.videos_comments ?? []).length,
  };
}

export async function getFeels(currentUserId?: string | null): Promise<Feel[]> {
  const { data, error } = await supabase
    .from('feels')
    .select(`${FEELS_EMBED}, feels_likes(user_id), feels_comments(id)`)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error || !data) return [];
  return (data as unknown as FeelRow[]).map((r) => transformFeel(r, currentUserId));
}

export async function getUserFeels(userId: string, currentUserId?: string | null): Promise<Feel[]> {
  const { data, error } = await supabase
    .from('feels')
    .select(`${FEELS_EMBED}, feels_likes(user_id), feels_comments(id)`)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error || !data) return [];
  return (data as unknown as FeelRow[]).map((r) => transformFeel(r, currentUserId));
}

export async function uploadFeelVideo(file: Blob, userId: string): Promise<string | null> {
  const extension = file instanceof File ? (file.name.split('.').pop()?.toLowerCase() || 'mp4') : 'webm';
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await supabase.storage
    .from('feels-videos')
    .upload(path, file, { contentType: file.type || 'video/webm', upsert: false });
  if (error) return null;
  return supabase.storage.from('feels-videos').getPublicUrl(path).data.publicUrl;
}

export async function createFeel(
  userId: string,
  videoUrl: string,
  caption: string | null,
  durationSeconds: number | null,
): Promise<Feel | null> {
  const { data, error } = await supabase
    .from('feels')
    .insert({ user_id: userId, video_url: videoUrl, caption, duration_seconds: durationSeconds })
    .select(FEELS_EMBED)
    .maybeSingle();
  if (error || !data) return null;
  return transformFeel(data as unknown as FeelRow, userId);
}

export async function deleteFeel(feelId: string): Promise<boolean> {
  const { error } = await supabase.from('feels').delete().eq('id', feelId);
  return !error;
}

export async function toggleFeelLike(feelId: string, userId: string): Promise<boolean> {
  const { data: existing } = await supabase
    .from('feels_likes')
    .select('id')
    .eq('feel_id', feelId)
    .eq('user_id', userId)
    .maybeSingle();
  if (existing) {
    const { error } = await supabase.from('feels_likes').delete().eq('id', (existing as { id: string }).id);
    return !error;
  }
  const { error } = await supabase.from('feels_likes').insert({ feel_id: feelId, user_id: userId });
  return !error;
}

export async function toggleFeelRepost(feelId: string, userId: string, currentlyReposted: boolean): Promise<boolean> {
  if (currentlyReposted) {
    const { error } = await supabase.from('feels_reposts').delete().eq('feel_id', feelId).eq('user_id', userId);
    return !error ? false : currentlyReposted;
  }
  const { error } = await supabase.from('feels_reposts').insert({ feel_id: feelId, user_id: userId });
  return !error ? true : currentlyReposted;
}

export async function getRepostedFeels(userId: string, currentUserId?: string | null): Promise<Feel[]> {
  const { data } = await supabase.from('feels_reposts').select(`created_at, feel:feels!feels_reposts_feel_id_fkey(${FEELS_EMBED}, feels_likes(user_id), feels_comments(id))`).eq('user_id', userId).order('created_at', { ascending: false });
  return ((data ?? []) as unknown as Array<{ feel: FeelRow | null }>).filter((row) => row.feel).map((row) => transformFeel(row.feel as FeelRow, currentUserId));
}

export async function getFeelComments(feelId: string): Promise<FeelComment[]> {
  const { data } = await supabase
    .from('feels_comments')
    .select('id, feel_id, user_id, content, created_at, author:profiles!feels_comments_user_id_fkey(id, username, display_name, avatar_url, frame_style, badges)')
    .eq('feel_id', feelId)
    .order('created_at', { ascending: true });
  return (data as unknown as FeelComment[]) ?? [];
}

export async function addFeelComment(feelId: string, userId: string, content: string): Promise<boolean> {
  const { error } = await supabase.from('feels_comments').insert({ feel_id: feelId, user_id: userId, content });
  return !error;
}

export async function incrementFeelViews(feelId: string): Promise<void> {
  await supabase.rpc('increment_feel_views', { feel_id: feelId });
}

export async function getVideos(currentUserId?: string | null): Promise<VideoEntry[]> {
  const { data, error } = await supabase
    .from('videos')
    .select(`${VIDEOS_EMBED}, videos_likes(user_id), videos_comments(id)`)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error || !data) return [];
  return (data as unknown as VideoRow[]).map((r) => transformVideo(r, currentUserId));
}

export async function getUserVideos(userId: string, currentUserId?: string | null): Promise<VideoEntry[]> {
  const { data, error } = await supabase
    .from('videos')
    .select(`${VIDEOS_EMBED}, videos_likes(user_id), videos_comments(id)`)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error || !data) return [];
  return (data as unknown as VideoRow[]).map((r) => transformVideo(r, currentUserId));
}

export async function uploadLongVideo(file: File, userId: string, onProgress?: (pct: number) => void): Promise<string | null> {
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${(file.name.split('.').pop() ?? 'mp4').toLowerCase()}`;
  const { error } = await supabase.storage
    .from('feels-videos')
    .upload(path, file, { contentType: file.type || 'video/mp4', upsert: false });
  if (error) return null;
  return supabase.storage.from('feels-videos').getPublicUrl(path).data.publicUrl;
}

export async function createVideo(
  userId: string,
  videoUrl: string,
  title: string | null,
  description: string | null,
): Promise<VideoEntry | null> {
  const { data, error } = await supabase
    .from('videos')
    .insert({ user_id: userId, video_url: videoUrl, title, description })
    .select(VIDEOS_EMBED)
    .maybeSingle();
  if (error || !data) return null;
  return transformVideo(data as unknown as VideoRow, userId);
}

export async function deleteVideo(videoId: string): Promise<boolean> {
  const { error } = await supabase.from('videos').delete().eq('id', videoId);
  return !error;
}

export async function toggleVideoLike(videoId: string, userId: string): Promise<boolean> {
  const { data: existing } = await supabase
    .from('videos_likes')
    .select('id')
    .eq('video_id', videoId)
    .eq('user_id', userId)
    .maybeSingle();
  if (existing) {
    const { error } = await supabase.from('videos_likes').delete().eq('id', (existing as { id: string }).id);
    return !error;
  }
  const { error } = await supabase.from('videos_likes').insert({ video_id: videoId, user_id: userId });
  return !error;
}

export async function getVideoComments(videoId: string): Promise<VideoComment[]> {
  const { data } = await supabase
    .from('videos_comments')
    .select('id, video_id, user_id, content, created_at, author:profiles!videos_comments_user_id_fkey(id, username, display_name, avatar_url, frame_style, badges)')
    .eq('video_id', videoId)
    .order('created_at', { ascending: true });
  return (data as unknown as VideoComment[]) ?? [];
}

export async function addVideoComment(videoId: string, userId: string, content: string): Promise<boolean> {
  const { error } = await supabase.from('videos_comments').insert({ video_id: videoId, user_id: userId, content });
  return !error;
}

export async function incrementVideoViews(videoId: string): Promise<void> {
  await supabase.rpc('increment_video_views', { video_id: videoId });
}

export async function getMyChannel(userId: string): Promise<import('@/lib/types').Channel | null> {
  const { data } = await supabase.from('channels').select('*').eq('user_id', userId).maybeSingle();
  return data as import('@/lib/types').Channel | null;
}

export async function createChannel(profile: Profile): Promise<import('@/lib/types').Channel | null> {
  const { data, error } = await supabase.from('channels').insert({ user_id: profile.id, username: profile.username, display_name: profile.display_name, avatar_url: profile.avatar_url, banner_url: profile.banner_url }).select('*').maybeSingle();
  return error ? null : data as import('@/lib/types').Channel | null;
}

export async function getChannelByUsername(username: string): Promise<import('@/lib/types').Channel | null> {
  const { data } = await supabase.from('channels').select('*').eq('username', username.toLowerCase()).maybeSingle();
  return data as import('@/lib/types').Channel | null;
}

export async function getVideosByChannel(channelId: string, currentUserId?: string | null): Promise<VideoEntry[]> {
  const { data } = await supabase.from('channels').select('user_id').eq('id', channelId).maybeSingle();
  return data?.user_id ? getUserVideos(data.user_id, currentUserId) : [];
}
