import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react';

export type Language = 'en' | 'ru';

export interface LanguageOption {
  code: Language;
  label: string;
  nativeLabel: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'ru', label: 'Russian', nativeLabel: 'Русский' },
];

// ============================================================
// Translation keys
// ============================================================

export type TKey =
  | 'auth.welcomeLogin' | 'auth.welcomeRegister' | 'auth.signIn' | 'auth.signUp'
  | 'auth.createAccount' | 'auth.username' | 'auth.displayName' | 'auth.password'
  | 'auth.noAccount' | 'auth.haveAccount' | 'auth.signInBtn' | 'auth.signUpLink'
  | 'auth.signInLink' | 'auth.errUsernameLength' | 'auth.errUsernameChars'
  | 'auth.errDisplayNameRequired' | 'auth.errPasswordLength' | 'auth.errUsernameTaken'
  | 'auth.errEnterCredentials' | 'auth.errRegistrationFailed' | 'auth.errLoginFailed'
  | 'auth.errNetwork' | 'auth.usernamePlaceholder' | 'auth.handlePlaceholder'
  | 'auth.namePlaceholder' | 'auth.passwordPlaceholder'
  | 'nav.home' | 'nav.search' | 'nav.notifications' | 'nav.support' | 'nav.profile'
  | 'nav.settings' | 'nav.adminPanel' | 'nav.signOut'
  | 'feed.home' | 'feed.forYou' | 'feed.following' | 'feed.loadMore'
  | 'feed.noFollowingTitle' | 'feed.noFollowingSubtitle' | 'feed.noPostsTitle'
  | 'feed.noPostsSubtitle' | 'feed.composerPlaceholder' | 'feed.composerMuted'
  | 'feed.post' | 'feed.attachImage' | 'feed.errCreatePost' | 'feed.errGeneric'
  | 'feed.charCount'
  | 'post.delete' | 'post.like' | 'post.likes' | 'post.comment' | 'post.comments'
  | 'post.notFoundTitle' | 'post.notFoundSubtitle' | 'post.goHome'
  | 'post.commentsHeading' | 'post.noCommentsTitle' | 'post.noCommentsSubtitle'
  | 'post.writeComment' | 'post.commentBtn' | 'post.reply' | 'post.replyTo'
  | 'post.cancel' | 'post.back'
  | 'post.hide' | 'post.unhide' | 'post.hiddenBadge'
  | 'profile.editProfile' | 'profile.following' | 'profile.follow'
  | 'profile.followers' | 'profile.posts' | 'profile.yourPosts' | 'profile.postsLabel'
  | 'profile.joined' | 'profile.notFoundTitle' | 'profile.notFoundSubtitle'
  | 'profile.noPostsTitle' | 'profile.noPostsYourSubtitle' | 'profile.noPostsSubtitle'
  | 'profile.back'
  | 'search.title' | 'search.placeholder' | 'search.searchPeople'
  | 'search.searchPeopleSubtitle' | 'search.noResultsTitle' | 'search.noResultsSubtitle'
  | 'notifications.title' | 'notifications.markAllRead' | 'notifications.noTitle'
  | 'notifications.noSubtitle' | 'notifications.back'
  | 'notifications.like' | 'notifications.comment' | 'notifications.reply'
  | 'notifications.follow' | 'notifications.supportReply' | 'notifications.support'
  | 'notifications.supportReplyFull' | 'notifications.someone'
  | 'support.title' | 'support.support' | 'support.you' | 'support.placeholder'
  | 'support.emptyMsg1' | 'support.emptyMsg2' | 'support.back'
  | 'settings.title' | 'settings.backToProfile' | 'settings.profileMedia'
  | 'settings.banner' | 'settings.changeBanner' | 'settings.avatar'
  | 'settings.clickChangeAvatar' | 'settings.avatarHint' | 'settings.profileInfo'
  | 'settings.displayName' | 'settings.username' | 'settings.usernameAvailable'
  | 'settings.usernameTaken' | 'settings.usernameHint' | 'settings.bio'
  | 'settings.bioPlaceholder' | 'settings.saveChanges' | 'settings.saved'
  | 'settings.errDisplayNameEmpty' | 'settings.errUsernameFormat' | 'settings.errUsernameTaken'
  | 'settings.errUploadAvatar' | 'settings.errProcessImage' | 'settings.errUploadBanner'
  | 'settings.changePassword' | 'settings.newPassword' | 'settings.updatePassword'
  | 'settings.passwordUpdated' | 'settings.errPasswordLength' | 'settings.errUpdatePassword'
  | 'settings.account' | 'settings.memberSince' | 'settings.signOut'
  | 'settings.appLanguage' | 'settings.language' | 'settings.languageEnglish'
  | 'settings.languageRussian' | 'settings.languageDescription'
  | 'admin.ownerPanel' | 'admin.moderatorPanel' | 'admin.accessDenied'
  | 'admin.noPermission' | 'admin.username' | 'admin.usernamePlaceholder'
  | 'admin.tools' | 'admin.support' | 'admin.people' | 'admin.ownerActions'
  | 'admin.moderation' | 'admin.actions' | 'admin.ownerNote'
  | 'admin.verify' | 'admin.unverify' | 'admin.giveMod' | 'admin.removeMod'
  | 'admin.banUser' | 'admin.unbanUser' | 'admin.muteUser' | 'admin.unmuteUser'
  | 'admin.reasonDialogTitle' | 'admin.reasonLabel' | 'admin.reasonBan' | 'admin.reasonMute'
  | 'admin.reasonPlaceholder' | 'admin.expirationLabel' | 'admin.expirationHint'
  | 'admin.expirationBan' | 'admin.expirationMute' | 'admin.cancel' | 'admin.banBtn'
  | 'admin.muteBtn' | 'admin.actionCompleted' | 'admin.actionFailed'
  | 'admin.networkError' | 'admin.back'
  | 'adminPeople.title' | 'adminPeople.totalAccounts' | 'adminPeople.onlineAccounts'
  | 'adminPeople.totalPosts' | 'adminPeople.statsNote' | 'adminPeople.back'
  | 'adminPeople.accessDenied' | 'adminPeople.noPermission'
  | 'adminSupport.title' | 'adminSupport.exitSupport' | 'adminSupport.searchChats'
  | 'adminSupport.noChats' | 'adminSupport.noMessages' | 'adminSupport.replyAsSupport'
  | 'adminSupport.selectChat' | 'adminSupport.selectChatSubtitle' | 'adminSupport.user'
  | 'adminSupport.back'
  | 'hashtag.posts' | 'hashtag.postsSingular' | 'hashtag.noPostsTitle'
  | 'hashtag.noPostsSubtitle' | 'hashtag.back'
  | 'ban.title' | 'ban.description' | 'ban.reason' | 'ban.noReason'
  | 'ban.expiration' | 'ban.contactSupport' | 'ban.permanent'
  | 'mute.title' | 'mute.reason' | 'mute.expiration' | 'mute.contactSupport'
  | 'mute.continue' | 'mute.permanent'
  | 'avatar.title' | 'avatar.hint' | 'avatar.cancel' | 'avatar.save'
  | 'avatar.errProcess'
  | 'verified.title'
  | 'image.errFormat' | 'image.errSize'
  | 'community.title' | 'community.create' | 'community.createBtn' | 'community.displayName'
  | 'community.displayNamePlaceholder' | 'community.username' | 'community.usernamePlaceholder'
  | 'community.description' | 'community.descriptionPlaceholder' | 'community.createCommunity'
  | 'community.errUsernameLength' | 'community.errUsernameChars' | 'community.errUsernameTaken'
  | 'community.errDisplayNameRequired' | 'community.errCreate' | 'community.errGeneric'
  | 'community.usernameAvailable' | 'community.usernameTaken' | 'community.searchPlaceholder'
  | 'community.noResultsTitle' | 'community.noResultsSubtitle' | 'community.noCommunitiesTitle'
  | 'community.noCommunitiesSubtitle' | 'community.members' | 'community.memberCount'
  | 'community.join' | 'community.joined' | 'community.leave' | 'community.viewCommunities'
  | 'community.yourCommunities' | 'community.joinedCommunities' | 'community.discover'
  | 'community.created' | 'community.notFoundTitle' | 'community.notFoundSubtitle'
  | 'community.back' | 'community.posts' | 'community.noPostsTitle' | 'community.noPostsSubtitle'
  | 'community.about' | 'community.joinedDate' | 'community.postToCommunity' | 'community.post'
  | 'community.attachImage' | 'community.deletePost' | 'community.errCreatePost'
  | 'community.editCommunity' | 'community.settings' | 'community.manageMembers'
  | 'community.membersList' | 'community.role' | 'community.roleOwner' | 'community.roleAdmin'
  | 'community.roleModerator' | 'community.roleMember' | 'community.setRole' | 'community.kick'
  | 'community.kicked' | 'community.roleUpdated' | 'community.noMembers' | 'community.backToCommunity'
  | 'community.profileMedia' | 'community.banner' | 'community.changeBanner' | 'community.avatar'
  | 'community.clickChangeAvatar' | 'community.avatarHint' | 'community.communityInfo'
  | 'community.saveChanges' | 'community.saved' | 'community.errDisplayNameEmpty'
  | 'community.errUsernameFormat' | 'community.errUpdate' | 'community.owner'
  | 'community.deleteCommunity' | 'community.confirmDelete' | 'community.confirmDeleteBtn'
  | 'community.errDelete' | 'community.postBy' | 'community.verifiedBadge'
  | 'admin.verifyCommunity' | 'admin.unverifyCommunity' | 'admin.communitySection'
  | 'admin.communityUsername' | 'admin.communityPlaceholder'
  | 'admin.verificationBadges' | 'admin.verificationBadgeSection' | 'admin.searchUserBadge' | 'admin.badgeUserPlaceholder'
  | 'admin.currentBadge' | 'admin.noBadge' | 'admin.assignBadge' | 'admin.removeBadge' | 'admin.badgeOfficial'
  | 'admin.badgeContentCreator' | 'admin.badgeSponsor' | 'admin.badgeDev' | 'admin.badgeReason' | 'admin.badgeReasonPlaceholder'
  | 'admin.badgeUpdated' | 'admin.badgeRemoved' | 'admin.userNotFound'
  | 'admin.devBadgeSection' | 'admin.assignDevBadge' | 'admin.removeDevBadge'
  | 'admin.badgeMultiHint'
  | 'admin.testStats' | 'admin.testStatsHint' | 'admin.testStatsUser' | 'admin.testStatsUserPlaceholder'
  | 'admin.testStatsFollowers' | 'admin.testStatsMembers' | 'admin.testStatsIncrease' | 'admin.testStatsDecrease'
  | 'admin.testStatsRestore' | 'admin.testStatsCurrentOffset' | 'admin.testStatsNotFound'
  | 'admin.customBadges' | 'admin.customBadgesHint' | 'admin.customBadgeName' | 'admin.customBadgeTooltip'
  | 'admin.customBadgeIcon' | 'admin.customBadgeUpload' | 'admin.customBadgeCreate' | 'admin.customBadgeEdit'
  | 'admin.customBadgeDelete' | 'admin.customBadgeSave' | 'admin.customBadgeCreated' | 'admin.customBadgeUpdated'
  | 'admin.customBadgeDeleted' | 'admin.customBadgeAssign' | 'admin.customBadgeRemove' | 'admin.customBadgeAssignTo'
  | 'admin.customBadgeTargetType' | 'admin.customBadgeUser' | 'admin.customBadgeCommunity'
  | 'admin.customBadgeAssigned' | 'admin.customBadgeRemoved' | 'admin.customBadgeAlreadyHas'
  | 'admin.customBadgeNoBadges' | 'admin.customBadgeSearchUser'
  | 'admin.giveDev' | 'admin.removeDev'
  | 'admin.frameManager' | 'admin.frameManagerHint' | 'admin.frameName' | 'admin.frameStyle'
  | 'admin.framePrice' | 'admin.frameDescription' | 'admin.frameImage' | 'admin.frameUpload'
  | 'admin.frameCreate' | 'admin.frameEdit' | 'admin.frameDelete' | 'admin.frameSave'
  | 'admin.frameCreated' | 'admin.frameUpdated' | 'admin.frameDeleted' | 'admin.framePublish'
  | 'admin.frameUnpublish' | 'admin.framePublished' | 'admin.frameUnpublished' | 'admin.frameNoFrames'
  | 'admin.frameNamePlaceholder' | 'admin.frameStylePlaceholder' | 'admin.frameDescPlaceholder'
  | 'admin.framePricePlaceholder' | 'admin.frameConfirmDelete' | 'admin.frameImageHint'
  | 'admin.frameCreateNew'
  | 'admin.shopVisibility' | 'admin.shopVisibilityHint' | 'admin.shopPublished' | 'admin.shopHidden'
  | 'admin.shopPublishedDesc' | 'admin.shopHiddenDesc' | 'admin.shopTestMode' | 'admin.shopPublish'
  | 'admin.shopPublishedSuccess' | 'admin.shopHiddenSuccess'
  | 'shop.title' | 'shop.subtitle' | 'shop.owned' | 'shop.equip' | 'shop.equipped' | 'shop.unequip'
  | 'shop.purchase' | 'shop.purchased' | 'shop.preview' | 'shop.price' | 'shop.free'
  | 'shop.coins' | 'shop.insufficient' | 'shop.ownedFrames' | 'shop.availableFrames'
  | 'shop.noOwnedFrames' | 'shop.purchaseConfirm' | 'shop.equipSuccess' | 'shop.unequipSuccess'
  | 'shop.frameGold' | 'shop.frameSilver' | 'shop.frameNeon' | 'shop.frameGoldPro'
  | 'shop.frameSilverPro' | 'shop.frameNeonPro'
  | 'verified.official' | 'verified.contentCreator' | 'verified.sponsor' | 'verified.dev'
  | 'nav.messages' | 'nav.feels' | 'nav.videos'
  | 'chat.title' | 'chat.back' | 'chat.you' | 'chat.placeholder' | 'chat.emptyMessages'
  | 'chat.emptyMessagesHint' | 'chat.noConversations' | 'chat.noConversationsHint'
  | 'chat.newConversation' | 'chat.cannotMessage'
  | 'chat.reply' | 'chat.replyingTo' | 'chat.cancelReply' | 'chat.photo' | 'chat.photoError'
  | 'chat.uploading' | 'chat.viewPhoto' | 'chat.reactions' | 'chat.addReaction'
  | 'chat.voice' | 'chat.voiceError' | 'chat.voiceRecording' | 'chat.voiceSend' | 'chat.voiceCancel'
  | 'chat.voicePermissionDenied' | 'chat.voiceNotSupported' | 'chat.voicePreview'
  | 'chat.online' | 'chat.blockUser' | 'chat.blockConfirm' | 'chat.blockConfirmDesc' | 'chat.blocked'
  | 'chat.blockedDesc' | 'chat.unblock' | 'chat.unblockDesc' | 'chat.deleteChat'
  | 'chat.deleteChatConfirm' | 'chat.deleteChatDesc' | 'chat.cancel' | 'chat.delete'
  | 'chat.blockError' | 'chat.deleteError' | 'chat.accountNotFound'
  | 'call.incoming' | 'call.ringing' | 'call.connected' | 'call.ended'
  | 'call.accept' | 'call.decline' | 'call.hangup' | 'call.mute' | 'call.micDenied'
  | 'call.cameraDenied' | 'call.micSwitchFailed' | 'call.groupCall' | 'call.noFriends'
  | 'feels.add' | 'feels.addTitle' | 'feels.addFirst' | 'feels.chooseVideo' | 'feels.chooseVideoHint'
  | 'feels.captionPlaceholder' | 'feels.publish' | 'feels.cancel' | 'feels.errFormat' | 'feels.errTooLong'
  | 'feels.errNotVertical' | 'feels.errUpload' | 'feels.emptyTitle' | 'feels.emptySubtitle'
  | 'feels.comments' | 'feels.noComments' | 'feels.commentPlaceholder' | 'feels.send'
  | 'feels.deleteConfirm' | 'feels.you' | 'feels.signInRequired'
  | 'videos.title' | 'videos.subtitle' | 'videos.add' | 'videos.addTitle' | 'videos.addFirst'
  | 'videos.chooseVideo' | 'videos.chooseVideoHint' | 'videos.titlePlaceholder' | 'videos.descPlaceholder'
  | 'videos.publish' | 'videos.cancel' | 'videos.errFormat' | 'videos.errUpload'
  | 'videos.emptyTitle' | 'videos.emptySubtitle' | 'videos.comments' | 'videos.noComments'
  | 'videos.commentPlaceholder' | 'videos.send' | 'videos.deleteConfirm' | 'videos.untitled' | 'videos.views'
  | 'chat.friends' | 'chat.friendsHint'
  | 'settings.blockedUsers' | 'settings.blockedUsersHint' | 'settings.noBlockedUsers'
  | 'settings.unblock' | 'profile.accountNotFound'
  | 'story.addStory' | 'story.photo' | 'story.video' | 'story.text' | 'story.publish'
  | 'story.cancel' | 'story.delete' | 'story.bgColor' | 'story.writeText' | 'story.uploading'
  | 'story.uploadError' | 'story.deleted' | 'story.ago' | 'story.viewStory'
  | 'story.allCaughtUp'
  | 'profile.privateTitle' | 'profile.privateSubtitle'
  | 'profile.liked' | 'profile.likedHidden' | 'profile.reposts' | 'profile.repostsHidden'
  | 'profile.noLikedTitle' | 'profile.noLikedSubtitle' | 'profile.noRepostsTitle' | 'profile.noRepostsSubtitle'
  | 'profile.likesHiddenTitle' | 'profile.likesHiddenSubtitle' | 'profile.repostsHiddenTitle' | 'profile.repostsHiddenSubtitle'
  | 'settings.privacy' | 'settings.privateProfile' | 'settings.privateProfileHint'
  | 'settings.whoCanMessageMe' | 'settings.whoCanMessageHint'
  | 'settings.dmAll' | 'settings.dmFriends' | 'settings.dmSelected' | 'settings.dmNobody'
  | 'settings.privacySaved' | 'settings.selectFriends' | 'settings.selectFriendsHint'
  | 'settings.noFriends' | 'settings.cancel' | 'settings.save'
  | 'share.title' | 'share.noFriends' | 'share.postUnavailable'
  | 'followers.title' | 'followers.empty' | 'followers.emptyHint'
  | 'following.title' | 'following.empty' | 'following.emptyHint'
  | 'following.privateTitle' | 'following.privateSubtitle'
  | 'settings.whoCanSeeFollowing' | 'settings.whoCanSeeFollowingHint'
  | 'settings.followingVisAll' | 'settings.followingVisFriends' | 'settings.followingVisMe'
  | 'settings.whoCanSeeLikes' | 'settings.whoCanSeeLikesHint'
  | 'settings.whoCanSeeReposts' | 'settings.whoCanSeeRepostsHint'
  | 'settings.visAll' | 'settings.visFriends' | 'settings.visSelected' | 'settings.visNobody'
  | 'settings.chooseSelectedUsers'
  | 'community.private' | 'community.requestSent' | 'community.requestSentHint' | 'community.privateLocked'
  | 'community.chat' | 'community.chatEmpty' | 'community.chatPlaceholder' | 'community.chatDisabled'
  | 'community.requests' | 'community.requestsTitle' | 'community.requestsNoAccess'
  | 'community.searchRequests' | 'community.approve' | 'community.reject' | 'community.approveAll'
  | 'community.noRequests' | 'community.privacyAndChat' | 'community.privateCommunity'
  | 'community.privateCommunityHint' | 'community.memberMessaging' | 'community.memberMessagingHint'
  | 'community.moderation' | 'community.chatBans' | 'community.banFromChat' | 'community.noMembersToBan'
  | 'community.ban' | 'community.unban' | 'community.activeBans' | 'community.until' | 'community.permanent'
  | 'community.banUserTitle' | 'community.banReason' | 'community.banReasonPlaceholder'
  | 'community.banDuration' | 'community.banPermanent' | 'community.minutes' | 'community.hour'
  | 'community.hours' | 'community.errBanFailed' | 'community.errUnbanFailed'
  | 'feed.recordVoice' | 'feed.voiceAdded' | 'feed.removeVoice' | 'feed.voiceRecording'
  | 'feed.attachVideo' | 'feed.errVideoFormat' | 'feed.errVideoSize'
  | 'feed.voicePermissionDenied' | 'feed.voiceNotSupported' | 'feed.voiceError' | 'feed.voicePreview'
  | 'post.voiceComment' | 'post.addVoiceComment' | 'post.removeVoiceComment'
  | 'settings.personalInfo' | 'settings.relationshipStatus' | 'settings.age' | 'settings.city'
  | 'settings.hobbies' | 'settings.hobbiesPlaceholder' | 'settings.agePlaceholder'
  | 'settings.cityPlaceholder' | 'settings.personalInfoSaved' | 'settings.personalInfoError'
  | 'settings.ageError' | 'settings.clearStatus' | 'settings.relationshipPlaceholder'
  | 'profile.personalInfo' | 'profile.relationshipStatus' | 'profile.age' | 'profile.city'
  | 'profile.hobbies';

