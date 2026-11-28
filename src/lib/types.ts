export type UserRole = 'owner' | 'moderator' | 'developer' | 'normal';

export type BadgeType = 'official' | 'content_creator' | 'sponsor' | 'dev';
export type VerificationType = BadgeType | null;

export type FrameStyle = 'gold' | 'gold2' | 'silver' | 'silver2' | 'neon' | 'neon2';

export type DmPermission = 'nobody' | 'friends' | 'all' | 'selected';
export type FollowingVisibility = 'all' | 'friends' | 'me';
export type ContentVisibility = 'all' | 'friends' | 'selected' | 'nobody';

export interface AvatarFrame {
  id: string;
  name: string;
  style: string;
  price: number;
  description: string;
  image_url?: string | null;
  is_published?: boolean;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  email: string | null;
  bio: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  created_at: string;
  role: UserRole;
  verified: boolean;
  badges: BadgeType[];
  frame_style?: string | null;
  follower_offset?: number;
  banned: boolean;
  muted: boolean;
  ban_reason: string | null;
  ban_expires_at: string | null;
  mute_reason: string | null;
  mute_expires_at: string | null;
  language: string;
  is_private?: boolean;
  dm_permission?: DmPermission;
  following_visibility?: FollowingVisibility;
  relationship_status?: string | null;
  age?: number | null;
  city?: string | null;
  hobbies?: string[] | null;
  likes_visibility?: ContentVisibility;
  reposts_visibility?: ContentVisibility;
}

export interface Post {
  id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  image_urls?: string[] | null;
  video_url?: string | null;
  audio_url?: string | null;
  audio_duration?: number | null;
  is_hidden?: boolean;
  repost_count?: number;
  reposted_by_me?: boolean;
  created_at: string;
  author?: Profile;
  like_count?: number;
  comment_count?: number;
  liked_by_me?: boolean;
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  audio_url?: string | null;
  audio_duration?: number | null;
  created_at: string;
  author?: Profile;
  parent_comment_id?: string | null;
  replies?: Comment[];
  like_count?: number;
  liked_by_me?: boolean;
}

export type NotificationType = 'like' | 'comment' | 'reply' | 'follow' | 'support_reply';

export interface AppNotification {
  id: string;
  user_id: string;
  actor_id: string;
  type: NotificationType;
  post_id: string | null;
  comment_id: string | null;
  chat_id: string | null;
  read: boolean;
  created_at: string;
  actor?: Profile;
}

export interface Follow {
  follower_id: string;
  following_id: string;
  created_at: string;
}

export type Feed = 'home' | 'following';

// ===================== Support =====================

export interface SupportChat {
  id: string;
  user_id: string;
  created_at: string;
  last_message_at: string;
  user?: Profile;
}

export interface SupportMessage {
  id: string;
  chat_id: string;
  sender_id: string;
  content: string;
  is_from_support: boolean;
  read: boolean;
  created_at: string;
  sender?: Profile;
}

// ===================== Direct Messages =====================

export interface Conversation {
  id: string;
  other_user: Profile;
  last_message: { content: string; created_at: string; sender_id: string } | null;
  unread_count: number;
  last_message_at: string;
  created_at: string;
}

export interface MessageReaction {
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  read: boolean;
  created_at: string;
  shared_post_id?: string | null;
  reply_to_id?: string | null;
  image_url?: string | null;
  image_urls?: string[] | null;
  audio_url?: string | null;
  audio_duration?: number | null;
  story_reply_to_id?: string | null;
  story_reply?: Story | null;
  sender?: Profile;
  reply_to?: Message | null;
  reactions?: MessageReaction[];
  delivered_at?: string | null;
}

// ===================== Stories =====================

export type StoryType = 'photo' | 'video' | 'text';

export interface Story {
  id: string;
  user_id: string;
  type: StoryType;
  media_url: string | null;
  text_content: string | null;
  bg_color: string;
  text_color: string;
  expires_at: string;
  created_at: string;
  author?: Profile;
  viewed_by_me?: boolean;
}

// ===================== Communities =====================

export type CommunityRole = 'owner' | 'admin' | 'moderator' | 'member';

export interface Community {
  id: string;
  username: string;
  display_name: string;
  description: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  owner_id: string;
  verified: boolean;
  created_at: string;
  is_private?: boolean;
  chat_enabled?: boolean;
  owner?: Profile;
  member_count?: number;
  member_offset?: number;
  my_role?: CommunityRole | null;
  has_pending_request?: boolean;
}

export interface CommunityMember {
  community_id: string;
  user_id: string;
  role: CommunityRole;
  created_at: string;
  profile?: Profile;
}

export interface CommunityPost {
  id: string;
  community_id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  author?: Profile;
}

export interface CommunityChatMessage {
  id: string;
  community_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  sender?: Profile;
}

export interface CommunityJoinRequest {
  community_id: string;
  user_id: string;
  status: string;
  created_at: string;
  profile?: Profile;
}

// ===================== Calls =====================

export type CallStatus = 'ringing' | 'accepted' | 'declined' | 'ended' | 'missed';

export interface CallSignal {
  id: string;
  conversation_id: string;
  sender_id: string;
  type: 'offer' | 'answer' | 'ice' | 'accept' | 'end' | 'reject' | 'timeout' | 'switch' | 'video';
  payload: Record<string, unknown>;
  created_at: string;
}

export interface GroupCallSignal {
  id: string;
  call_id: string;
  sender_id: string;
  target_id: string | null;
  type: 'invite' | 'accept' | 'decline' | 'offer' | 'answer' | 'ice' | 'video' | 'leave' | 'end';
  payload: Record<string, unknown>;
  created_at: string;
}

export type FeelStatus = 'ringing' | 'accepted' | 'declined' | 'ended' | 'missed';

export interface Feel {
  id: string;
  user_id: string;
  video_url: string;
  thumbnail_url: string | null;
  caption: string | null;
  duration_seconds: number | null;
  views_count: number;
  created_at: string;
  author?: Profile;
  liked_by_me?: boolean;
  likes_count?: number;
  comments_count?: number;
  reposted_by_me?: boolean;
  repost_count?: number;
}

export interface Channel {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  banner_url: string | null;
  description: string | null;
  created_at: string;
}

export interface VideoEntry {
  id: string;
  user_id: string;
  video_url: string;
  thumbnail_url: string | null;
  title: string | null;
  description: string | null;
  views_count: number;
  created_at: string;
  author?: Profile;
  liked_by_me?: boolean;
  likes_count?: number;
  comments_count?: number;
}

export interface CallLogEntry {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  status: CallStatus;
  started_at: string;
  ended_at: string | null;
}

export interface FeelComment {
  id: string;
  feel_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author?: Profile;
}

export interface VideoComment {
  id: string;
  video_id: string;
  user_id: string;
  content: string;
  created_at: string;
  author?: Profile;
}

export interface CommunityChatBan {
  community_id: string;
  user_id: string;
  reason: string | null;
  banned_by: string;
  banned_until: string | null;
  created_at: string;
  profile?: Profile;
  banned_by_profile?: Profile;
}