type Translations = Record<TKey, string>;

// ============================================================
// English
// ============================================================

const en: Translations = {
  'auth.welcomeLogin': 'Welcome back. Sign in to continue.',
  'auth.welcomeRegister': 'Create your account and join FeeChat.',
  'auth.signIn': 'Sign In',
  'auth.signUp': 'Sign Up',
  'auth.createAccount': 'Create Account',
  'auth.username': 'Username',
  'auth.displayName': 'Display Name',
  'auth.password': 'Password',
  'auth.noAccount': "Don't have an account? ",
  'auth.haveAccount': 'Already have an account? ',
  'auth.signInBtn': 'Sign In',
  'auth.signUpLink': 'Sign up',
  'auth.signInLink': 'Sign in',
  'auth.errUsernameLength': 'Username must be between 3 and 20 characters.',
  'auth.errUsernameChars': 'Username can only contain letters, numbers, and underscores.',
  'auth.errDisplayNameRequired': 'Display name is required.',
  'auth.errPasswordLength': 'Password must be at least 6 characters.',
  'auth.errUsernameTaken': 'This username is already taken.',
  'auth.errEnterCredentials': 'Please enter your username and password.',
  'auth.errRegistrationFailed': 'Registration failed.',
  'auth.errLoginFailed': 'Login failed.',
  'auth.errNetwork': 'Network error. Please try again.',
  'auth.usernamePlaceholder': 'your_unique_handle',
  'auth.handlePlaceholder': 'your_handle',
  'auth.namePlaceholder': 'Your Name',
  'auth.passwordPlaceholder': '••••••••',

  'nav.home': 'Home',
  'nav.search': 'Search',
  'nav.notifications': 'Notifications',
  'nav.support': 'Support',
  'nav.profile': 'Profile',
  'nav.settings': 'Settings',
  'nav.adminPanel': 'Admin Panel',
  'nav.signOut': 'Sign Out',
  'nav.messages': 'Messages',
  'nav.feels': 'Feels',
  'nav.videos': 'Videos',

  'feed.home': 'Home',
  'feed.forYou': 'For You',
  'feed.following': 'Following',
  'feed.loadMore': 'Load more',
  'feed.noFollowingTitle': 'No posts from people you follow',
  'feed.noFollowingSubtitle': 'Follow some people to see their posts here, or switch to the For You feed.',
  'feed.noPostsTitle': 'No posts yet',
  'feed.noPostsSubtitle': 'Be the first to share something on FeeChat.',
  'feed.composerPlaceholder': "What's on your mind?",
  'feed.composerMuted': 'You are muted and cannot create posts.',
  'feed.post': 'Post',
  'feed.attachImage': 'Attach image',
  'feed.errCreatePost': 'Failed to create post. Please try again.',
  'feed.errGeneric': 'Something went wrong. Please try again.',
  'feed.charCount': '{count}/500',

  'post.delete': 'Delete',
  'post.like': 'like',
  'post.likes': 'likes',
  'post.comment': 'comment',
  'post.comments': 'comments',
  'post.notFoundTitle': 'Post not found',
  'post.notFoundSubtitle': 'This post may have been deleted.',
  'post.goHome': 'Go Home',
  'post.commentsHeading': 'Comments',
  'post.noCommentsTitle': 'No comments yet',
  'post.noCommentsSubtitle': 'Be the first to comment.',
  'post.writeComment': 'Write a comment...',
  'post.commentBtn': 'Comment',
  'post.reply': 'Reply',
  'post.replyTo': 'Reply to {name}...',
  'post.cancel': 'Cancel',
  'post.back': 'Back',
  'post.hide': 'Hide post',
  'post.unhide': 'Unhide post',
  'post.hiddenBadge': 'Hidden',
  'feed.attachVideo': 'Attach video',
  'feed.errVideoFormat': 'Only MP4, WebM, and MOV videos are supported.',
  'feed.errVideoSize': 'Video must be smaller than 100MB.',

  'profile.editProfile': 'Edit Profile',
  'profile.following': 'Following',
  'profile.follow': 'Follow',
  'profile.followers': 'Followers',
  'profile.posts': 'Posts',
  'profile.yourPosts': 'Your Posts',
  'profile.postsLabel': 'Posts',
  'profile.joined': 'Joined {date}',
  'profile.notFoundTitle': 'User not found',
  'profile.notFoundSubtitle': "@{username} doesn't exist on FeeChat.",
  'profile.noPostsTitle': 'No posts yet',
  'profile.noPostsYourSubtitle': "You haven't posted anything yet.",
  'profile.noPostsSubtitle': "This user hasn't posted anything yet.",
  'profile.back': 'Back',
  'profile.liked': 'Liked',
  'profile.reposts': 'Reposts',
  'profile.likedHidden': 'Liked',
  'profile.repostsHidden': 'Reposts',
  'profile.noLikedTitle': 'No liked posts yet',
  'profile.noLikedSubtitle': "Posts this user likes will appear here.",
  'profile.noRepostsTitle': 'No reposts yet',
  'profile.noRepostsSubtitle': "Posts this user reposts will appear here.",
  'profile.likesHiddenTitle': 'Liked posts are hidden',
  'profile.likesHiddenSubtitle': 'This user has hidden their liked posts.',
  'profile.repostsHiddenTitle': 'Reposts are hidden',
  'profile.repostsHiddenSubtitle': 'This user has hidden their reposts.',

  'search.title': 'Search',
  'search.placeholder': 'Search for people...',
  'search.searchPeople': 'Search for people',
  'search.searchPeopleSubtitle': 'Find users by their username or display name.',
  'search.noResultsTitle': 'No results found',
  'search.noResultsSubtitle': 'No users match "{query}".',

  'notifications.title': 'Notifications',
  'notifications.markAllRead': 'Mark all as read',
  'notifications.noTitle': 'No notifications yet',
  'notifications.noSubtitle': "When someone interacts with you, you'll see it here.",
  'notifications.back': 'Back',
  'notifications.like': 'liked your post!',
  'notifications.comment': 'commented on your post!',
  'notifications.reply': 'replied to your comment!',
  'notifications.follow': 'followed you!',
  'notifications.supportReply': 'replied to you!',
  'notifications.support': 'Support',
  'notifications.supportReplyFull': 'Support replied to you!',
  'notifications.someone': 'Someone',

  'support.title': 'Support',
  'support.support': 'Support',
  'support.you': 'You',
  'support.placeholder': 'Message...',
  'support.emptyMsg1': 'Write to us if you have any questions or problems.',
  'support.emptyMsg2': 'We will reply as soon as possible.',
  'support.back': 'Back',

  'settings.title': 'Settings',
  'settings.backToProfile': 'Back to Profile',
  'settings.profileMedia': 'Profile Media',
  'settings.banner': 'Banner',
  'settings.changeBanner': 'Change Banner',
  'settings.avatar': 'Avatar',
  'settings.clickChangeAvatar': 'Click to change avatar',
  'settings.avatarHint': 'PNG, JPG, JPEG, WebP — auto-cropped to square',
  'settings.profileInfo': 'Profile Information',
  'settings.displayName': 'Display Name',
  'settings.username': 'Username',
  'settings.usernameAvailable': 'Username is available',
  'settings.usernameTaken': 'This username is already taken.',
  'settings.usernameHint': 'Changing your username frees up the old one for others.',
  'settings.bio': 'Bio',
  'settings.bioPlaceholder': 'Tell people about yourself...',
  'settings.saveChanges': 'Save Changes',
  'settings.saved': 'Saved',
  'settings.errDisplayNameEmpty': 'Display name cannot be empty.',
  'settings.errUsernameFormat': 'Username must be 3-20 characters, letters/numbers/underscores only.',
  'settings.errUsernameTaken': 'This username is already taken.',
  'settings.errUploadAvatar': 'Failed to upload avatar.',
  'settings.errProcessImage': 'Failed to process image.',
  'settings.errUploadBanner': 'Failed to upload banner.',
  'settings.changePassword': 'Change Password',
  'settings.newPassword': 'New Password',
  'settings.updatePassword': 'Update Password',
  'settings.passwordUpdated': 'Password updated',
  'settings.errPasswordLength': 'Password must be at least 6 characters.',
  'settings.errUpdatePassword': 'Failed to update password.',
  'settings.account': 'Account',
  'settings.memberSince': 'Member since {date}',
  'settings.signOut': 'Sign Out',
  'settings.appLanguage': 'App Language',
  'settings.language': 'Language',
  'settings.languageEnglish': 'English',
  'settings.languageRussian': 'Русский',
  'settings.languageDescription': 'Choose the language for the FeeChat interface.',

  'admin.ownerPanel': 'Owner Panel',
  'admin.moderatorPanel': 'Moderator Panel',
  'admin.accessDenied': 'Access Denied',
  'admin.noPermission': 'You do not have permission to view this page.',
  'admin.username': 'Username',
  'admin.usernamePlaceholder': 'target_username',
  'admin.tools': 'Tools',
  'admin.support': 'Support',
  'admin.people': 'People',
  'admin.ownerActions': 'Owner Actions',
  'admin.moderation': 'Moderation',
  'admin.actions': 'Actions',
  'admin.ownerNote': 'As the owner, you have full access to all admin and moderation features.',
  'admin.verify': 'Verify',
  'admin.unverify': 'Remove Verification',
  'admin.giveMod': 'Grant Admin Panel',
  'admin.removeMod': 'Revoke Admin Panel',
  'admin.banUser': 'Ban User',
  'admin.unbanUser': 'Unban User',
  'admin.muteUser': 'Mute User',
  'admin.unmuteUser': 'Unmute User',
  'admin.reasonDialogTitle': 'Enter the reason for the action',
  'admin.reasonLabel': 'Reason',
  'admin.reasonBan': 'ban',
  'admin.reasonMute': 'mute',
  'admin.reasonPlaceholder': 'Describe the reason...',
  'admin.expirationLabel': 'Expiration (optional)',
  'admin.expirationHint': 'Leave empty for a permanent {action}.',
  'admin.expirationBan': 'ban',
  'admin.expirationMute': 'mute',
  'admin.cancel': 'Cancel',
  'admin.banBtn': 'Ban',
  'admin.muteBtn': 'Mute',
  'admin.actionCompleted': 'Action completed.',
  'admin.actionFailed': 'Action failed.',
  'admin.networkError': 'Network error. Please try again.',
  'admin.back': 'Back',

  'adminPeople.title': 'People',
  'adminPeople.totalAccounts': 'Total Accounts',
  'adminPeople.onlineAccounts': 'Online Accounts',
  'adminPeople.totalPosts': 'Total Posts',
  'adminPeople.statsNote': 'Statistics update automatically every 30 seconds.',
  'adminPeople.back': 'Back',
  'adminPeople.accessDenied': 'Access Denied',
  'adminPeople.noPermission': 'You do not have permission to view this page.',

  'adminSupport.title': 'Support Chats',
  'adminSupport.exitSupport': 'Exit Support Account',
  'adminSupport.searchChats': 'Search chats...',
  'adminSupport.noChats': 'No chats found.',
  'adminSupport.noMessages': 'No messages yet.',
  'adminSupport.replyAsSupport': 'Reply as support...',
  'adminSupport.selectChat': 'Select a chat',
  'adminSupport.selectChatSubtitle': 'Choose a conversation from the list to view messages.',
  'adminSupport.user': 'User',
  'adminSupport.back': 'Back',

  'hashtag.posts': 'posts',
  'hashtag.postsSingular': 'post',
  'hashtag.noPostsTitle': 'No posts with this hashtag',
  'hashtag.noPostsSubtitle': 'Nobody has posted with #{tag} yet.',
  'hashtag.back': 'Back',

  'ban.title': 'YOU ARE BANNED!',
  'ban.description': 'Your account has been banned.',
  'ban.reason': 'Reason:',
  'ban.noReason': 'No reason provided',
  'ban.expiration': 'Ban duration:',
  'ban.contactSupport': 'Contact Support',
  'ban.permanent': 'Permanent',

  'mute.title': 'You are muted',
  'mute.reason': 'Reason',
  'mute.expiration': 'Duration',
  'mute.contactSupport': 'Contact Support',
  'mute.continue': 'Continue',
  'mute.permanent': 'Permanent',

  'avatar.title': 'Edit Avatar',
  'avatar.hint': 'Drag to reposition, use buttons to zoom.',
  'avatar.cancel': 'Cancel',
  'avatar.save': 'Save',
  'avatar.errProcess': 'Failed to process image. Please try again.',

  'verified.title': 'Verified account',

  'image.errFormat': 'Only PNG, JPG, JPEG, and WebP formats are supported.',
  'image.errSize': 'Image must be smaller than 10MB.',

  'community.title': 'Communities',
  'community.create': 'Create Community',
  'community.createBtn': 'Create',
  'community.displayName': 'Community Name',
  'community.displayNamePlaceholder': 'My Awesome Community',
  'community.username': 'Community Username',
  'community.usernamePlaceholder': 'awesome_community',
  'community.description': 'Description',
  'community.descriptionPlaceholder': 'Tell people what this community is about...',
  'community.createCommunity': 'Create a new community',
  'community.errUsernameLength': 'Username must be between 3 and 20 characters.',
  'community.errUsernameChars': 'Username can only contain letters, numbers, and underscores.',
  'community.errUsernameTaken': 'This community username is already taken.',
  'community.errDisplayNameRequired': 'Community name is required.',
  'community.errCreate': 'Failed to create community. Please try again.',
  'community.errGeneric': 'Something went wrong. Please try again.',
  'community.usernameAvailable': 'Username is available',
  'community.usernameTaken': 'This username is already taken.',
  'community.searchPlaceholder': 'Search communities...',
  'community.noResultsTitle': 'No communities found',
  'community.noResultsSubtitle': 'No communities match "{query}".',
  'community.noCommunitiesTitle': 'No communities yet',
  'community.noCommunitiesSubtitle': 'Create the first community on FeeChat!',
  'community.members': 'Members',
  'community.memberCount': 'members',
  'community.join': 'Join',
  'community.joined': 'Joined',
  'community.leave': 'Leave',
  'community.viewCommunities': 'View Communities',
  'community.yourCommunities': 'Your Communities',
  'community.joinedCommunities': 'Joined Communities',
  'community.discover': 'Discover',
  'community.created': 'Community created successfully!',
  'community.notFoundTitle': 'Community not found',
  'community.notFoundSubtitle': "Community @{username} doesn't exist on FeeChat.",
  'community.back': 'Back',
  'community.posts': 'Posts',
  'community.noPostsTitle': 'No posts yet',
  'community.noPostsSubtitle': 'Be the first to post in this community.',
  'community.about': 'About',
  'community.joinedDate': 'Created {date}',
  'community.postToCommunity': 'Post to community...',
  'community.post': 'Post',
  'community.attachImage': 'Attach image',
  'community.deletePost': 'Delete',
  'community.private': 'Private',
  'community.requestSent': 'Request sent',
  'community.requestSentHint': 'Your membership request has been sent. You will get access once an administrator approves it.',
  'community.privateLocked': 'This is a private community. Send a request to join and gain access.',
  'community.chat': 'Chat',
  'community.chatEmpty': 'No messages yet. Start the conversation!',
  'community.chatPlaceholder': 'Write a message...',
  'community.chatDisabled': 'Only staff can send messages right now',
  'community.requests': 'Requests',
  'community.requestsTitle': 'Membership Requests',
  'community.requestsNoAccess': 'You do not have permission to view requests.',
  'community.searchRequests': 'Search by username...',
  'community.approve': 'Approve',
  'community.reject': 'Reject',
  'community.approveAll': 'Approve all',
  'community.noRequests': 'No pending requests.',
  'community.privacyAndChat': 'Privacy & Chat',
  'community.privateCommunity': 'Private community',
  'community.privateCommunityHint': 'When enabled, users must send a request to join. Non-members cannot view posts or chat.',
  'community.memberMessaging': 'Member messaging',
  'community.memberMessagingHint': 'When disabled, only community staff can send chat messages.',
  'community.moderation': 'Moderation',
  'community.chatBans': 'Chat Bans',
  'community.banFromChat': 'Ban a member from sending chat messages:',
  'community.noMembersToBan': 'No members to moderate.',
  'community.ban': 'Ban',
  'community.unban': 'Unban',
  'community.activeBans': 'Active Bans',
  'community.until': 'until',
  'community.permanent': 'Permanent',
  'community.banUserTitle': 'Ban from chat',
  'community.banReason': 'Reason',
  'community.banReasonPlaceholder': 'Describe the reason...',
  'community.banDuration': 'Duration',
  'community.banPermanent': 'Permanent',
  'community.minutes': 'minutes',
  'community.hour': 'hour',
  'community.hours': 'hours',
  'community.errBanFailed': 'Failed to ban user from chat.',
  'community.errUnbanFailed': 'Failed to unban user.',
  'community.errCreatePost': 'Failed to create post. Please try again.',
  'community.editCommunity': 'Edit Community',
  'community.settings': 'Community Settings',
  'community.manageMembers': 'Manage Members',
  'community.membersList': 'Members',
  'community.role': 'Role',
  'community.roleOwner': 'Owner',
  'community.roleAdmin': 'Admin',
  'community.roleModerator': 'Moderator',
  'community.roleMember': 'Member',
  'community.setRole': 'Set Role',
  'community.kick': 'Remove',
  'community.kicked': 'Member removed.',
  'community.roleUpdated': 'Role updated.',
  'community.noMembers': 'No members yet.',
  'community.backToCommunity': 'Back to Community',
  'community.profileMedia': 'Profile Media',
  'community.banner': 'Banner',
  'community.changeBanner': 'Change Banner',
  'community.avatar': 'Avatar',
  'community.clickChangeAvatar': 'Click to change avatar',
  'community.avatarHint': 'PNG, JPG, JPEG, WebP — auto-cropped to square',
  'community.communityInfo': 'Community Information',
  'community.saveChanges': 'Save Changes',
  'community.saved': 'Saved',
  'community.errDisplayNameEmpty': 'Community name cannot be empty.',
  'community.errUsernameFormat': 'Username must be 3-20 characters, letters/numbers/underscores only.',
  'community.errUpdate': 'Failed to update community.',
  'community.owner': 'Owner',
  'community.deleteCommunity': 'Delete Community',
  'community.confirmDelete': 'Are you sure you want to delete this community? This cannot be undone.',
  'community.confirmDeleteBtn': 'Delete',
  'community.errDelete': 'Failed to delete community.',
  'community.postBy': 'by {name}',
  'community.verifiedBadge': 'Verified Community',
  'admin.verifyCommunity': 'Verify Community',
  'admin.unverifyCommunity': 'Remove Verification',
  'admin.communitySection': 'Community Verification',
  'admin.communityUsername': 'Community Username',
  'admin.communityPlaceholder': 'community_username',
  'admin.verificationBadges': 'Verification Badges',
  'admin.verificationBadgeSection': 'Verification Badges',
  'admin.searchUserBadge': 'Search for a user by username',
  'admin.badgeUserPlaceholder': 'target_username',
  'admin.currentBadge': 'Current badge',
  'admin.noBadge': 'No badge',
  'admin.assignBadge': 'Assign Badge',
  'admin.removeBadge': 'Remove Badge',
  'admin.badgeOfficial': 'Official Account',
  'admin.badgeContentCreator': 'Content Creator',
  'admin.badgeSponsor': 'Sponsor',
  'admin.badgeDev': 'DEV (Developer)',
  'admin.badgeReason': 'Reason (optional)',
  'admin.badgeReasonPlaceholder': 'Why is this badge being assigned?',
  'admin.badgeUpdated': 'Verification badge updated.',
  'admin.badgeRemoved': 'Verification badge removed.',
  'admin.userNotFound': 'User not found.',
  'admin.badgeMultiHint': 'A user can have multiple badges at the same time. Toggle each badge on or off independently.',
  'admin.testStats': 'Test Statistics',
  'admin.testStatsHint': 'Adjust follower and member counts for testing. Use Restore to reset to the real value at any time.',
  'admin.testStatsUser': 'Username',
  'admin.testStatsUserPlaceholder': 'target_username',
  'admin.testStatsFollowers': 'Followers',
  'admin.testStatsMembers': 'Community Members',
  'admin.testStatsIncrease': 'Increase',
  'admin.testStatsDecrease': 'Decrease',
  'admin.testStatsRestore': 'Restore',
  'admin.testStatsCurrentOffset': 'Current offset: {count}',
  'admin.testStatsNotFound': 'User or community not found.',
  'admin.customBadges': 'Custom Badges',
  'admin.customBadgesHint': 'Create custom badges with your own icon, name, and tooltip. Assign them to any user or community.',
  'admin.customBadgeName': 'Badge Name',
  'admin.customBadgeTooltip': 'Tooltip (shown on hover)',
  'admin.customBadgeIcon': 'Badge Icon',
  'admin.customBadgeUpload': 'Upload Icon',
  'admin.customBadgeCreate': 'Create Badge',
  'admin.customBadgeEdit': 'Edit',
  'admin.customBadgeDelete': 'Delete',
  'admin.customBadgeSave': 'Save',
  'admin.customBadgeCreated': 'Custom badge created.',
  'admin.customBadgeUpdated': 'Custom badge updated.',
  'admin.customBadgeDeleted': 'Custom badge deleted.',
  'admin.customBadgeAssign': 'Assign to',
  'admin.customBadgeRemove': 'Remove from',
  'admin.customBadgeAssignTo': 'Assign Badge',
  'admin.customBadgeTargetType': 'Target',
  'admin.customBadgeUser': 'User',
  'admin.customBadgeCommunity': 'Community',
  'admin.customBadgeAssigned': 'Custom badge assigned.',
  'admin.customBadgeRemoved': 'Custom badge removed.',
  'admin.customBadgeAlreadyHas': 'This target already has this badge.',
  'admin.customBadgeNoBadges': 'No custom badges yet. Create one above.',
  'admin.customBadgeSearchUser': 'Username',
  'admin.giveDev': 'Grant Developer Panel',
  'admin.removeDev': 'Revoke Developer Panel',
  'admin.frameManager': 'Avatar Frame Manager',
  'admin.frameManagerHint': 'Create, edit, publish, and remove avatar frames for the Frame Shop.',
  'admin.frameCreateNew': 'Create New Frame',
  'admin.shopVisibility': 'Frame Shop Visibility',
  'admin.shopVisibilityHint': 'Control whether the Avatar Frame Shop is visible to all users or hidden for testing.',
  'admin.shopPublished': 'Published',
  'admin.shopHidden': 'Hidden (Test Mode)',
  'admin.shopPublishedDesc': 'The shop is visible to all users.',
  'admin.shopHiddenDesc': 'The shop is hidden. Only you (the owner) can access it for testing.',
  'admin.shopTestMode': 'Test Mode',
  'admin.shopPublish': 'Publish Shop',
  'admin.shopPublishedSuccess': 'The Frame Shop is now visible to all users.',
  'admin.shopHiddenSuccess': 'The Frame Shop is now hidden. Only you can access it.',
  'admin.frameName': 'Frame Name',
  'admin.frameNamePlaceholder': 'Gold Pro',
  'admin.frameStyle': 'Style Key',
  'admin.frameStylePlaceholder': 'gold2',
  'admin.framePrice': 'Price (coins)',
  'admin.framePricePlaceholder': '500',
  'admin.frameDescription': 'Description',
  'admin.frameDescPlaceholder': 'A luxurious golden frame...',
  'admin.frameImage': 'Frame Image',
  'admin.frameImageHint': 'Optional. Upload a PNG with transparent background for a custom frame overlay.',
  'admin.frameUpload': 'Upload Image',
  'admin.frameCreate': 'Create Frame',
  'admin.frameEdit': 'Edit',
  'admin.frameDelete': 'Delete',
  'admin.frameSave': 'Save Changes',
  'admin.frameCreated': 'Frame created successfully.',
  'admin.frameUpdated': 'Frame updated successfully.',
  'admin.frameDeleted': 'Frame deleted successfully.',
  'admin.framePublish': 'Publish',
  'admin.frameUnpublish': 'Unpublish',
  'admin.framePublished': 'Frame is now live in the shop.',
  'admin.frameUnpublished': 'Frame removed from the shop.',
  'admin.frameNoFrames': 'No frames yet. Create one above.',
  'admin.frameConfirmDelete': 'Are you sure you want to delete this frame? Users who own it will lose it.',
  'shop.title': 'Avatar Frame Shop',
  'shop.subtitle': 'Browse and purchase avatar frames to customize your profile.',
  'shop.owned': 'Owned',
  'shop.equip': 'Equip',
  'shop.equipped': 'Equipped',
  'shop.unequip': 'Unequip',
  'shop.purchase': 'Purchase',
  'shop.purchased': 'Purchased!',
  'shop.preview': 'Preview',
  'shop.price': 'Price',
  'shop.free': 'Free',
  'shop.coins': 'coins',
  'shop.insufficient': 'Not enough coins to purchase this frame.',
  'shop.ownedFrames': 'Your Frames',
  'shop.availableFrames': 'Available Frames',
  'shop.noOwnedFrames': 'You don\'t own any frames yet. Browse and purchase one below.',
  'shop.purchaseConfirm': 'Purchase this frame for {price} coins?',
  'shop.equipSuccess': 'Frame equipped successfully.',
  'shop.unequipSuccess': 'Frame removed.',
  'shop.frameGold': 'Gold',
  'shop.frameSilver': 'Silver',
  'shop.frameNeon': 'Neon',
  'shop.frameGoldPro': 'Gold Pro',
  'shop.frameSilverPro': 'Silver Pro',
  'shop.frameNeonPro': 'Neon Pro',
  'admin.devBadgeSection': 'DEV Badge',
  'admin.assignDevBadge': 'Assign DEV Badge',
  'admin.removeDevBadge': 'Remove DEV Badge',
  'verified.official': 'Official Account',
  'verified.contentCreator': 'Content Creator',
  'verified.sponsor': 'Sponsor',
  'verified.dev': 'Developer',

  'chat.title': 'Messages',
  'chat.back': 'Back',
  'chat.you': 'You',
  'chat.placeholder': 'Write a message...',
  'chat.emptyMessages': 'No messages yet',
  'chat.emptyMessagesHint': 'Send the first message to start the conversation.',
  'chat.noConversations': 'No conversations yet',
  'chat.noConversationsHint': 'Open someone\'s profile and tap the message button to start chatting.',
  'chat.newConversation': 'New conversation',
  'chat.cannotMessage': 'This user does not accept new conversations.',
  'chat.reply': 'Reply',
  'chat.replyingTo': 'Replying to',
  'chat.cancelReply': 'Cancel',
  'chat.photo': 'Photo',
  'chat.photoError': 'Failed to upload photo. Please try again.',
  'chat.uploading': 'Uploading...',
  'chat.viewPhoto': 'View photo',
  'chat.reactions': 'Reactions',
  'chat.addReaction': 'Add reaction',
  'chat.voice': 'Voice message',
  'chat.voiceError': 'Failed to send voice message.',
  'chat.voiceRecording': 'Recording...',
  'chat.voiceSend': 'Send',
  'chat.voiceCancel': 'Cancel',
  'chat.voicePermissionDenied': 'Microphone access denied. Please allow microphone access in your browser settings.',
  'chat.voiceNotSupported': 'Voice messages are not supported in this browser.',
  'chat.voicePreview': 'Preview',
  'chat.online': 'Online',
  'chat.blockUser': 'Block user',
  'chat.blockConfirm': 'Block {name}?',
  'chat.blockConfirmDesc': 'They will not be able to send you messages, see your profile, or interact with your posts. You will not receive new messages from them.',
  'chat.blocked': 'This user is blocked',
  'chat.blockedDesc': 'You have blocked this user. Unblock them to resume communication.',
  'chat.unblock': 'Unblock',
  'chat.unblockDesc': 'Unblock {name} to allow messaging and interactions again.',
  'chat.deleteChat': 'Delete chat',
  'chat.deleteChatConfirm': 'Delete this conversation?',
  'chat.deleteChatDesc': 'The conversation will be removed from your chat list. The other participant will keep their copy. New messages will still be delivered.',
  'chat.cancel': 'Cancel',
  'chat.delete': 'Delete',
  'chat.blockError': 'Failed to block user. Please try again.',
  'call.incoming': 'Incoming call',
  'call.ringing': 'Ringing...',
  'call.connected': 'Connected',
  'call.ended': 'Call ended',
  'call.accept': 'Accept',
  'call.decline': 'Decline',
  'call.hangup': 'Hang up',
  'call.mute': 'Mute',
  'call.micDenied': 'Microphone access denied.',
  'call.cameraDenied': 'Camera access denied.',
  'call.micSwitchFailed': 'Could not switch microphone.',
  'call.groupCall': 'Group call — {count} participants',
  'call.noFriends': 'No friends to invite yet.',
  'feels.add': 'Add',
  'feels.addTitle': 'New Feel',
  'feels.addFirst': 'Add your first Feel',
  'feels.chooseVideo': 'Choose a video',
  'feels.chooseVideoHint': 'Up to 3 minutes, vertical (9:16)',
  'feels.captionPlaceholder': 'Add a caption...',
  'feels.publish': 'Publish',
  'feels.cancel': 'Cancel',
  'feels.errFormat': 'Only video files are supported.',
  'feels.errTooLong': 'Feels must be {max} or shorter.',
  'feels.errNotVertical': 'Feels must be vertical (9:16). Horizontal videos are not supported.',
  'feels.errUpload': 'Failed to upload. Please try again.',
  'feels.emptyTitle': 'No Feels yet',
  'feels.emptySubtitle': 'Short vertical videos from the community will appear here.',
  'feels.comments': 'Comments',
  'feels.noComments': 'No comments yet',
  'feels.commentPlaceholder': 'Add a comment...',
  'feels.send': 'Send',
  'feels.deleteConfirm': 'Delete this Feel?',
  'feels.you': 'You',
  'feels.signInRequired': 'Sign in to upload.',
  'videos.title': 'Videos',
  'videos.subtitle': 'Long-form videos — no length or size limits.',
  'videos.add': 'Upload',
  'videos.addTitle': 'Upload Video',
  'videos.addFirst': 'Upload your first video',
  'videos.chooseVideo': 'Choose a video',
  'videos.chooseVideoHint': 'Any length, any size',
  'videos.titlePlaceholder': 'Title',
  'videos.descPlaceholder': 'Description (optional)',
  'videos.publish': 'Publish',
  'videos.cancel': 'Cancel',
  'videos.errFormat': 'Only video files are supported.',
  'videos.errUpload': 'Failed to upload. Please try again.',
  'videos.emptyTitle': 'No videos yet',
  'videos.emptySubtitle': 'Long-form videos from the community will appear here.',
  'videos.comments': 'Comments',
  'videos.noComments': 'No comments yet',
  'videos.commentPlaceholder': 'Add a comment...',
  'videos.send': 'Send',
  'videos.deleteConfirm': 'Delete this video?',
  'videos.untitled': 'Untitled',
  'videos.views': 'views',
  'chat.deleteError': 'Failed to delete chat. Please try again.',
  'chat.friends': 'Friends',
  'chat.friendsHint': 'Start a conversation with someone you follow.',
  'chat.accountNotFound': 'Account not found',
  'settings.blockedUsers': 'Blocked users',
  'settings.blockedUsersHint': 'Manage users you have blocked. Unblock them to restore interactions.',
  'settings.noBlockedUsers': 'You have not blocked any users.',
  'settings.unblock': 'Unblock',
  'profile.accountNotFound': 'Account not found',
  'story.addStory': 'Add Story',
  'story.photo': 'Photo',
  'story.video': 'Video',
  'story.text': 'Text',
  'story.publish': 'Publish',
  'story.cancel': 'Cancel',
  'story.delete': 'Delete',
  'story.bgColor': 'Background color',
  'story.writeText': 'Write something...',
  'story.uploading': 'Uploading...',
  'story.uploadError': 'Failed to upload. Please try again.',
  'story.deleted': 'Story deleted.',
  'story.ago': '{time} ago',
  'story.viewStory': 'View story',
  'story.allCaughtUp': 'All caught up',
  'profile.privateTitle': 'This profile is private',
  'profile.privateSubtitle': 'Only friends can see this user\'s posts. Follow them and wait for them to follow you back.',
  'settings.privacy': 'Privacy',
  'settings.privateProfile': 'Private profile',
  'settings.privateProfileHint': 'Only friends can see your posts and profile content.',
  'settings.whoCanMessageMe': 'Who can message me?',
  'settings.whoCanMessageHint': 'Control who can start a new conversation with you. Existing conversations remain open.',
  'settings.dmAll': 'Everyone',
  'settings.dmFriends': 'Friends only',
  'settings.dmSelected': 'Selected friends',
  'settings.dmNobody': 'Nobody',
  'settings.privacySaved': 'Privacy settings saved.',
  'settings.selectFriends': 'Select friends',
  'settings.selectFriendsHint': 'Only the selected friends can start new conversations with you. If you unfollow each other, they are automatically removed.',
  'settings.noFriends': 'You have no mutual followers yet. Follow someone who follows you back to become friends.',
  'settings.cancel': 'Cancel',
  'settings.save': 'Save',
  'settings.whoCanSeeFollowing': 'Who can see my following list?',
  'settings.whoCanSeeFollowingHint': 'Control who can see the list of accounts you follow.',
  'settings.whoCanSeeLikes': 'Who can see my liked posts?',
  'settings.whoCanSeeLikesHint': 'Control who can see the posts you have liked.',
  'settings.whoCanSeeReposts': 'Who can see my reposts?',
  'settings.whoCanSeeRepostsHint': 'Control who can see the posts you have reposted.',
  'settings.visAll': 'Everyone',
  'settings.visFriends': 'Friends',
  'settings.visSelected': 'Selected users',
  'settings.visNobody': 'Nobody',
  'settings.chooseSelectedUsers': 'Choose selected users',
  'settings.followingVisAll': 'Everyone',
  'settings.followingVisFriends': 'Friends only',
  'settings.followingVisMe': 'Only me',
  'share.title': 'Share post',
  'share.noFriends': 'You have no friends yet. Follow someone who follows you back to share posts.',
  'share.postUnavailable': 'This post is no longer available.',
  'followers.title': 'Followers',
  'followers.empty': 'No followers yet',
  'followers.emptyHint': 'When someone follows this user, they will appear here.',
  'following.title': 'Following',
  'following.empty': 'Not following anyone yet',
  'following.emptyHint': 'When this user follows someone, they will appear here.',
  'following.privateTitle': 'Following list is private',
  'following.privateSubtitle': 'This user only shares their following list with friends.',
  'feed.recordVoice': 'Record voice message',
  'feed.voiceAdded': 'Voice message added',
  'feed.removeVoice': 'Remove voice message',
  'feed.voiceRecording': 'Recording...',
  'feed.voicePermissionDenied': 'Microphone access denied. Please allow it in your browser settings.',
  'feed.voiceNotSupported': 'Voice recording is not supported in this browser.',
  'feed.voiceError': 'Failed to upload voice message.',
  'feed.voicePreview': 'Preview',
  'post.voiceComment': 'Voice comment',
  'post.addVoiceComment': 'Record voice comment',
  'post.removeVoiceComment': 'Remove voice comment',
  'settings.personalInfo': 'Personal Information',
  'settings.relationshipStatus': 'Relationship status',
  'settings.relationshipPlaceholder': 'Select status...',
  'settings.clearStatus': 'Clear',
  'settings.age': 'Age',
  'settings.agePlaceholder': 'Enter your age',
  'settings.ageError': 'Please enter a valid age (1–120).',
  'settings.city': 'City',
  'settings.cityPlaceholder': 'Enter your city',
  'settings.hobbies': 'Hobbies',
  'settings.hobbiesPlaceholder': 'e.g. Music, Travel, Photography',
  'settings.personalInfoSaved': 'Personal information saved.',
  'settings.personalInfoError': 'Failed to save personal information.',
  'profile.personalInfo': 'Personal Information',
  'profile.relationshipStatus': 'Relationship',
  'profile.age': 'Age',
  'profile.city': 'City',
  'profile.hobbies': 'Hobbies',
};

// ============================================================
// Russian — natural, high-quality translation
// ============================================================

const ru: Translations = {
  'auth.welcomeLogin': 'С возвращением. Войдите, чтобы продолжить.',
  'auth.welcomeRegister': 'Создайте аккаунт и присоединяйтесь к FeeChat.',
  'auth.signIn': 'Войти',
  'auth.signUp': 'Регистрация',
  'auth.createAccount': 'Создать аккаунт',
  'auth.username': 'Имя пользователя',
  'auth.displayName': 'Отображаемое имя',
  'auth.password': 'Пароль',
  'auth.noAccount': 'Нет аккаунта? ',
  'auth.haveAccount': 'Уже есть аккаунт? ',
  'auth.signInBtn': 'Войти',
  'auth.signUpLink': 'Зарегистрироваться',
  'auth.signInLink': 'Войти',
  'auth.errUsernameLength': 'Имя пользователя должно содержать от 3 до 20 символов.',
  'auth.errUsernameChars': 'Имя пользователя может содержать только буквы, цифры и знак подчёркивания.',
  'auth.errDisplayNameRequired': 'Укажите отображаемое имя.',
  'auth.errPasswordLength': 'Пароль должен содержать не менее 6 символов.',
  'auth.errUsernameTaken': 'Это имя пользователя уже занято.',
  'auth.errEnterCredentials': 'Введите имя пользователя и пароль.',
  'auth.errRegistrationFailed': 'Не удалось зарегистрироваться.',
  'auth.errLoginFailed': 'Не удалось войти.',
  'auth.errNetwork': 'Ошибка сети. Попробуйте снова.',
  'auth.usernamePlaceholder': 'уникальный_ник',
  'auth.handlePlaceholder': 'ваш_ник',
  'auth.namePlaceholder': 'Ваше имя',
  'auth.passwordPlaceholder': '••••••••',

  'nav.home': 'Главная',
  'nav.search': 'Поиск',
  'nav.notifications': 'Уведомления',
  'nav.support': 'Поддержка',
  'nav.profile': 'Профиль',
  'nav.settings': 'Настройки',
  'nav.adminPanel': 'Админ-панель',
  'nav.signOut': 'Выйти',
  'nav.messages': 'Сообщения',
  'nav.feels': 'Feels',
  'nav.videos': 'Видео',

  'feed.home': 'Главная',
  'feed.forYou': 'Для вас',
  'feed.following': 'Подписки',
  'feed.loadMore': 'Загрузить ещё',
  'feed.noFollowingTitle': 'Нет постов от ваших подписок',
  'feed.noFollowingSubtitle': 'Подпишитесь на людей, чтобы видеть их посты здесь, или переключитесь на ленту «Для вас».',
  'feed.noPostsTitle': 'Пока нет постов',
  'feed.noPostsSubtitle': 'Будьте первым, кто чем-то поделится в FeeChat.',
  'feed.composerPlaceholder': 'Что у вас нового?',
  'feed.composerMuted': 'Вы находитесь в муте и не можете создавать посты.',
  'feed.post': 'Опубликовать',
  'feed.attachImage': 'Прикрепить изображение',
  'feed.errCreatePost': 'Не удалось создать пост. Попробуйте снова.',
  'feed.errGeneric': 'Что-то пошло не так. Попробуйте снова.',
  'feed.charCount': '{count}/500',

  'post.delete': 'Удалить',
  'post.like': 'лайк',
  'post.likes': 'лайков',
  'post.comment': 'комментарий',
  'post.comments': 'комментариев',
  'post.notFoundTitle': 'Пост не найден',
  'post.notFoundSubtitle': 'Возможно, этот пост был удалён.',
  'post.goHome': 'На главную',
  'post.commentsHeading': 'Комментарии',
  'post.noCommentsTitle': 'Пока нет комментариев',
  'post.noCommentsSubtitle': 'Будьте первым, кто оставит комментарий.',
  'post.writeComment': 'Напишите комментарий...',
  'post.commentBtn': 'Комментировать',
  'post.reply': 'Ответить',
  'post.replyTo': 'Ответить {name}...',
  'post.cancel': 'Отмена',
  'post.back': 'Назад',
  'post.hide': 'Скрыть пост',
  'post.unhide': 'Вернуть пост',
  'post.hiddenBadge': 'Скрыт',
  'feed.attachVideo': 'Прикрепить видео',
  'feed.errVideoFormat': 'Поддерживаются только видео MP4, WebM и MOV.',
  'feed.errVideoSize': 'Видео должно быть меньше 100 МБ.',

  'profile.editProfile': 'Редактировать профиль',
  'profile.following': 'Вы подписаны',
  'profile.follow': 'Подписаться',
  'profile.followers': 'Подписчики',
  'profile.posts': 'Посты',
  'profile.yourPosts': 'Ваши посты',
  'profile.postsLabel': 'Постов',
  'profile.joined': 'Регистрация: {date}',
  'profile.notFoundTitle': 'Пользователь не найден',
  'profile.notFoundSubtitle': 'Пользователь @{username} не существует в FeeChat.',
  'profile.noPostsTitle': 'Пока нет постов',
  'profile.noPostsYourSubtitle': 'Вы ещё ничего не опубликовали.',
  'profile.noPostsSubtitle': 'Этот пользователь ещё ничего не публиковал.',
  'profile.back': 'Назад',
  'profile.liked': 'Понравившиеся',
  'profile.reposts': 'Репосты',
  'profile.likedHidden': 'Понравившиеся',
  'profile.repostsHidden': 'Репосты',
  'profile.noLikedTitle': 'Нет лайкнутых постов',
  'profile.noLikedSubtitle': 'Лайкнутые посты появятся здесь.',
  'profile.noRepostsTitle': 'Нет репостов',
  'profile.noRepostsSubtitle': 'Репосты появятся здесь.',
  'profile.likesHiddenTitle': 'Лайки скрыты',
  'profile.likesHiddenSubtitle': 'Этот пользователь скрыл свои лайки.',
  'profile.repostsHiddenTitle': 'Репосты скрыты',
  'profile.repostsHiddenSubtitle': 'Этот пользователь скрыл свои репосты.',

  'search.title': 'Поиск',
  'search.placeholder': 'Поиск людей...',
  'search.searchPeople': 'Поиск людей',
  'search.searchPeopleSubtitle': 'Находите пользователей по имени или отображаемому имени.',
  'search.noResultsTitle': 'Ничего не найдено',
  'search.noResultsSubtitle': 'По запросу «{query}» ничего не найдено.',

  'notifications.title': 'Уведомления',
  'notifications.markAllRead': 'Отметить все как прочитанные',
  'notifications.noTitle': 'Пока нет уведомлений',
  'notifications.noSubtitle': 'Здесь будут появляться уведомления о действиях, связанных с вами.',
  'notifications.back': 'Назад',
  'notifications.like': 'оценил ваш пост!',
  'notifications.comment': 'прокомментировал ваш пост!',
  'notifications.reply': 'ответил на ваш комментарий!',
  'notifications.follow': 'подписался на вас!',
  'notifications.supportReply': 'ответил вам!',
  'notifications.support': 'Поддержка',
  'notifications.supportReplyFull': 'Поддержка ответила вам!',
  'notifications.someone': 'Кто-то',

  'support.title': 'Поддержка',
  'support.support': 'Поддержка',
  'support.you': 'Вы',
  'support.placeholder': 'Сообщение...',
  'support.emptyMsg1': 'Напишите нам, если у вас возникли вопросы или проблемы.',
  'support.emptyMsg2': 'Мы ответим как можно скорее.',
  'support.back': 'Назад',

  'settings.title': 'Настройки',
  'settings.backToProfile': 'Вернуться в профиль',
  'settings.profileMedia': 'Медиа профиля',
  'settings.banner': 'Баннер',
  'settings.changeBanner': 'Сменить баннер',
  'settings.avatar': 'Аватар',
  'settings.clickChangeAvatar': 'Нажмите, чтобы сменить аватар',
  'settings.avatarHint': 'PNG, JPG, JPEG, WebP — обрезается до квадрата',
  'settings.profileInfo': 'Информация профиля',
  'settings.displayName': 'Отображаемое имя',
  'settings.username': 'Имя пользователя',
  'settings.usernameAvailable': 'Имя свободно',
  'settings.usernameTaken': 'Это имя пользователя уже занято.',
  'settings.usernameHint': 'Смена имени освобождает старое для других пользователей.',
  'settings.bio': 'О себе',
  'settings.bioPlaceholder': 'Расскажите о себе...',
  'settings.saveChanges': 'Сохранить',
  'settings.saved': 'Сохранено',
  'settings.errDisplayNameEmpty': 'Отображаемое имя не может быть пустым.',
  'settings.errUsernameFormat': 'Имя пользователя: 3–20 символов, только буквы, цифры и подчёркивание.',
  'settings.errUsernameTaken': 'Это имя пользователя уже занято.',
  'settings.errUploadAvatar': 'Не удалось загрузить аватар.',
  'settings.errProcessImage': 'Не удалось обработать изображение.',
  'settings.errUploadBanner': 'Не удалось загрузить баннер.',
  'settings.changePassword': 'Смена пароля',
  'settings.newPassword': 'Новый пароль',
  'settings.updatePassword': 'Обновить пароль',
  'settings.passwordUpdated': 'Пароль обновлён',
  'settings.errPasswordLength': 'Пароль должен содержать не менее 6 символов.',
  'settings.errUpdatePassword': 'Не удалось обновить пароль.',
  'settings.account': 'Аккаунт',
  'settings.memberSince': 'С нами с {date}',
  'settings.signOut': 'Выйти',
  'settings.appLanguage': 'Язык приложения',
  'settings.language': 'Язык',
  'settings.languageEnglish': 'English',
  'settings.languageRussian': 'Русский',
  'settings.languageDescription': 'Выберите язык интерфейса FeeChat.',

  'admin.ownerPanel': 'Панель владельца',
  'admin.moderatorPanel': 'Панель модератора',
  'admin.accessDenied': 'Доступ запрещён',
  'admin.noPermission': 'У вас нет прав для просмотра этой страницы.',
  'admin.username': 'Имя пользователя',
  'admin.usernamePlaceholder': 'имя_пользователя',
  'admin.tools': 'Инструменты',
  'admin.support': 'Поддержка',
  'admin.people': 'Люди',
  'admin.ownerActions': 'Действия владельца',
  'admin.moderation': 'Модерация',
  'admin.actions': 'Действия',
  'admin.ownerNote': 'Как владелец, вы имеете полный доступ ко всем функциям администрирования и модерации.',
  'admin.verify': 'Верифицировать',
  'admin.unverify': 'Снять верификацию',
  'admin.giveMod': 'Выдать админ-панель',
  'admin.removeMod': 'Забрать админ-панель',
  'admin.banUser': 'Забанить пользователя',
  'admin.unbanUser': 'Разбанить пользователя',
  'admin.muteUser': 'Замутить пользователя',
  'admin.unmuteUser': 'Размутить пользователя',
  'admin.reasonDialogTitle': 'Укажите причину действия',
  'admin.reasonLabel': 'Причина',
  'admin.reasonBan': 'бана',
  'admin.reasonMute': 'мута',
  'admin.reasonPlaceholder': 'Опишите причину...',
  'admin.expirationLabel': 'Срок действия (необязательно)',
  'admin.expirationHint': 'Оставьте пустым для постоянного {action}.',
  'admin.expirationBan': 'бана',
  'admin.expirationMute': 'мута',
  'admin.cancel': 'Отмена',
  'admin.banBtn': 'Забанить',
  'admin.muteBtn': 'Замутить',
  'admin.actionCompleted': 'Действие выполнено.',
  'admin.actionFailed': 'Действие не удалось.',
  'admin.networkError': 'Ошибка сети. Попробуйте снова.',
  'admin.back': 'Назад',

  'adminPeople.title': 'Люди',
  'adminPeople.totalAccounts': 'Всего аккаунтов',
  'adminPeople.onlineAccounts': 'Онлайн',
  'adminPeople.totalPosts': 'Всего постов',
  'adminPeople.statsNote': 'Статистика обновляется автоматически каждые 30 секунд.',
  'adminPeople.back': 'Назад',
  'adminPeople.accessDenied': 'Доступ запрещён',
  'adminPeople.noPermission': 'У вас нет прав для просмотра этой страницы.',

  'adminSupport.title': 'Чаты поддержки',
  'adminSupport.exitSupport': 'Выйти из поддержки',
  'adminSupport.searchChats': 'Поиск чатов...',
  'adminSupport.noChats': 'Чаты не найдены.',
  'adminSupport.noMessages': 'Пока нет сообщений.',
  'adminSupport.replyAsSupport': 'Ответ от поддержки...',
  'adminSupport.selectChat': 'Выберите чат',
  'adminSupport.selectChatSubtitle': 'Выберите диалог из списка, чтобы просмотреть сообщения.',
  'adminSupport.user': 'Пользователь',
  'adminSupport.back': 'Назад',

  'hashtag.posts': 'постов',
  'hashtag.postsSingular': 'пост',
  'hashtag.noPostsTitle': 'Нет постов с этим хэштегом',
  'hashtag.noPostsSubtitle': 'С хэштегом #{tag} пока никто не публиковал.',
  'hashtag.back': 'Назад',

  'ban.title': 'ВЫ ЗАБАНЕНЫ!',
  'ban.description': 'Ваш аккаунт был заблокирован.',
  'ban.reason': 'Причина:',
  'ban.noReason': 'Причина не указана',
  'ban.expiration': 'Срок блокировки:',
  'ban.contactSupport': 'Написать в поддержку',
  'ban.permanent': 'Навсегда',

  'mute.title': 'Вы находитесь в муте',
  'mute.reason': 'Причина',
  'mute.expiration': 'Срок действия',
  'mute.contactSupport': 'Написать в поддержку',
  'mute.continue': 'Продолжить',
  'mute.permanent': 'Навсегда',

  'avatar.title': 'Изменить аватар',
  'avatar.hint': 'Перетащите, чтобы переместить, используйте кнопки для масштаба.',
  'avatar.cancel': 'Отмена',
  'avatar.save': 'Сохранить',
  'avatar.errProcess': 'Не удалось обработать изображение. Попробуйте снова.',

  'verified.title': 'Официальный аккаунт',

  'image.errFormat': 'Поддерживаются только форматы PNG, JPG, JPEG и WebP.',
  'image.errSize': 'Размер изображения не должен превышать 10 МБ.',

  'community.title': 'Сообщества',
  'community.create': 'Создать сообщество',
  'community.createBtn': 'Создать',
  'community.displayName': 'Название сообщества',
  'community.displayNamePlaceholder': 'Моё классное сообщество',
  'community.username': 'Имя пользователя сообщества',
  'community.usernamePlaceholder': 'классное_сообщество',
  'community.description': 'Описание',
  'community.descriptionPlaceholder': 'Расскажите, о чём это сообщество...',
  'community.createCommunity': 'Создать новое сообщество',
  'community.errUsernameLength': 'Имя пользователя должно содержать от 3 до 20 символов.',
  'community.errUsernameChars': 'Имя пользователя может содержать только буквы, цифры и знак подчёркивания.',
  'community.errUsernameTaken': 'Это имя сообщества уже занято.',
  'community.errDisplayNameRequired': 'Укажите название сообщества.',
  'community.errCreate': 'Не удалось создать сообщество. Попробуйте снова.',
  'community.errGeneric': 'Что-то пошло не так. Попробуйте снова.',
  'community.usernameAvailable': 'Имя свободно',
  'community.usernameTaken': 'Это имя уже занято.',
  'community.searchPlaceholder': 'Поиск сообществ...',
  'community.noResultsTitle': 'Сообщества не найдены',
  'community.noResultsSubtitle': 'По запросу «{query}» ничего не найдено.',
  'community.noCommunitiesTitle': 'Пока нет сообществ',
  'community.noCommunitiesSubtitle': 'Создайте первое сообщество в FeeChat!',
  'community.members': 'Участники',
  'community.memberCount': 'участников',
  'community.join': 'Вступить',
  'community.joined': 'Вы участник',
  'community.leave': 'Покинуть',
  'community.viewCommunities': 'Смотреть сообщества',
  'community.yourCommunities': 'Ваши сообщества',
  'community.joinedCommunities': 'Сообщества, в которых вы состоите',
  'community.discover': 'Обзор',
  'community.created': 'Сообщество успешно создано!',
  'community.notFoundTitle': 'Сообщество не найдено',
  'community.notFoundSubtitle': 'Сообщество @{username} не существует в FeeChat.',
  'community.back': 'Назад',
  'community.posts': 'Посты',
  'community.noPostsTitle': 'Пока нет постов',
  'community.noPostsSubtitle': 'Будьте первым, кто опубликует пост в этом сообществе.',
  'community.about': 'О сообществе',
  'community.joinedDate': 'Создано: {date}',
  'community.postToCommunity': 'Опубликовать в сообществе...',
  'community.post': 'Опубликовать',
  'community.attachImage': 'Прикрепить изображение',
  'community.deletePost': 'Удалить',
  'community.private': 'Приватное',
  'community.requestSent': 'Заявка отправлена',
  'community.requestSentHint': 'Ваша заявка на вступление отправлена. Вы получите доступ после одобрения администратором.',
  'community.privateLocked': 'Это приватное сообщество. Отправьте заявку, чтобы присоединиться и получить доступ.',
  'community.chat': 'Чат',
  'community.chatEmpty': 'Пока нет сообщений. Начните беседу!',
  'community.chatPlaceholder': 'Напишите сообщение...',
  'community.chatDisabled': 'Сейчас писать могут только администраторы',
  'community.requests': 'Заявки',
  'community.requestsTitle': 'Заявки на вступление',
  'community.requestsNoAccess': 'У вас нет прав для просмотра заявок.',
  'community.searchRequests': 'Поиск по имени пользователя...',
  'community.approve': 'Принять',
  'community.reject': 'Отклонить',
  'community.approveAll': 'Принять все',
  'community.noRequests': 'Нет pending-заявок.',
  'community.privacyAndChat': 'Приватность и чат',
  'community.privateCommunity': 'Приватное сообщество',
  'community.privateCommunityHint': 'При включении пользователи должны отправлять заявку на вступление. Не-участники не видят посты и чат.',
  'community.memberMessaging': 'Сообщения участников',
  'community.memberMessagingHint': 'При отключении только администраторы могут писать в чат.',
  'community.moderation': 'Модерация',
  'community.chatBans': 'Баны чата',
  'community.banFromChat': 'Забанить участника в чате:',
  'community.noMembersToBan': 'Нет участников для модерации.',
  'community.ban': 'Забанить',
  'community.unban': 'Разбанить',
  'community.activeBans': 'Активные баны',
  'community.until': 'до',
  'community.permanent': 'Навсегда',
  'community.banUserTitle': 'Бан в чате',
  'community.banReason': 'Причина',
  'community.banReasonPlaceholder': 'Опишите причину...',
  'community.banDuration': 'Срок',
  'community.banPermanent': 'Навсегда',
  'community.minutes': 'минут',
  'community.hour': 'час',
  'community.hours': 'часов',
  'community.errBanFailed': 'Не удалось забанить пользователя в чате.',
  'community.errUnbanFailed': 'Не удалось разбанить пользователя.',
  'community.errCreatePost': 'Не удалось создать пост. Попробуйте снова.',
  'community.editCommunity': 'Редактировать сообщество',
  'community.settings': 'Настройки сообщества',
  'community.manageMembers': 'Управление участниками',
  'community.membersList': 'Участники',
  'community.role': 'Роль',
  'community.roleOwner': 'Владелец',
  'community.roleAdmin': 'Администратор',
  'community.roleModerator': 'Модератор',
  'community.roleMember': 'Участник',
  'community.setRole': 'Назначить роль',
  'community.kick': 'Удалить',
  'community.kicked': 'Участник удалён.',
  'community.roleUpdated': 'Роль обновлена.',
  'community.noMembers': 'Пока нет участников.',
  'community.backToCommunity': 'Вернуться в сообщество',
  'community.profileMedia': 'Медиа сообщества',
  'community.banner': 'Баннер',
  'community.changeBanner': 'Сменить баннер',
  'community.avatar': 'Аватар',
  'community.clickChangeAvatar': 'Нажмите, чтобы сменить аватар',
  'community.avatarHint': 'PNG, JPG, JPEG, WebP — обрезается до квадрата',
  'community.communityInfo': 'Информация о сообществе',
  'community.saveChanges': 'Сохранить',
  'community.saved': 'Сохранено',
  'community.errDisplayNameEmpty': 'Название сообщества не может быть пустым.',
  'community.errUsernameFormat': 'Имя: 3–20 символов, только буквы, цифры и подчёркивание.',
  'community.errUpdate': 'Не удалось обновить сообщество.',
  'community.owner': 'Владелец',
  'community.deleteCommunity': 'Удалить сообщество',
  'community.confirmDelete': 'Вы уверены, что хотите удалить это сообщество? Это действие необратимо.',
  'community.confirmDeleteBtn': 'Удалить',
  'community.errDelete': 'Не удалось удалить сообщество.',
  'community.postBy': 'автор: {name}',
  'community.verifiedBadge': 'Официальное сообщество',
  'admin.verifyCommunity': 'Верифицировать сообщество',
  'admin.unverifyCommunity': 'Снять верификацию сообщества',
  'admin.communitySection': 'Верификация сообществ',
  'admin.communityUsername': 'Имя пользователя сообщества',
  'admin.communityPlaceholder': 'имя_сообщества',
  'admin.verificationBadges': 'Значки верификации',
  'admin.verificationBadgeSection': 'Значки верификации',
  'admin.searchUserBadge': 'Найдите пользователя по имени',
  'admin.badgeUserPlaceholder': 'имя_пользователя',
  'admin.currentBadge': 'Текущий значок',
  'admin.noBadge': 'Нет значка',
  'admin.assignBadge': 'Назначить значок',
  'admin.removeBadge': 'Снять значок',
  'admin.badgeOfficial': 'Официальный аккаунт',
  'admin.badgeContentCreator': 'Контент-мейкер',
  'admin.badgeSponsor': 'Спонсор',
  'admin.badgeDev': 'Разработчик',
  'admin.badgeReason': 'Причина (необязательно)',
  'admin.badgeReasonPlaceholder': 'Почему назначается этот значок?',
  'admin.badgeUpdated': 'Значок верификации обновлён.',
  'admin.badgeRemoved': 'Значок верификации снят.',
  'admin.userNotFound': 'Пользователь не найден.',
  'admin.badgeMultiHint': 'Пользователь может иметь несколько значков одновременно. Включайте и выключайте каждый значок независимо.',
  'admin.testStats': 'Тестовая статистика',
  'admin.testStatsHint': 'Регулируйте количество подписчиков и участников для тестирования. Используйте «Восстановить» для сброса к реальному значению в любой момент.',
  'admin.testStatsUser': 'Имя пользователя',
  'admin.testStatsUserPlaceholder': 'имя_пользователя',
  'admin.testStatsFollowers': 'Подписчики',
  'admin.testStatsMembers': 'Участники сообщества',
  'admin.testStatsIncrease': 'Увеличить',
  'admin.testStatsDecrease': 'Уменьшить',
  'admin.testStatsRestore': 'Восстановить',
  'admin.testStatsCurrentOffset': 'Текущее смещение: {count}',
  'admin.testStatsNotFound': 'Пользователь или сообщество не найдены.',
  'admin.customBadges': 'Пользовательские значки',
  'admin.customBadgesHint': 'Создавайте собственные значки со своей иконкой, названием и подсказкой. Назначайте их любым пользователям или сообществам.',
  'admin.customBadgeName': 'Название значка',
  'admin.customBadgeTooltip': 'Подсказка (при наведении)',
  'admin.customBadgeIcon': 'Иконка значка',
  'admin.customBadgeUpload': 'Загрузить иконку',
  'admin.customBadgeCreate': 'Создать значок',
  'admin.customBadgeEdit': 'Изменить',
  'admin.customBadgeDelete': 'Удалить',
  'admin.customBadgeSave': 'Сохранить',
  'admin.customBadgeCreated': 'Пользовательский значок создан.',
  'admin.customBadgeUpdated': 'Пользовательский значок обновлён.',
  'admin.customBadgeDeleted': 'Пользовательский значок удалён.',
  'admin.customBadgeAssign': 'Назначить',
  'admin.customBadgeRemove': 'Снять с',
  'admin.customBadgeAssignTo': 'Назначить значок',
  'admin.customBadgeTargetType': 'Цель',
  'admin.customBadgeUser': 'Пользователь',
  'admin.customBadgeCommunity': 'Сообщество',
  'admin.customBadgeAssigned': 'Пользовательский значок назначен.',
  'admin.customBadgeRemoved': 'Пользовательский значок снят.',
  'admin.customBadgeAlreadyHas': 'Эта цель уже имеет этот значок.',
  'admin.customBadgeNoBadges': 'Пока нет пользовательских значков. Создайте один выше.',
  'admin.customBadgeSearchUser': 'Имя пользователя',
  'admin.giveDev': 'Выдать панель разработчика',
  'admin.removeDev': 'Забрать панель разработчика',
  'admin.frameManager': 'Управление рамками аватаров',
  'admin.frameManagerHint': 'Создавайте, редактируйте, публикуйте и удаляйте рамки для магазина.',
  'admin.frameCreateNew': 'Создать новую рамку',
  'admin.shopVisibility': 'Видимость магазина рамок',
  'admin.shopVisibilityHint': 'Управляйте тем, виден ли магазин рамок всем пользователям или скрыт для тестирования.',
  'admin.shopPublished': 'Опубликован',
  'admin.shopHidden': 'Скрыт (тестовый режим)',
  'admin.shopPublishedDesc': 'Магазин виден всем пользователям.',
  'admin.shopHiddenDesc': 'Магазин скрыт. Только вы (владелец) можете получить к нему доступ для тестирования.',
  'admin.shopTestMode': 'Тестовый режим',
  'admin.shopPublish': 'Опубликовать магазин',
  'admin.shopPublishedSuccess': 'Магазин рамок теперь виден всем пользователям.',
  'admin.shopHiddenSuccess': 'Магазин рамок теперь скрыт. Только вы можете получить к нему доступ.',
  'admin.frameName': 'Название рамки',
  'admin.frameNamePlaceholder': 'Gold Pro',
  'admin.frameStyle': 'Ключ стиля',
  'admin.frameStylePlaceholder': 'gold2',
  'admin.framePrice': 'Цена (монеты)',
  'admin.framePricePlaceholder': '500',
  'admin.frameDescription': 'Описание',
  'admin.frameDescPlaceholder': 'Роскошная золотая рамка...',
  'admin.frameImage': 'Изображение рамки',
  'admin.frameImageHint': 'Необязательно. Загрузите PNG с прозрачным фоном для накладной рамки.',
  'admin.frameUpload': 'Загрузить изображение',
  'admin.frameCreate': 'Создать рамку',
  'admin.frameEdit': 'Изменить',
  'admin.frameDelete': 'Удалить',
  'admin.frameSave': 'Сохранить',
  'admin.frameCreated': 'Рамка успешно создана.',
  'admin.frameUpdated': 'Рамка успешно обновлена.',
  'admin.frameDeleted': 'Рамка успешно удалена.',
  'admin.framePublish': 'Опубликовать',
  'admin.frameUnpublish': 'Снять с публикации',
  'admin.framePublished': 'Рамка опубликована в магазине.',
  'admin.frameUnpublished': 'Рамка снята с публикации.',
  'admin.frameNoFrames': 'Пока нет рамок. Создайте одну выше.',
  'admin.frameConfirmDelete': 'Вы уверены, что хотите удалить эту рамку? Пользователи, у которых она есть, потеряют её.',
  'shop.title': 'Магазин рамок аватаров',
  'shop.subtitle': 'Просматривайте и покупайте рамки для аватара, чтобы настроить свой профиль.',
  'shop.owned': 'Куплено',
  'shop.equip': 'Надеть',
  'shop.equipped': 'Надето',
  'shop.unequip': 'Снять',
  'shop.purchase': 'Купить',
  'shop.purchased': 'Куплено!',
  'shop.preview': 'Предпросмотр',
  'shop.price': 'Цена',
  'shop.free': 'Бесплатно',
  'shop.coins': 'монет',
  'shop.insufficient': 'Недостаточно монет для покупки этой рамки.',
  'shop.ownedFrames': 'Ваши рамки',
  'shop.availableFrames': 'Доступные рамки',
  'shop.noOwnedFrames': 'У вас пока нет рамок. Просмотрите и купите ниже.',
  'shop.purchaseConfirm': 'Купить эту рамку за {price} монет?',
  'shop.equipSuccess': 'Рамка успешно надета.',
  'shop.unequipSuccess': 'Рамка снята.',
  'shop.frameGold': 'Золото',
  'shop.frameSilver': 'Серебро',
  'shop.frameNeon': 'Неон',
  'shop.frameGoldPro': 'Золото Pro',
  'shop.frameSilverPro': 'Серебро Pro',
  'shop.frameNeonPro': 'Неон Pro',
  'admin.devBadgeSection': 'Значок DEV',
  'admin.assignDevBadge': 'Назначить значок DEV',
  'admin.removeDevBadge': 'Снять значок DEV',
  'verified.official': 'Официальный аккаунт',
  'verified.contentCreator': 'Контент-мейкер',
  'verified.sponsor': 'Спонсор',
  'verified.dev': 'Разработчик',

  'chat.title': 'Сообщения',
  'chat.back': 'Назад',
  'chat.you': 'Вы',
  'chat.placeholder': 'Напишите сообщение...',
  'chat.emptyMessages': 'Пока нет сообщений',
  'chat.emptyMessagesHint': 'Отправьте первое сообщение, чтобы начать диалог.',
  'chat.noConversations': 'Пока нет диалогов',
  'chat.noConversationsHint': 'Откройте профиль пользователя и нажмите кнопку сообщения, чтобы начать общение.',
  'chat.newConversation': 'Новый диалог',
  'chat.cannotMessage': 'Этот пользователь не принимает новые диалоги.',
  'chat.reply': 'Ответить',
  'chat.replyingTo': 'Ответ на',
  'chat.cancelReply': 'Отмена',
  'chat.photo': 'Фото',
  'chat.photoError': 'Не удалось загрузить фото. Попробуйте снова.',
  'chat.uploading': 'Загрузка...',
  'chat.viewPhoto': 'Посмотреть фото',
  'chat.reactions': 'Реакции',
  'chat.addReaction': 'Добавить реакцию',
  'chat.voice': 'Голосовое сообщение',
  'chat.voiceError': 'Не удалось отправить голосовое сообщение.',
  'chat.voiceRecording': 'Запись...',
  'chat.voiceSend': 'Отправить',
  'chat.voiceCancel': 'Отмена',
  'chat.voicePermissionDenied': 'Доступ к микрофону запрещён. Разрешите доступ в настройках браузера.',
  'chat.voiceNotSupported': 'Голосовые сообщения не поддерживаются в этом браузере.',
  'chat.voicePreview': 'Предпросмотр',
  'chat.online': 'В сети',
  'chat.blockUser': 'Заблокировать',
  'chat.blockConfirm': 'Заблокировать {name}?',
  'chat.blockConfirmDesc': 'Пользователь не сможет отправлять вам сообщения, видеть ваш профиль и взаимодействовать с вашими постами. Вы не будете получать от него новые сообщения.',
  'chat.blocked': 'Пользователь заблокирован',
  'chat.blockedDesc': 'Вы заблокировали этого пользователя. Разблокируйте его, чтобы возобновить общение.',
  'chat.unblock': 'Разблокировать',
  'chat.unblockDesc': 'Разблокировать {name}, чтобы снова общаться и взаимодействовать.',
  'chat.deleteChat': 'Удалить чат',
  'chat.deleteChatConfirm': 'Удалить этот диалог?',
  'chat.deleteChatDesc': 'Диалог будет удалён из вашего списка. Другой участитель сохранит свою копию. Новые сообщения будут доставляться.',
  'chat.cancel': 'Отмена',
  'chat.delete': 'Удалить',
  'chat.blockError': 'Не удалось заблокировать пользователя. Попробуйте снова.',
  'call.incoming': 'Входящий звонок',
  'call.ringing': 'Вызов...',
  'call.connected': 'Соединено',
  'call.ended': 'Звонок завершён',
  'call.accept': 'Принять',
  'call.decline': 'Отклонить',
  'call.hangup': 'Завершить',
  'call.mute': 'Микрофон',
  'call.micDenied': 'Доступ к микрофону запрещён.',
  'call.cameraDenied': 'Доступ к камере запрещён.',
  'call.micSwitchFailed': 'Не удалось сменить микрофон.',
  'call.groupCall': 'Групповой звонок — участников: {count}',
  'call.noFriends': 'Нет друзей для приглашения.',
  'feels.add': 'Добавить',
  'feels.addTitle': 'Новый Feel',
  'feels.addFirst': 'Добавить первый Feel',
  'feels.chooseVideo': 'Выберите видео',
  'feels.chooseVideoHint': 'До 3 минут, вертикальное (9:16)',
  'feels.captionPlaceholder': 'Добавьте описание...',
  'feels.publish': 'Опубликовать',
  'feels.cancel': 'Отмена',
  'feels.errFormat': 'Поддерживаются только видеофайлы.',
  'feels.errTooLong': 'Длительность Feels — не более {max}.',
  'feels.errNotVertical': 'Feels должны быть вертикальными (9:16). Горизонтальные видео не поддерживаются.',
  'feels.errUpload': 'Не удалось загрузить. Попробуйте снова.',
  'feels.emptyTitle': 'Пока нет Feels',
  'feels.emptySubtitle': 'Здесь появятся короткие вертикальные видео сообщества.',
  'feels.comments': 'Комментарии',
  'feels.noComments': 'Пока нет комментариев',
  'feels.commentPlaceholder': 'Написать комментарий...',
  'feels.send': 'Отправить',
  'feels.deleteConfirm': 'Удалить этот Feel?',
  'feels.you': 'Вы',
  'feels.signInRequired': 'Войдите, чтобы загружать.',
  'videos.title': 'Видео',
  'videos.subtitle': 'Длинные видео — без лимитов по длительности и размеру.',
  'videos.add': 'Загрузить',
  'videos.addTitle': 'Загрузить видео',
  'videos.addFirst': 'Загрузить первое видео',
  'videos.chooseVideo': 'Выберите видео',
  'videos.chooseVideoHint': 'Любая длительность, любой размер',
  'videos.titlePlaceholder': 'Название',
  'videos.descPlaceholder': 'Описание (необязательно)',
  'videos.publish': 'Опубликовать',
  'videos.cancel': 'Отмена',
  'videos.errFormat': 'Поддерживаются только видеофайлы.',
  'videos.errUpload': 'Не удалось загрузить. Попробуйте снова.',
  'videos.emptyTitle': 'Пока нет видео',
  'videos.emptySubtitle': 'Здесь появятся длинные видео сообщества.',
  'videos.comments': 'Комментарии',
  'videos.noComments': 'Пока нет комментариев',
  'videos.commentPlaceholder': 'Написать комментарий...',
  'videos.send': 'Отправить',
  'videos.deleteConfirm': 'Удалить это видео?',
  'videos.untitled': 'Без названия',
  'videos.views': 'просмотров',
  'chat.deleteError': 'Не удалось удалить чат. Попробуйте снова.',
  'chat.friends': 'Друзья',
  'chat.friendsHint': 'Начните диалог с теми, на кого вы подписаны.',
  'chat.accountNotFound': 'Аккаунт не найден',
  'settings.blockedUsers': 'Заблокированные пользователи',
  'settings.blockedUsersHint': 'Управляйте пользователями, которых вы заблокировали. Разблокируйте их, чтобы восстановить взаимодействие.',
  'settings.noBlockedUsers': 'Вы не заблокировали ни одного пользователя.',
  'settings.unblock': 'Разблокировать',
  'profile.accountNotFound': 'Аккаунт не найден',
  'story.addStory': 'Добавить Историю',
  'story.photo': 'Фото',
  'story.video': 'Видео',
  'story.text': 'Текст',
  'story.publish': 'Опубликовать',
  'story.cancel': 'Отмена',
  'story.delete': 'Удалить',
  'story.bgColor': 'Цвет фона',
  'story.writeText': 'Напишите что-нибудь...',
  'story.uploading': 'Загрузка...',
  'story.uploadError': 'Не удалось загрузить. Попробуйте снова.',
  'story.deleted': 'История удалена.',
  'story.ago': '{time} назад',
  'story.viewStory': 'Просмотреть историю',
  'story.allCaughtUp': 'Все истории просмотрены',
  'profile.privateTitle': 'Этот профиль приватный',
  'profile.privateSubtitle': 'Только друзья могут видеть посты этого пользователя. Подпишитесь на него и дождитесь взаимной подписки.',
  'settings.privacy': 'Приватность',
  'settings.privateProfile': 'Приватный профиль',
  'settings.privateProfileHint': 'Только друзья могут видеть ваши посты и содержимое профиля.',
  'settings.whoCanMessageMe': 'Кто может писать мне?',
  'settings.whoCanMessageHint': 'Контролируйте, кто может начать новый диалог с вами. Существующие диалоги остаются доступными.',
  'settings.dmAll': 'Все',
  'settings.dmFriends': 'Только друзья',
  'settings.dmSelected': 'Выбранные пользователи',
  'settings.dmNobody': 'Никто',
  'settings.privacySaved': 'Настройки приватности сохранены.',
  'settings.selectFriends': 'Выбрать друзей',
  'settings.selectFriendsHint': 'Только выбранные друзья могут начинать новые диалоги с вами. Если вы перестанете быть взаимными подписчиками, они автоматически удаляются.',
  'settings.noFriends': 'У вас пока нет взаимных подписчиков. Подпишитесь на того, кто подписан на вас, чтобы стать друзьями.',
  'settings.cancel': 'Отмена',
  'settings.save': 'Сохранить',
  'settings.whoCanSeeFollowing': 'Кто видит мои подписки?',
  'settings.whoCanSeeFollowingHint': 'Контролируйте, кто может видеть список аккаунтов, на которые вы подписаны.',
  'settings.followingVisAll': 'Все',
  'settings.followingVisFriends': 'Друзья',
  'settings.followingVisMe': 'Только я',
  'settings.whoCanSeeLikes': 'Кто видит мои лайкнутые посты?',
  'settings.whoCanSeeLikesHint': 'Контролируйте, кто может видеть посты, которые вам нравятся.',
  'settings.whoCanSeeReposts': 'Кто видит мои репосты?',
  'settings.whoCanSeeRepostsHint': 'Контролируйте, кто может видеть сделанные вами репосты.',
  'settings.visAll': 'Все',
  'settings.visFriends': 'Друзья',
  'settings.visSelected': 'Выбранные пользователи',
  'settings.visNobody': 'Никто',
  'settings.chooseSelectedUsers': 'Выбрать пользователей',
  'share.title': 'Поделиться постом',
  'share.noFriends': 'У вас пока нет друзей. Подпишитесь на того, кто подписан на вас, чтобы делиться постами.',
  'share.postUnavailable': 'Этот пост больше недоступен.',
  'followers.title': 'Подписчики',
  'followers.empty': 'Пока нет подписчиков',
  'followers.emptyHint': 'Когда кто-то подпишется на этого пользователя, он появится здесь.',
  'following.title': 'Подписки',
  'following.empty': 'Пока нет подписок',
  'following.emptyHint': 'Когда этот пользователь на кого-то подпишется, они появятся здесь.',
  'following.privateTitle': 'Список подписок скрыт',
  'following.privateSubtitle': 'Этот пользователь показывает свои подписки только друзьям.',
  'feed.recordVoice': 'Записать голосовое сообщение',
  'feed.voiceAdded': 'Голосовое добавлено',
  'feed.removeVoice': 'Удалить голосовое',
  'feed.voiceRecording': 'Запись...',
  'feed.voicePermissionDenied': 'Доступ к микрофону запрещён. Разрешите его в настройках браузера.',
  'feed.voiceNotSupported': 'Запись голоса не поддерживается в этом браузере.',
  'feed.voiceError': 'Не удалось загрузить голосовое сообщение.',
  'feed.voicePreview': 'Предпросмотр',
  'post.voiceComment': 'Голосовой комментарий',
  'post.addVoiceComment': 'Записать голосовой комментарий',
  'post.removeVoiceComment': 'Удалить голосовой комментарий',
  'settings.personalInfo': 'Личная информация',
  'settings.relationshipStatus': 'Семейное положение',
  'settings.relationshipPlaceholder': 'Выберите статус...',
  'settings.clearStatus': 'Очистить',
  'settings.age': 'Возраст',
  'settings.agePlaceholder': 'Введите возраст',
  'settings.ageError': 'Введите корректный возраст (1–120).',
  'settings.city': 'Город',
  'settings.cityPlaceholder': 'Введите ваш город',
  'settings.hobbies': 'Увлечения',
  'settings.hobbiesPlaceholder': 'например: Музыка, Путешествия, Фото',
  'settings.personalInfoSaved': 'Личная информация сохранена.',
  'settings.personalInfoError': 'Не удалось сохранить личную информацию.',
  'profile.personalInfo': 'Личная информация',
  'profile.relationshipStatus': 'Отношения',
  'profile.age': 'Возраст',
  'profile.city': 'Город',
  'profile.hobbies': 'Увлечения',
};

const translations: Record<Language, Translations> = { en, ru };

// ============================================================
// Context
// ============================================================

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

function getStoredLang(): Language {
  try {
    const stored = localStorage.getItem('pixo-language');
    if (stored === 'en' || stored === 'ru') return stored;
  } catch {
    // localStorage may be unavailable
  }
  return 'en';
}

function storeLang(lang: Language) {
  try {
    localStorage.setItem('pixo-language', lang);
  } catch {
    // ignore
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(getStoredLang);

  const setLang = useCallback((newLang: Language) => {
    setLangState(newLang);
    storeLang(newLang);
  }, []);

  const t = useCallback((key: TKey, vars?: Record<string, string | number>) => {
    let str = translations[lang][key] ?? translations.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return str;
  }, [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
