import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getTodayDateKey } from '../data/momentsData';
import {
  MAX_KUPIDO_LEVEL,
  REWIND_UNLOCK_LEVEL,
  getLevelForPoints,
} from '../data/roomsAndRewardsData';
import {
  blockRemoteUser,
  clearRemoteChatMessages,
  fetchRemoteDiscoverProfiles,
  fetchRemoteMatchesAndChats,
  getChatMessagePreviewText,
  isRecentlyOnline,
  parseDbChatMessage,
  recordRemoteSwipe,
  reportRemoteUser,
  sendRemoteChatMessage,
  sendRemoteChatPhoto,
  touchMyLastSeen,
  undoRemotePassSwipe,
  unmatchRemoteUser,
  updateAllowChatImagesPreference,
  upsertMyProfile,
} from '../services/kupidoService';
import { fetchFriendshipBadgeCount } from '../services/friendshipService';
import {
  ADMIN_MESSAGE_TYPE_META,
  AdminBroadcastItem,
  fetchAdminBroadcastsForUser,
  markAdminBroadcastRead,
  markAllAdminBroadcastsRead,
} from '../services/adminBroadcastService';
import {
  UserRewardsState,
  awardKupidoPoints,
  fetchMyRewards,
  updateMyRewardsEquipment,
} from '../services/roomsService';
import {
  KupidoStatusPost,
  fetchActiveStatuses,
  sendStatusReply,
} from '../services/statusService';
import { ChatMessage, DiscoverProfile, RegistrationData, calculateAge } from '../types/kupido';
import {
  AppSettings,
  applyAppearanceToDocument,
  loadAppSettings,
  saveAppSettings,
} from '../utils/appSettings';
import { KupidoLogo } from './KupidoLogo';
import {
  BlockedUsersModal,
  ConfirmActionModal,
  DeleteAccountModal,
  MatchModal,
  NotificationsModal,
  PreferencesModal,
  ProfilePreviewModal,
  ReportUserModal,
  SecurityModal,
} from './app/AppModals';
import { AdminBroadcastModal } from './app/AdminBroadcastModal';
import { EditProfileModal } from './app/EditProfileModal';
import { CompatibilityModal } from './app/CompatibilityModal';
import { DiscoverTab, DiscoveryMode } from './app/DiscoverTab';
import { FriendsTab } from './app/FriendsTab';
import { GameTab } from './app/GameTab';
import { LikesTab } from './app/LikesTab';
import { MessagesTab } from './app/MessagesTab';
import { MomentsTab } from './app/MomentsTab';
import { ProfileAvatar } from './app/ProfileAvatar';
import { ProfileTab } from './app/ProfileTab';
import { RewardsModal } from './app/RewardsModal';
import { RoomsTab } from './app/RoomsTab';
import { SecretAdmirerModal } from './app/SecretAdmirerModal';
import { SpeedDatingTab } from './app/SpeedDatingTab';
import { BlindDateTab } from './app/BlindDateTab';
import { StatusTab } from './app/StatusTab';
import { computeCompatibilityBreakdown } from '../utils/compatibility';

interface DiscoveryAppProps {
  userId: string;
  user: RegistrationData;
  initialSyncError?: string | null;
  onRetrySync?: () => void;
  onUpdateUser: (next: RegistrationData) => void;
  onLogout: () => void;
}

type AppTab =
  | 'discover'
  | 'status'
  | 'moments'
  | 'rooms'
  | 'friends'
  | 'speed_dating'
  | 'blind_date'
  | 'likes'
  | 'game'
  | 'messages'
  | 'profile';

export function DiscoveryApp({
  userId,
  user,
  initialSyncError,
  onRetrySync,
  onUpdateUser,
  onLogout,
}: DiscoveryAppProps) {
  const [activeTab, setActiveTab] = useState<AppTab>('discover');
  const [discoveryMode, setDiscoveryMode] = useState<DiscoveryMode>('for_you');

  const [dbProfiles, setDbProfiles] = useState<DiscoverProfile[]>([]);
  const [swipedIds, setSwipedIds] = useState<string[]>([]);
  const [incomingLikeIds, setIncomingLikeIds] = useState<string[]>([]);
  const [matches, setMatches] = useState<DiscoverProfile[]>([]);
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>({});

  const [isLoadingData, setIsLoadingData] = useState(true);
  const [dbError, setDbError] = useState<string | null>(initialSyncError || null);

  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);
  const [unreadByMatchId, setUnreadByMatchId] = useState<Record<string, number>>({});
  const [unreadNotifications, setUnreadNotifications] = useState(false);

  const [applyStrictFilters, setApplyStrictFilters] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const [matchPopupProfile, setMatchPopupProfile] = useState<DiscoverProfile | null>(null);
  const [previewProfile, setPreviewProfile] = useState<DiscoverProfile | null>(null);
  const [compatibilityProfile, setCompatibilityProfile] = useState<DiscoverProfile | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettings>(() => loadAppSettings(userId));
  const [showPreferences, setShowPreferences] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showSecurity, setShowSecurity] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showBlockedUsers, setShowBlockedUsers] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [showRewardsModal, setShowRewardsModal] = useState(false);
  const [showSecretAdmirers, setShowSecretAdmirers] = useState(false);
  const [secretAdmirerBanner, setSecretAdmirerBanner] = useState(false);
  const [adminBroadcasts, setAdminBroadcasts] = useState<AdminBroadcastItem[]>([]);
  const [showAdminBroadcasts, setShowAdminBroadcasts] = useState(false);
  const [selectedBroadcastId, setSelectedBroadcastId] = useState<string | null>(null);
  const [liveAdminToast, setLiveAdminToast] = useState<AdminBroadcastItem | null>(null);
  const [rewards, setRewards] = useState<UserRewardsState>(() => ({
    userId,
    points: 0,
    equippedBadge: 'curioso',
    equippedFrame: 'none',
    equippedTitle: 'Novo por aqui',
    roomHighlight: false,
  }));
  const [lastPassedProfile, setLastPassedProfile] = useState<DiscoverProfile | null>(null);
  const [rewoundProfileId, setRewoundProfileId] = useState<string | null>(null);
  const [incomingMessageToast, setIncomingMessageToast] = useState<{
    partner: DiscoverProfile;
    text: string;
    timestamp: string;
  } | null>(null);

  const [mutedMatchIds, setMutedMatchIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(`kupido_muted_${userId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [pendingConfirmAction, setPendingConfirmAction] = useState<{
    type: 'clear' | 'unmatch' | 'block';
    profile: DiscoverProfile;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [reportTargetProfile, setReportTargetProfile] = useState<DiscoverProfile | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [friendsBadgeCount, setFriendsBadgeCount] = useState(0);
  const [activeStatuses, setActiveStatuses] = useState<KupidoStatusPost[]>([]);
  const [focusedStatusId, setFocusedStatusId] = useState<string | null>(null);

  const matchesRef = useRef<DiscoverProfile[]>([]);
  const activeTabRef = useRef<AppTab>(activeTab);
  const selectedMatchIdRef = useRef<string>(selectedMatchId);
  const mobileThreadOpenRef = useRef<boolean>(mobileThreadOpen);
  const mutedMatchIdsRef = useRef<string[]>(mutedMatchIds);
  const settingsRef = useRef<AppSettings>(appSettings);
  const knownMessageIdsRef = useRef<Set<string>>(new Set());
  const knownMatchIdsRef = useRef<Set<string>>(new Set());
  const knownIncomingIdsRef = useRef<Set<string>>(new Set());
  const knownAdminBroadcastIdsRef = useRef<Set<string>>(new Set());
  const adminInitialLoadedRef = useRef(false);
  const hasInitialLoadedRef = useRef(false);

  useEffect(() => {
    setAppSettings(loadAppSettings(userId));
  }, [userId]);

  useEffect(() => {
    settingsRef.current = appSettings;
    saveAppSettings(appSettings, userId);
    applyAppearanceToDocument(appSettings);

    if (appSettings.themeMode !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSchemeChange = () => applyAppearanceToDocument(appSettings);
    mq.addEventListener('change', handleSchemeChange);
    return () => mq.removeEventListener('change', handleSchemeChange);
  }, [appSettings, userId]);

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setAppSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const refreshRewards = useCallback(async () => {
    try {
      const next = await fetchMyRewards(userId);
      setRewards(next);
    } catch {
      // ignore transient rewards load errors
    }
  }, [userId]);

  useEffect(() => {
    void refreshRewards();
    const todayKey = getTodayDateKey();
    void awardKupidoPoints(userId, 'daily_checkin', `checkin:${todayKey}`).then((res) => {
      if (res.awardedPoints > 0) {
        setRewards((prev) => ({ ...prev, points: res.totalPoints }));
        setActionFeedback(`+${res.awardedPoints} Kupido Points pela presença de hoje!`);
      }
    });

    const channel = supabase
      .channel(`kupido-rewards-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_rewards', filter: `user_id=eq.${userId}` },
        () => {
          void refreshRewards();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, refreshRewards]);

  // Real-time online presence (Supabase Realtime Presence + last_seen_at heartbeat)
  useEffect(() => {
    void touchMyLastSeen(userId);

    const presenceChannel = supabase.channel('kupido-global-presence', {
      config: { presence: { key: userId } },
    });

    const syncOnlineIds = () => {
      const state = presenceChannel.presenceState<{ user_id?: string }>();
      const next = new Set<string>();
      Object.entries(state).forEach(([key, presences]) => {
        if (key && key !== userId) {
          next.add(key);
        }
        (presences || []).forEach((item) => {
          if (item?.user_id && item.user_id !== userId) {
            next.add(item.user_id);
          }
        });
      });
      setOnlineUserIds(next);
    };

    presenceChannel
      .on('presence', { event: 'sync' }, syncOnlineIds)
      .on('presence', { event: 'join' }, syncOnlineIds)
      .on('presence', { event: 'leave' }, syncOnlineIds)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && document.visibilityState !== 'hidden') {
          void presenceChannel.track({
            user_id: userId,
            online_at: new Date().toISOString(),
          });
        }
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void touchMyLastSeen(userId);
        void presenceChannel.track({
          user_id: userId,
          online_at: new Date().toISOString(),
        });
      } else {
        void presenceChannel.untrack();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void touchMyLastSeen(userId);
      }
    }, 60000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(heartbeatTimer);
      void presenceChannel.untrack();
      void supabase.removeChannel(presenceChannel);
    };
  }, [userId]);

  // Lightweight live badge count for Modo Amizade (incoming requests + unread friend messages)
  useEffect(() => {
    const syncFriendsBadge = () => {
      void fetchFriendshipBadgeCount(userId).then((count) => {
        setFriendsBadgeCount(count);
      });
    };
    syncFriendsBadge();

    const friendsChannel = supabase
      .channel(`kupido-friends-badge-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friend_requests' },
        syncFriendsBadge
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friend_messages' },
        syncFriendsBadge
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(friendsChannel);
    };
  }, [userId]);

  const myLevel = useMemo(() => getLevelForPoints(rewards.points).current.level, [rewards.points]);

  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    selectedMatchIdRef.current = selectedMatchId;
  }, [selectedMatchId]);

  useEffect(() => {
    mobileThreadOpenRef.current = mobileThreadOpen;
  }, [mobileThreadOpen]);

  useEffect(() => {
    mutedMatchIdsRef.current = mutedMatchIds;
    try {
      window.localStorage.setItem(`kupido_muted_${userId}`, JSON.stringify(mutedMatchIds));
    } catch {
      // ignore storage errors
    }
  }, [mutedMatchIds, userId]);

  useEffect(() => {
    setDbError(initialSyncError || null);
  }, [initialSyncError]);

  const playNotificationTone = useCallback(() => {
    if (!settingsRef.current.soundEnabled) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(660, now);
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      gain1.gain.setValueAtTime(0.08, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.3);
      osc1.onended = () => {
        void ctx.close();
      };
    } catch {
      // Ignore Web Audio restrictions when autoplay isn't unlocked yet
    }
  }, []);

  const isCurrentlyViewingChat = useCallback((partnerId: string) => {
    if (activeTabRef.current !== 'messages') return false;
    if (selectedMatchIdRef.current !== partnerId) return false;
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return mobileThreadOpenRef.current;
    }
    return true;
  }, []);

  const markConversationSeen = useCallback(
    (partnerId: string, thread: ChatMessage[]) => {
      const lastMsg = thread[thread.length - 1];
      if (lastMsg) {
        try {
          window.localStorage.setItem(`kupido_seen_msg_${userId}_${partnerId}`, lastMsg.id);
        } catch {
          // ignore storage errors
        }
      }
      setUnreadByMatchId((prev) => (prev[partnerId] ? { ...prev, [partnerId]: 0 } : prev));
    },
    [userId]
  );

  const loadFromDatabase = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoadingData(true);
        setDbError(null);
      }
      try {
        const [
          {
            profiles,
            swipedIds: remoteSwiped,
            incomingLikeIds: remoteIncoming,
            lastPassedId: remoteLastPassedId,
          },
          { matches: remoteMatches, chats: remoteChats },
        ] = await Promise.all([
          fetchRemoteDiscoverProfiles(userId, user.city || 'Maputo'),
          fetchRemoteMatchesAndChats(userId, user.city || 'Maputo'),
        ]);

        const newlyArrivedAlerts: { partner: DiscoverProfile; msg: ChatMessage }[] = [];
        const initialUnread: Record<string, number> = {};

        remoteMatches.forEach((partner) => {
          const thread = remoteChats[partner.id] || [];
          let lastSeenId: string | null = null;
          try {
            lastSeenId = window.localStorage.getItem(`kupido_seen_msg_${userId}_${partner.id}`);
          } catch {
            lastSeenId = null;
          }

          if (!hasInitialLoadedRef.current) {
            thread.forEach((m) => knownMessageIdsRef.current.add(m.id));
            const lastMsg = thread[thread.length - 1];
            if (lastMsg && lastMsg.sender === 'them' && lastMsg.id !== lastSeenId) {
              const seenIdx = lastSeenId ? thread.findIndex((m) => m.id === lastSeenId) : -1;
              const unseenFromThem = (seenIdx >= 0 ? thread.slice(seenIdx + 1) : thread).filter(
                (m) => m.sender === 'them'
              ).length;
              if (unseenFromThem > 0) {
                initialUnread[partner.id] = unseenFromThem;
              }
            }
          } else {
            thread.forEach((m) => {
              if (!knownMessageIdsRef.current.has(m.id)) {
                knownMessageIdsRef.current.add(m.id);
                if (
                  m.sender === 'them' &&
                  !isCurrentlyViewingChat(partner.id) &&
                  !mutedMatchIdsRef.current.includes(partner.id)
                ) {
                  newlyArrivedAlerts.push({ partner, msg: m });
                }
              }
            });
          }
        });

        const newlyMatchedRemote: DiscoverProfile[] = [];
        const matchedPartnerIds = new Set(remoteMatches.map((m) => m.id));
        if (!hasInitialLoadedRef.current) {
          remoteMatches.forEach((m) => knownMatchIdsRef.current.add(m.id));
          remoteIncoming.forEach((id) => knownIncomingIdsRef.current.add(id));
          hasInitialLoadedRef.current = true;
          if (Object.keys(initialUnread).length > 0) {
            setUnreadByMatchId((prev) => ({ ...initialUnread, ...prev }));
          }
          if (remoteIncoming.some((id) => !matchedPartnerIds.has(id))) {
            setSecretAdmirerBanner(true);
          }
        } else {
          remoteMatches.forEach((m) => {
            if (!knownMatchIdsRef.current.has(m.id)) {
              knownMatchIdsRef.current.add(m.id);
              newlyMatchedRemote.push(m);
            }
          });
          let hasNewSecretAdmirer = false;
          remoteIncoming.forEach((id) => {
            if (!knownIncomingIdsRef.current.has(id)) {
              knownIncomingIdsRef.current.add(id);
              if (!matchedPartnerIds.has(id)) {
                hasNewSecretAdmirer = true;
              }
            }
          });
          if (hasNewSecretAdmirer) {
            setUnreadNotifications(true);
            setSecretAdmirerBanner(true);
            playNotificationTone();
          }
          if (newlyArrivedAlerts.length > 0) {
          setUnreadByMatchId((prev) => {
            const next = { ...prev };
            newlyArrivedAlerts.forEach(({ partner }) => {
              next[partner.id] = (next[partner.id] || 0) + 1;
            });
            return next;
          });
          const latest = newlyArrivedAlerts[newlyArrivedAlerts.length - 1];
          setUnreadNotifications(true);
          if (settingsRef.current.messageToastsEnabled) {
            setIncomingMessageToast({
              partner: latest.partner,
              text: getChatMessagePreviewText(latest.msg),
              timestamp: latest.msg.timestamp,
            });
          }
            playNotificationTone();
          }
          if (newlyMatchedRemote.length > 0) {
            setUnreadNotifications(true);
            if (activeTabRef.current !== 'game' && activeTabRef.current !== 'speed_dating') {
              setMatchPopupProfile(newlyMatchedRemote[0]);
              playNotificationTone();
            }
          }
        }

        setDbProfiles(profiles);
        setSwipedIds(remoteSwiped);
        setIncomingLikeIds(remoteIncoming);
        setMatches(remoteMatches);
        setChats(remoteChats);
        const restoredLastPassed =
          remoteLastPassedId && !matchedPartnerIds.has(remoteLastPassedId)
            ? profiles.find((p) => p.id === remoteLastPassedId) || null
            : null;
        setLastPassedProfile((curr) => curr ?? restoredLastPassed);
        if (!silent) {
          setUnreadNotifications(
            remoteIncoming.length > 0 || Object.keys(initialUnread).length > 0
          );
        }
        setSelectedMatchId((curr) => {
          if (curr && remoteMatches.some((m) => m.id === curr)) return curr;
          return remoteMatches[0]?.id || '';
        });
      } catch (err) {
        if (!silent) {
          setDbError(
            err instanceof Error
              ? err.message
              : 'Erro ao carregar informações da base de dados.'
          );
        }
      } finally {
        if (!silent) {
          setIsLoadingData(false);
        }
      }
    },
    [userId, user.city, isCurrentlyViewingChat, playNotificationTone]
  );

  useEffect(() => {
    void loadFromDatabase(false);

    const channel = supabase
      .channel(`kupido-live-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload: { new: Record<string, unknown> }) => {
          const msg = payload.new as {
            id: string;
            match_id: string;
            sender_id: string;
            content: string;
            created_at: string;
            media_url?: string | null;
            media_expires_at?: string | null;
          };
          if (msg.sender_id === userId) return;
          if (knownMessageIdsRef.current.has(msg.id)) return;
          knownMessageIdsRef.current.add(msg.id);

          const partner = matchesRef.current.find((m) => m.matchId === msg.match_id);
          if (!partner) {
            void loadFromDatabase(true);
            return;
          }

          const newMsg = parseDbChatMessage(msg, userId).message;

          setChats((prev) => {
            const existing = prev[partner.id] || [];
            if (existing.some((x) => x.id === msg.id)) return prev;
            return {
              ...prev,
              [partner.id]: [...existing, newMsg],
            };
          });

          if (isCurrentlyViewingChat(partner.id)) {
            try {
              window.localStorage.setItem(`kupido_seen_msg_${userId}_${partner.id}`, msg.id);
            } catch {
              // ignore
            }
          } else {
            setUnreadByMatchId((prev) => ({
              ...prev,
              [partner.id]: (prev[partner.id] || 0) + 1,
            }));
            if (!mutedMatchIdsRef.current.includes(partner.id)) {
              setUnreadNotifications(true);
              if (settingsRef.current.messageToastsEnabled) {
                setIncomingMessageToast({
                  partner,
                  text: getChatMessagePreviewText(newMsg),
                  timestamp: newMsg.timestamp,
                });
              }
              playNotificationTone();
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        () => {
          void loadFromDatabase(true);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles' },
        (payload: { new: Record<string, unknown> }) => {
          const updated = payload.new as { id?: string; allow_chat_images?: boolean };
          if (!updated?.id || updated.id === userId) return;
          if (typeof updated.allow_chat_images !== 'boolean') return;
          const allow = updated.allow_chat_images;
          setMatches((prev) =>
            prev.map((m) => (m.id === updated.id ? { ...m, allowChatImages: allow } : m))
          );
          setDbProfiles((prev) =>
            prev.map((p) => (p.id === updated.id ? { ...p, allowChatImages: allow } : p))
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'messages' },
        () => {
          void loadFromDatabase(true);
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'swipes', filter: `swiped_id=eq.${userId}` },
        (payload: { new: Record<string, unknown> }) => {
          const swipe = payload.new as { liked?: boolean };
          if (swipe?.liked) {
            void loadFromDatabase(true);
          }
        }
      )
      .subscribe();

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadFromDatabase(true);
      }
    }, 10000);

    return () => {
      window.clearInterval(pollInterval);
      void supabase.removeChannel(channel);
    };
  }, [userId, loadFromDatabase, isCurrentlyViewingChat, playNotificationTone]);

  // Official Kupido Admin Broadcasts (fetch, audience filtering, realtime updates, read tracking)
  const loadAdminBroadcasts = useCallback(async () => {
    try {
      const items = await fetchAdminBroadcastsForUser(userId, user.gender);
      setAdminBroadcasts(items);

      if (!adminInitialLoadedRef.current) {
        items.forEach((b) => knownAdminBroadcastIdsRef.current.add(b.id));
        adminInitialLoadedRef.current = true;
        const firstUnread = items
          .filter((b) => !b.isRead)
          .sort(
            (a, b) =>
              ADMIN_MESSAGE_TYPE_META[b.messageType].priority -
              ADMIN_MESSAGE_TYPE_META[a.messageType].priority
          )[0];
        if (firstUnread) {
          setUnreadNotifications(true);
          setLiveAdminToast(firstUnread);
        }
        return;
      }

      const newlyArrived = items.filter(
        (b) => !b.isRead && !knownAdminBroadcastIdsRef.current.has(b.id)
      );
      items.forEach((b) => knownAdminBroadcastIdsRef.current.add(b.id));

      if (newlyArrived.length > 0) {
        setUnreadNotifications(true);
        setLiveAdminToast(newlyArrived[0]);
        playNotificationTone();
      }
    } catch {
      // ignore transient errors so user discovery continues smoothly
    }
  }, [userId, user.gender, playNotificationTone]);

  useEffect(() => {
    adminInitialLoadedRef.current = false;
    knownAdminBroadcastIdsRef.current = new Set();
    void loadAdminBroadcasts();

    const adminChannel = supabase
      .channel(`kupido-admin-broadcasts-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_broadcasts' },
        () => {
          void loadAdminBroadcasts();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'admin_broadcast_reads',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void loadAdminBroadcasts();
        }
      )
      .subscribe();

    const adminPollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadAdminBroadcasts();
      }
    }, 10000);

    return () => {
      window.clearInterval(adminPollTimer);
      void supabase.removeChannel(adminChannel);
    };
  }, [userId, loadAdminBroadcasts]);

  const handleOpenAdminBroadcasts = useCallback((broadcastId?: string) => {
    setLiveAdminToast(null);
    setSelectedBroadcastId(broadcastId || null);
    setShowAdminBroadcasts(true);
  }, []);

  const handleMarkBroadcastRead = useCallback(
    (broadcastId: string) => {
      const nowIso = new Date().toISOString();
      setAdminBroadcasts((prev) =>
        prev.map((b) => (b.id === broadcastId ? { ...b, isRead: true, readAt: nowIso } : b))
      );
      setLiveAdminToast((curr) => (curr?.id === broadcastId ? null : curr));
      void markAdminBroadcastRead(broadcastId, userId);
    },
    [userId]
  );

  const handleMarkAllBroadcastsRead = useCallback(() => {
    const unreadIds = adminBroadcasts.filter((b) => !b.isRead).map((b) => b.id);
    if (unreadIds.length === 0) return;
    const nowIso = new Date().toISOString();
    setAdminBroadcasts((prev) =>
      prev.map((b) => (b.isRead ? b : { ...b, isRead: true, readAt: nowIso }))
    );
    setLiveAdminToast(null);
    void markAllAdminBroadcastsRead(unreadIds, userId);
  }, [adminBroadcasts, userId]);

  // Auto-clear toast after 6 seconds
  useEffect(() => {
    if (!incomingMessageToast) return;
    const timer = window.setTimeout(() => setIncomingMessageToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [incomingMessageToast]);

  // Auto-clear live admin toast after 10 seconds
  useEffect(() => {
    if (!liveAdminToast) return;
    const timer = window.setTimeout(() => setLiveAdminToast(null), 10000);
    return () => window.clearTimeout(timer);
  }, [liveAdminToast]);

  // Auto-clear secret admirer notification banner after 9 seconds
  useEffect(() => {
    if (!secretAdmirerBanner) return;
    const timer = window.setTimeout(() => setSecretAdmirerBanner(false), 9000);
    return () => window.clearTimeout(timer);
  }, [secretAdmirerBanner]);

  // Auto-clear transient action feedback after 4 seconds
  useEffect(() => {
    if (!actionFeedback) return;
    const timer = window.setTimeout(() => setActionFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [actionFeedback]);

  // Mark currently active thread as seen when user switches to it
  useEffect(() => {
    if (activeTab !== 'messages' || !selectedMatchId) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768 && !mobileThreadOpen) return;
    const thread = chats[selectedMatchId] || [];
    if (thread.length > 0 || unreadByMatchId[selectedMatchId]) {
      markConversationSeen(selectedMatchId, thread);
    }
  }, [activeTab, selectedMatchId, mobileThreadOpen, chats, unreadByMatchId, markConversationSeen]);

  const getCompatibility = (profile: DiscoverProfile) => {
    return computeCompatibilityBreakdown(user, profile).total;
  };

  const checkIsOnline = useCallback(
    (profile: DiscoverProfile): boolean => {
      if (onlineUserIds.has(profile.id)) return true;
      return isRecentlyOnline(profile.lastSeenAt);
    },
    [onlineUserIds]
  );

  const matchesWithPresence = useMemo(
    () => matches.map((m) => ({ ...m, isOnline: checkIsOnline(m) })),
    [matches, checkIsOnline]
  );

  const matchedIdSet = useMemo(() => new Set(matches.map((m) => m.id)), [matches]);

  const matchesGenderPreference = (profile: DiscoverProfile): boolean => {
    if (user.interestedIn === 'Ambos') return true;
    const isMale = profile.rawGender
      ? profile.rawGender === 'Masculino'
      : profile.gender === 'Homem';
    const isFemale = profile.rawGender
      ? profile.rawGender === 'Feminino'
      : profile.gender === 'Mulher';

    if (user.interestedIn === 'Homens') return isMale;
    if (user.interestedIn === 'Mulheres') return isFemale;
    return true;
  };

  const filteredDiscoverProfiles = useMemo(() => {
    const highCompatEnabled = myLevel >= 3 && appSettings.highCompatOnly;
    const base = dbProfiles
      .filter((p) => {
        if (p.id !== rewoundProfileId && swipedIds.includes(p.id)) return false;
        if (matchedIdSet.has(p.id)) return false;
        if (!matchesGenderPreference(p)) return false;
        if (highCompatEnabled && getCompatibility(p) < 80) return false;
        if (!applyStrictFilters) return true;
        const ageMatch = p.age >= user.minAge && p.age <= user.maxAge;
        const distMatch = p.distanceKm <= user.maxDistanceKm;
        return ageMatch && distMatch;
      })
      .map((p) => ({ ...p, isOnline: checkIsOnline(p) }));

    const sorted =
      discoveryMode === 'nearby'
        ? [...base].sort((a, b) => a.distanceKm - b.distanceKm)
        : discoveryMode === 'trending'
          ? [...base].sort((a, b) => Number(b.likesUser) - Number(a.likesUser))
          : [...base].sort((a, b) => getCompatibility(b) - getCompatibility(a));

    if (appSettings.preferOnline) {
      sorted.sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)));
    }

    if (rewoundProfileId) {
      const idx = sorted.findIndex((p) => p.id === rewoundProfileId);
      if (idx > 0) {
        const [rewound] = sorted.splice(idx, 1);
        sorted.unshift(rewound);
      }
    }

    return sorted;
  }, [
    dbProfiles,
    swipedIds,
    rewoundProfileId,
    matchedIdSet,
    applyStrictFilters,
    discoveryMode,
    myLevel,
    appSettings.highCompatOnly,
    appSettings.preferOnline,
    checkIsOnline,
    user.interestedIn,
    user.minAge,
    user.maxAge,
    user.maxDistanceKm,
    user.interests,
    user.lookingFor,
  ]);

  const onlineDiscoverCount = useMemo(
    () => filteredDiscoverProfiles.filter((p) => p.isOnline).length,
    [filteredDiscoverProfiles]
  );

  const currentProfile = filteredDiscoverProfiles[0] || null;

  const dailyPicks = useMemo(() => {
    return dbProfiles
      .filter(
        (p) =>
          !matchedIdSet.has(p.id) &&
          !swipedIds.includes(p.id) &&
          matchesGenderPreference(p)
      )
      .map((p) => ({ ...p, isOnline: checkIsOnline(p) }))
      .sort((a, b) => getCompatibility(b) - getCompatibility(a))
      .slice(0, 4);
  }, [
    dbProfiles,
    matchedIdSet,
    swipedIds,
    checkIsOnline,
    user.interestedIn,
    user.interests,
    user.lookingFor,
  ]);

  const likedYouProfiles = useMemo(() => {
    const incomingSet = new Set(incomingLikeIds);
    return dbProfiles
      .filter(
        (p) =>
          incomingSet.has(p.id) &&
          !matchedIdSet.has(p.id) &&
          matchesGenderPreference(p)
      )
      .map((p) => ({ ...p, isOnline: checkIsOnline(p) }));
  }, [dbProfiles, incomingLikeIds, matchedIdSet, checkIsOnline, user.interestedIn]);

  const secretAdmirerCandidates = useMemo(() => {
    return dbProfiles
      .filter((p) => !matchedIdSet.has(p.id) && matchesGenderPreference(p))
      .map((p) => ({ ...p, isOnline: checkIsOnline(p) }));
  }, [dbProfiles, matchedIdSet, checkIsOnline, user.interestedIn]);

  const knownStatusProfiles = useMemo(() => {
    const map = new Map<string, DiscoverProfile>();
    matchesWithPresence.forEach((p) => map.set(p.id, p));
    dbProfiles.forEach((p) => {
      if (!map.has(p.id)) map.set(p.id, { ...p, isOnline: checkIsOnline(p) });
    });
    return Array.from(map.values());
  }, [matchesWithPresence, dbProfiles, checkIsOnline]);

  const knownStatusProfilesMap = useMemo(() => {
    const rec: Record<string, DiscoverProfile> = {};
    knownStatusProfiles.forEach((p) => {
      rec[p.id] = p;
    });
    return rec;
  }, [knownStatusProfiles]);

  const statusUserRef = useRef(user);
  statusUserRef.current = user;
  const knownStatusProfilesMapRef = useRef(knownStatusProfilesMap);
  knownStatusProfilesMapRef.current = knownStatusProfilesMap;

  const loadBackgroundStatuses = useCallback(async () => {
    try {
      const res = await fetchActiveStatuses(
        userId,
        statusUserRef.current,
        knownStatusProfilesMapRef.current
      );
      setActiveStatuses(res.statuses);
    } catch {
      // ignore transient status load errors
    }
  }, [userId]);

  useEffect(() => {
    void loadBackgroundStatuses();
    const channel = supabase
      .channel(`kupido-bg-statuses-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_statuses' }, () => {
        void loadBackgroundStatuses();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, loadBackgroundStatuses]);

  const livePreviewProfile = useMemo(() => {
    if (!previewProfile) return null;
    if (previewProfile.id === userId) return previewProfile;
    return { ...previewProfile, isOnline: checkIsOnline(previewProfile) };
  }, [previewProfile, userId, checkIsOnline]);

  const totalUnreadChats = useMemo(
    () => Object.values(unreadByMatchId).reduce((acc, n) => acc + n, 0),
    [unreadByMatchId]
  );

  const unreadAdminCount = useMemo(
    () => adminBroadcasts.filter((b) => !b.isRead).length,
    [adminBroadcasts]
  );

  useEffect(() => {
    const totalAlerts = totalUnreadChats + unreadAdminCount;
    if (totalAlerts > 0) {
      document.title = `(${totalAlerts}) Nova mensagem — Kupido`;
    } else {
      document.title = 'Kupido — Encontre quem combina com o seu ritmo';
    }
    return () => {
      document.title = 'Kupido — Encontre quem combina com o seu ritmo';
    };
  }, [totalUnreadChats, unreadAdminCount]);

  const handleDecision = async (
    profile: DiscoverProfile,
    liked: boolean,
    isSuper = false,
    suppressMatchPopup = false
  ): Promise<{ isMatch: boolean; matchId?: string; error?: string }> => {
    const firstName = profile.name.split(' ')[0];
    setDbError(null);
    setSwipedIds((prev) => (prev.includes(profile.id) ? prev : [...prev, profile.id]));
    if (rewoundProfileId === profile.id) {
      setRewoundProfileId(null);
    }

    try {
      const result = await recordRemoteSwipe(userId, profile.id, liked, isSuper);
      if (!liked) {
        setLastPassedProfile(profile);
        setActionFeedback(`Perfil de ${firstName} passado.`);
      } else {
        setLastPassedProfile((curr) => (curr?.id === profile.id ? null : curr));
        if (isSuper) {
          setActionFeedback(`Super Like guardado para ${firstName}!`);
        } else {
          setActionFeedback(`Like guardado para ${firstName}!`);
        }
      }

      if (result.isMatch) {
        knownMatchIdsRef.current.add(profile.id);
        const matchedEntry: DiscoverProfile = { ...profile, matchId: result.matchId };
        setMatches((prev) =>
          prev.some((m) => m.id === profile.id) ? prev : [matchedEntry, ...prev]
        );
        setUnreadByMatchId((prev) => ({ ...prev, [profile.id]: 1 }));
        if (!suppressMatchPopup) {
          setMatchPopupProfile(matchedEntry);
        }
      }
      return { isMatch: Boolean(result.isMatch), matchId: result.matchId };
    } catch (err) {
      setSwipedIds((prev) => prev.filter((id) => id !== profile.id));
      const msg =
        err instanceof Error ? err.message : 'Não foi possível guardar a ação na base de dados.';
      setDbError(msg);
      return { isMatch: false, error: msg };
    }
  };

  const handleRewindLastPass = useCallback(() => {
    if (myLevel < REWIND_UNLOCK_LEVEL) {
      setShowRewardsModal(true);
      return;
    }
    if (!lastPassedProfile) return;
    const target = lastPassedProfile;
    setLastPassedProfile(null);
    setRewoundProfileId(target.id);
    setSwipedIds((prev) => prev.filter((id) => id !== target.id));
    setActionFeedback(`Perfil de ${target.name.split(' ')[0]} recuperado!`);
    void undoRemotePassSwipe(userId, target.id);
  }, [myLevel, lastPassedProfile, userId]);

  const handleGameMatched = useCallback(
    (partner: DiscoverProfile) => {
      knownMatchIdsRef.current.add(partner.id);
      setMatches((prev) => (prev.some((m) => m.id === partner.id) ? prev : [partner, ...prev]));
      setUnreadNotifications(true);
      setActionFeedback(`Match automático no jogo com ${partner.name.split(' ')[0]}!`);
      void awardKupidoPoints(userId, 'win_game', `win_game:${partner.id}`).then((res) => {
        if (res.awardedPoints > 0) {
          void refreshRewards();
        }
      });
      void loadFromDatabase(true);
    },
    [userId, loadFromDatabase, refreshRewards]
  );

  const handleSpeedMatched = useCallback(
    (partner: DiscoverProfile) => {
      knownMatchIdsRef.current.add(partner.id);
      setMatches((prev) => (prev.some((m) => m.id === partner.id) ? prev : [partner, ...prev]));
      setUnreadNotifications(true);
      setActionFeedback(`Match no Speed Dating com ${partner.name.split(' ')[0]}!`);
      void awardKupidoPoints(userId, 'win_game', `win_game:${partner.id}`).then((res) => {
        if (res.awardedPoints > 0) {
          void refreshRewards();
        }
      });
      void loadFromDatabase(true);
    },
    [userId, loadFromDatabase, refreshRewards]
  );

  const handleBlindMatched = useCallback(
    (partner: DiscoverProfile) => {
      knownMatchIdsRef.current.add(partner.id);
      setMatches((prev) => (prev.some((m) => m.id === partner.id) ? prev : [partner, ...prev]));
      setUnreadNotifications(true);
      setActionFeedback(
        `Perfis revelados! Novo match com ${partner.name.split(' ')[0]} em Conhecer às cegas.`
      );
      void loadFromDatabase(true);
    },
    [loadFromDatabase]
  );

  const handleSendMessage = async (match: DiscoverProfile, text: string) => {
    if (!match.matchId) {
      setDbError('Este match ainda não possui identificador válido na base de dados.');
      return;
    }
    setDbError(null);
    setUnreadByMatchId((prev) => ({ ...prev, [match.id]: 0 }));

    try {
      const saved = await sendRemoteChatMessage(match.matchId, userId, text);
      knownMessageIdsRef.current.add(saved.id);
      try {
        window.localStorage.setItem(`kupido_seen_msg_${userId}_${match.id}`, saved.id);
      } catch {
        // ignore
      }
      setChats((prev) => ({
        ...prev,
        [match.id]: [...(prev[match.id] || []), saved],
      }));
    } catch (err) {
      setDbError(
        err instanceof Error ? err.message : 'Não foi possível enviar a mensagem para a base de dados.'
      );
    }
  };

  const handleSendPhoto = async (
    match: DiscoverProfile,
    photoDataUrl: string,
    caption = ''
  ): Promise<boolean> => {
    if (!match.matchId) {
      setDbError('Este match ainda não possui identificador válido na base de dados.');
      return false;
    }
    if (!match.allowChatImages) {
      setActionFeedback(`${match.name.split(' ')[0]} não aceita receber imagens nas mensagens.`);
      return false;
    }
    setDbError(null);
    setUnreadByMatchId((prev) => ({ ...prev, [match.id]: 0 }));

    try {
      const saved = await sendRemoteChatPhoto(
        match.matchId,
        userId,
        match.id,
        photoDataUrl,
        caption
      );
      knownMessageIdsRef.current.add(saved.id);
      try {
        window.localStorage.setItem(`kupido_seen_msg_${userId}_${match.id}`, saved.id);
      } catch {
        // ignore
      }
      setChats((prev) => ({
        ...prev,
        [match.id]: [...(prev[match.id] || []), saved],
      }));
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Não foi possível enviar a foto para a base de dados.';
      setDbError(message);
      if (message.toLowerCase().includes('não aceita receber imagens')) {
        setMatches((prev) =>
          prev.map((m) => (m.id === match.id ? { ...m, allowChatImages: false } : m))
        );
      }
      return false;
    }
  };

  const handleToggleAllowChatImages = async () => {
    const nextAllow = !Boolean(user.allowChatImages);
    onUpdateUser({ ...user, allowChatImages: nextAllow });
    try {
      const res = await updateAllowChatImagesPreference(userId, nextAllow);
      if (!res.syncedToDb) {
        setActionFeedback(
          'Preferência alterada localmente. Atualize a coluna allow_chat_images no Supabase para sincronizar.'
        );
      } else {
        setActionFeedback(
          nextAllow
            ? 'Recebimento de fotos temporárias (24h) ativado no chat.'
            : 'Recebimento de fotos nas mensagens desativado.'
        );
      }
    } catch (err) {
      onUpdateUser({ ...user, allowChatImages: !nextAllow });
      setDbError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar a preferência de fotos.'
      );
    }
  };

  const handleSaveUserProfile = async (next: RegistrationData) => {
    setDbError(null);
    const saved = await upsertMyProfile(userId, next);
    onUpdateUser(saved);
  };

  const removeMatchLocally = (partnerId: string, alsoRemoveProfile = false) => {
    setMatches((prev) => {
      const remaining = prev.filter((m) => m.id !== partnerId);
      setSelectedMatchId((curr) =>
        curr === partnerId ? remaining[0]?.id || '' : curr
      );
      return remaining;
    });
    setChats((prev) => {
      const next = { ...prev };
      delete next[partnerId];
      return next;
    });
    setUnreadByMatchId((prev) => {
      if (!(partnerId in prev)) return prev;
      const next = { ...prev };
      delete next[partnerId];
      return next;
    });
    if (alsoRemoveProfile) {
      setDbProfiles((prev) => prev.filter((p) => p.id !== partnerId));
      setIncomingLikeIds((prev) => prev.filter((id) => id !== partnerId));
    }
    setSwipedIds((prev) => (prev.includes(partnerId) ? prev : [...prev, partnerId]));
    setMobileThreadOpen(false);
    setPreviewProfile((curr) => (curr?.id === partnerId ? null : curr));
  };

  const handleToggleMute = (match: DiscoverProfile) => {
    const partnerFirst = match.name.split(' ')[0];
    setMutedMatchIds((prev) => {
      const alreadyMuted = prev.includes(match.id);
      const next = alreadyMuted ? prev.filter((id) => id !== match.id) : [...prev, match.id];
      setActionFeedback(
        alreadyMuted
          ? `Notificações reativadas para ${partnerFirst}.`
          : `Notificações silenciadas para ${partnerFirst}.`
      );
      return next;
    });
  };

  const handleConfirmChatAction = async () => {
    if (!pendingConfirmAction) return;
    const { type, profile } = pendingConfirmAction;
    const partnerFirst = profile.name.split(' ')[0];
    setConfirmBusy(true);
    setDbError(null);

    try {
      if (type === 'clear') {
        await clearRemoteChatMessages(userId, profile.id, profile.matchId);
        setChats((prev) => ({ ...prev, [profile.id]: [] }));
        setUnreadByMatchId((prev) => ({ ...prev, [profile.id]: 0 }));
        setActionFeedback(`Mensagens com ${partnerFirst} limpas.`);
      } else if (type === 'unmatch') {
        await unmatchRemoteUser(userId, profile.id, profile.matchId);
        removeMatchLocally(profile.id, false);
        setActionFeedback(`Match com ${partnerFirst} desfeito.`);
      } else if (type === 'block') {
        await blockRemoteUser(userId, profile.id, profile.matchId);
        removeMatchLocally(profile.id, true);
        setActionFeedback(`${partnerFirst} foi bloqueado(a) com sucesso.`);
      }
      setPendingConfirmAction(null);
    } catch (err) {
      setDbError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a ação solicitada.'
      );
      setPendingConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleSubmitReport = async (
    profile: DiscoverProfile,
    reason: string,
    details: string,
    alsoBlock: boolean
  ) => {
    const partnerFirst = profile.name.split(' ')[0];
    await reportRemoteUser(userId, profile.id, reason, details);
    if (alsoBlock) {
      await blockRemoteUser(userId, profile.id, profile.matchId);
      removeMatchLocally(profile.id, true);
      setActionFeedback(
        `Denúncia enviada e ${partnerFirst} foi bloqueado(a).`
      );
    } else {
      setActionFeedback(
        `Denúncia contra ${partnerFirst} enviada para análise.`
      );
    }
  };

  const openMessagesFor = (matchId?: string) => {
    setIncomingMessageToast(null);
    if (matchId) {
      setSelectedMatchId(matchId);
      markConversationSeen(matchId, chats[matchId] || []);
      setMobileThreadOpen(true);
    } else {
      setMobileThreadOpen(false);
    }
    setActiveTab('messages');
  };

  const handleOpenStatusTab = (statusId?: string) => {
    setFocusedStatusId(statusId || null);
    setActiveTab('status');
  };

  const handleStartStatusConversation = async (
    author: DiscoverProfile,
    status: KupidoStatusPost,
    messageText: string,
    isAnonymous: boolean
  ): Promise<{ ok: boolean; openedMessages?: boolean; message?: string }> => {
    const trimmed = messageText.trim();
    if (!trimmed) {
      return { ok: false, message: 'Escreve uma mensagem para iniciar conversa.' };
    }

    const first = author.name.split(' ')[0];
    try {
      await sendStatusReply(userId, status, trimmed, {
        isAnonymous,
        startedConversation: true,
      });
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Não foi possível enviar a resposta ao Status.',
      };
    }

    if (isAnonymous) {
      return {
        ok: true,
        openedMessages: false,
        message: `Conversa anónima iniciada com ${first}! A tua identidade permanece oculta.`,
      };
    }

    const existingMatch = matches.find((m) => m.id === author.id);
    const introMsg = `Sobre o teu Status (${status.moodEmoji} ${status.availability}): ${trimmed}`;

    if (existingMatch && existingMatch.matchId) {
      try {
        const saved = await sendRemoteChatMessage(existingMatch.matchId, userId, introMsg);
        knownMessageIdsRef.current.add(saved.id);
        setChats((prev) => ({
          ...prev,
          [existingMatch.id]: [...(prev[existingMatch.id] || []), saved],
        }));
        openMessagesFor(existingMatch.id);
        return {
          ok: true,
          openedMessages: true,
          message: `Conversa iniciada no Chat com ${first}!`,
        };
      } catch {
        openMessagesFor(existingMatch.id);
        return { ok: true, openedMessages: true };
      }
    }

    try {
      const decision = await handleDecision(author, true, false, true);
      if (decision.isMatch && decision.matchId) {
        const saved = await sendRemoteChatMessage(decision.matchId, userId, introMsg);
        knownMessageIdsRef.current.add(saved.id);
        setChats((prev) => ({
          ...prev,
          [author.id]: [...(prev[author.id] || []), saved],
        }));
        openMessagesFor(author.id);
        return {
          ok: true,
          openedMessages: true,
          message: `Match! Conversa aberta diretamente nas Mensagens com ${first}.`,
        };
      }
    } catch {
      // Status reply already succeeded even if swipe didn't complete
    }

    return {
      ok: true,
      openedMessages: false,
      message: `Conversa iniciada a partir do Status de ${first}! Também enviámos o teu interesse.`,
    };
  };

  const handlePreviewSelf = () => {
    const photos = [user.profilePhoto, ...user.galleryPhotos].filter(
      (item): item is string => Boolean(item)
    );
    const selfProfile: DiscoverProfile = {
      id: userId,
      name: user.displayName || user.fullName || 'Membro',
      age: appSettings.showAge ? calculateAge(user.dob) : 0,
      city: user.city || 'Maputo',
      country: user.country,
      distanceKm: 0,
      bio: user.bio || 'Sem biografia adicionada.',
      profession: user.profession || 'Membro Kupido',
      education: user.education,
      lookingFor: user.lookingFor,
      interestedIn: user.interestedIn,
      minAge: user.minAge,
      maxAge: user.maxAge,
      maxDistanceKm: user.maxDistanceKm,
      personality: user.personality,
      hasChildren: user.hasChildren,
      smokes: user.smokes,
      drinks: user.drinks,
      interests: user.interests,
      languages: user.languages.length ? user.languages : ['Português'],
      gender: user.gender === 'Masculino' ? 'Homem' : 'Mulher',
      rawGender: user.gender,
      photoUrl: photos[0] || null,
      photos,
      accentTone: 'rose',
      likesUser: false,
      initialMessage: '',
    };
    setPreviewProfile(selfProfile);
  };

  const firstName = (user.displayName || user.fullName || 'Kupido').trim().split(' ')[0];

  const headerInfo: Record<AppTab, { title: string; subtitle: string; icon: 'tune' | 'settings' }> = {
    discover: {
      title: `Olá, ${firstName}`,
      subtitle: `${user.city || 'Maputo'} · ${user.maxDistanceKm} km`,
      icon: 'tune',
    },
    status: {
      title: 'Status 24h',
      subtitle: '',
      icon: 'tune',
    },
    moments: {
      title: 'Momentos',
      subtitle: '',
      icon: 'tune',
    },
    rooms: {
      title: 'Salas',
      subtitle: '',
      icon: 'tune',
    },
    friends: {
      title: 'Amizade',
      subtitle: '',
      icon: 'tune',
    },
    speed_dating: {
      title: 'Speed Dating',
      subtitle: '',
      icon: 'tune',
    },
    blind_date: {
      title: 'Conhecer às cegas',
      subtitle: '',
      icon: 'tune',
    },
    likes: {
      title: 'Likes',
      subtitle: `${likedYouProfiles.length} ${likedYouProfiles.length === 1 ? 'curtiu-te' : 'curtiram-te'}`,
      icon: 'tune',
    },
    game: {
      title: 'Jogos',
      subtitle: '',
      icon: 'tune',
    },
    messages: {
      title: 'Mensagens',
      subtitle:
        totalUnreadChats > 0
          ? `${totalUnreadChats} ${totalUnreadChats === 1 ? 'não lida' : 'não lidas'}`
          : `${matches.length} matches`,
      icon: 'tune',
    },
    profile: {
      title: 'Meu Perfil',
      subtitle: '',
      icon: 'settings',
    },
  };

  const currentHeader = headerInfo[activeTab];

  return (
    <div className="min-h-[100dvh] bg-light-background dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface flex flex-col transition-colors">
      {/* Mobile Compact Header (56px) */}
      <header className="md:hidden sticky top-0 z-30 h-14 bg-light-background/90 dark:bg-dark-background/90 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <KupidoLogo className="w-8 h-8 rounded-[10px] shrink-0 shadow-xs" />
          <div className="flex flex-col min-w-0">
            <span className="font-headline text-[15.5px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
              {currentHeader.title}
            </span>
            {currentHeader.subtitle && (
              <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                {currentHeader.subtitle}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('likes')}
            aria-label="Ver quem curtiu o teu perfil"
            aria-current={activeTab === 'likes' ? 'page' : undefined}
            className={`relative inline-flex items-center justify-center w-10 h-10 rounded-full transition-all active:scale-95 cursor-pointer ${
              activeTab === 'likes'
                ? 'bg-kupido-pink text-white shadow-sm'
                : 'bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-dark-on-surface shadow-[0_1px_4px_rgba(20,18,24,0.06)] ring-1 ring-black/[0.05] dark:ring-white/[0.08] hover:bg-light-surface-container-low dark:hover:bg-[#2D2837]'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[19px] ${
                activeTab === 'likes' ? 'material-symbols-filled' : ''
              }`}
              aria-hidden="true"
            >
              favorite
            </span>
            {likedYouProfiles.length > 0 && activeTab !== 'likes' && (
              <span
                className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-kupido-pink text-white text-[9.5px] font-bold leading-none flex items-center justify-center tabular-nums ring-2 ring-light-background dark:ring-dark-background"
                aria-hidden="true"
              >
                {likedYouProfiles.length > 9 ? '9+' : likedYouProfiles.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              currentHeader.icon === 'settings' ? setShowSecurity(true) : setShowPreferences(true)
            }
            aria-label={
              currentHeader.icon === 'settings' ? 'Definições da conta' : 'Preferências de descoberta'
            }
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-dark-on-surface shadow-[0_1px_4px_rgba(20,18,24,0.06)] ring-1 ring-black/[0.05] dark:ring-white/[0.08] hover:bg-light-surface-container-low dark:hover:bg-[#2D2837] active:scale-95 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              {currentHeader.icon}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUnreadNotifications(false);
              setShowNotifications(true);
            }}
            aria-label="Notificações"
            className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-dark-on-surface shadow-[0_1px_4px_rgba(20,18,24,0.06)] ring-1 ring-black/[0.05] dark:ring-white/[0.08] hover:bg-light-surface-container-low dark:hover:bg-[#2D2837] active:scale-95 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              notifications
            </span>
            {(totalUnreadChats > 0 ||
              unreadAdminCount > 0 ||
              (unreadNotifications && likedYouProfiles.length > 0)) && (
              <span
                className="absolute top-2 right-2 w-2 h-2 rounded-full bg-kupido-pink ring-2 ring-white dark:ring-[#231F2B]"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </header>

      {/* Desktop Top Navigation Bar */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/90 dark:bg-[#18151D]/90 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="max-w-5xl mx-auto px-5 lg:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer"
          >
            <KupidoLogo className="w-8 h-8 rounded-[10px] shadow-xs" />
            <span className="font-headline text-[20px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
              Kupido
            </span>
          </button>

          <nav aria-label="Navegação principal" className="flex items-center gap-1 font-label text-label-md">
            {(
              [
                { id: 'discover', label: 'Descobrir', badge: 0 },
                { id: 'status', label: 'Status', badge: 0 },
                { id: 'moments', label: 'Momentos', badge: 0 },
                { id: 'rooms', label: 'Salas', badge: 0 },
                { id: 'friends', label: 'Amizade', badge: friendsBadgeCount },
                {
                  id: 'messages',
                  label: 'Mensagens',
                  badge: totalUnreadChats + unreadAdminCount,
                },
                { id: 'profile', label: 'Perfil', badge: 0 },
              ] as const
            ).map((navItem) => {
              const active = activeTab === navItem.id;
              const isFriends = navItem.id === 'friends';
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => {
                    if (navItem.id === 'messages') setMobileThreadOpen(false);
                    setActiveTab(navItem.id);
                  }}
                  className={`px-3 py-2 rounded-full whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? isFriends
                        ? 'bg-[#0D9488] text-white shadow-xs'
                        : 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                      : isFriends
                        ? 'text-[#0F766E] dark:text-[#2DD4BF] hover:bg-teal-500/10'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <span>{navItem.label}</span>
                  {navItem.badge > 0 && (
                    <span
                      className={`min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10.5px] font-bold leading-none flex items-center justify-center tabular-nums ${
                        isFriends ? 'bg-[#0284C7]' : 'bg-kupido-pink'
                      }`}
                    >
                      {navItem.badge > 9 ? '9+' : navItem.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('likes')}
              title="Likes e sugestões"
              aria-label="Likes e sugestões"
              className={`relative inline-flex items-center justify-center w-10 h-10 rounded-full transition-colors cursor-pointer ${
                activeTab === 'likes'
                  ? 'bg-kupido-pink text-white shadow-sm'
                  : 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.14]'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[19px] ${
                  activeTab === 'likes' ? 'material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                favorite
              </span>
              {likedYouProfiles.length > 0 && activeTab !== 'likes' && (
                <span
                  className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-kupido-pink text-white text-[10px] font-bold leading-none flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-[#18151D]"
                  aria-hidden="true"
                >
                  {likedYouProfiles.length > 9 ? '9+' : likedYouProfiles.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowPreferences(true)}
              title="Preferências de descoberta"
              aria-label="Preferências de descoberta"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                tune
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUnreadNotifications(false);
                setShowNotifications(true);
              }}
              title="Notificações"
              aria-label="Notificações"
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                notifications
              </span>
              {(totalUnreadChats > 0 ||
                unreadAdminCount > 0 ||
                (unreadNotifications && likedYouProfiles.length > 0)) && (
                <span
                  className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-kupido-pink ring-2 ring-white dark:ring-[#18151D]"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="ml-1 px-4 py-2 min-h-[40px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col w-full max-w-5xl mx-auto px-3.5 sm:px-4 md:px-8 pt-2.5 pb-[76px] md:py-5 md:pb-10">
        {(activeTab === 'discover' ||
          activeTab === 'friends' ||
          activeTab === 'speed_dating' ||
          activeTab === 'blind_date' ||
          activeTab === 'game') && (
          <div className="max-w-md lg:max-w-none mx-auto w-full mb-2.5 md:mb-4">
            {/* Mobile Quick Modes Strip */}
            <nav
              aria-label="Modos de conexão"
              className="md:hidden grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]"
            >
              {(
                [
                  { id: 'friends', label: 'Amizade', icon: 'diversity_3', badge: friendsBadgeCount },
                  { id: 'speed_dating', label: 'Speed 2m', icon: 'timer', badge: 0 },
                  { id: 'blind_date', label: 'Às cegas', icon: 'visibility_off', badge: 0 },
                  { id: 'game', label: 'Jogos', icon: 'sports_esports', badge: 0 },
                ] as const
              ).map((mode) => {
                const active = activeTab === mode.id;
                const isFriends = mode.id === 'friends';
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setActiveTab(active ? 'discover' : mode.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative min-h-[38px] px-1.5 py-1.5 rounded-xl font-label text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-all cursor-pointer ${
                      active
                        ? isFriends
                          ? 'bg-[#0D9488] text-white shadow-xs'
                          : 'bg-kupido-pink text-white shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">
                      {mode.icon}
                    </span>
                    <span className="truncate">{mode.label}</span>
                    {mode.badge > 0 && !active && (
                      <span className="min-w-[14px] h-[14px] px-1 rounded-full bg-[#0284C7] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                        {mode.badge > 9 ? '9+' : mode.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Desktop Quick Modes Strip */}
            <nav
              aria-label="Experiências rápidas"
              className="hidden md:flex items-center justify-between gap-3 pb-1"
            >
              <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]">
                {(
                  [
                    { id: 'discover', label: 'Perfis', icon: 'explore' },
                    { id: 'speed_dating', label: 'Speed Dating · 2 min', icon: 'timer' },
                    { id: 'blind_date', label: 'Conhecer às cegas', icon: 'visibility_off' },
                    { id: 'game', label: 'Jogos', icon: 'sports_esports' },
                  ] as const
                ).map((mode) => {
                  const active = activeTab === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setActiveTab(mode.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-xl font-label text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-white shadow-xs'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[17px] ${
                          active ? 'text-kupido-pink' : ''
                        }`}
                        aria-hidden="true"
                      >
                        {mode.icon}
                      </span>
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>
        )}

        {dbError && (
          <div
            role="alert"
            className="mb-3 rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-2.5 flex items-center justify-between gap-3"
          >
            <span className="font-body text-body-sm">{dbError}</span>
            <button
              type="button"
              onClick={() => {
                if (onRetrySync) onRetrySync();
                void loadFromDatabase();
              }}
              className="font-label text-label-sm underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {activeTab === 'discover' && (
          <DiscoverTab
            user={user}
            currentProfile={currentProfile}
            matches={matchesWithPresence}
            isLoadingData={isLoadingData}
            discoveryPaused={appSettings.discoveryPaused}
            showAge={appSettings.showAge}
            preferOnline={appSettings.preferOnline}
            onlineAvailableCount={onlineDiscoverCount}
            onTogglePreferOnline={() =>
              handleUpdateSettings({ preferOnline: !appSettings.preferOnline })
            }
            actionFeedback={actionFeedback}
            applyStrictFilters={applyStrictFilters}
            onToggleFilters={() => setApplyStrictFilters((v) => !v)}
            onResumeDiscovery={() => handleUpdateSettings({ discoveryPaused: false })}
            onOpenMessages={openMessagesFor}
            onDecision={(p, liked, isSuper) => void handleDecision(p, liked, isSuper)}
            onInspectProfile={(p) => setPreviewProfile(p)}
            onRefreshFromDb={() => void loadFromDatabase()}
            onOpenPreferences={() => setShowPreferences(true)}
            onOpenSpeedDating={() => setActiveTab('speed_dating')}
            getCompatibility={getCompatibility}
            canRewind={myLevel >= REWIND_UNLOCK_LEVEL}
            hasLastPassed={Boolean(lastPassedProfile)}
            onRewindLastPass={handleRewindLastPass}
            cardGlowEnabled={myLevel >= 5 && appSettings.cardGlowEnabled}
            highCompatActive={myLevel >= 3 && appSettings.highCompatOnly}
            onToggleHighCompat={() =>
              handleUpdateSettings({ highCompatOnly: !appSettings.highCompatOnly })
            }
            onOpenRewardsModal={() => setShowRewardsModal(true)}
            canSeeAdmirers={myLevel >= MAX_KUPIDO_LEVEL}
            admirersCount={likedYouProfiles.length}
            myLevel={myLevel}
            currentPoints={rewards.points}
            onOpenLikes={() => setActiveTab('likes')}
            onInspectCompatibility={(p) => setCompatibilityProfile(p)}
          />
        )}

        {(activeTab === 'moments' || activeTab === 'status') && (
          <div className="md:hidden mb-3 max-w-2xl mx-auto w-full">
            <div
              role="tablist"
              aria-label="Alternar entre Momentos e Status 24h"
              className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'moments'}
                onClick={() => setActiveTab('moments')}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl font-label text-[13px] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'moments'
                    ? 'bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-white shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  auto_awesome
                </span>
                <span>Momentos</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'status'}
                onClick={() => setActiveTab('status')}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl font-label text-[13px] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === 'status'
                    ? 'bg-kupido-pink text-white shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  graphic_eq
                </span>
                <span>Status 24h</span>
                {activeStatuses.length > 0 && (
                  <span
                    className={`text-[11px] tabular-nums ${
                      activeTab === 'status' ? 'text-white/85' : 'text-kupido-pink'
                    }`}
                  >
                    {activeStatuses.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'status' && (
          <StatusTab
            userId={userId}
            user={user}
            knownProfiles={knownStatusProfiles}
            matchedIds={matchedIdSet}
            focusedStatusId={focusedStatusId}
            onClearFocusedStatus={() => setFocusedStatusId(null)}
            onInspectProfile={(p) => setPreviewProfile(p)}
            onStartConversation={handleStartStatusConversation}
            onOpenMessages={(partnerId) => openMessagesFor(partnerId)}
            onPointsEarned={() => void refreshRewards()}
            onStatusesLoaded={setActiveStatuses}
          />
        )}

        {activeTab === 'moments' && (
          <>
            {actionFeedback && (
              <div
                role="status"
                aria-live="polite"
                className="mb-3 max-w-2xl lg:max-w-none mx-auto w-full rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm"
              >
                <span className="font-body text-body-sm">{actionFeedback}</span>
                <button
                  type="button"
                  onClick={() => setActionFeedback(null)}
                  aria-label="Fechar aviso"
                  className="text-white/70 dark:text-kupido-ink/70 hover:text-white dark:hover:text-kupido-ink cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}
            <MomentsTab
              userId={userId}
              user={user}
              matchedIds={matchedIdSet}
              onInspectProfile={(p) => setPreviewProfile(p)}
              onLikeProfile={(p) => void handleDecision(p, true, false)}
              onOpenMessages={(partnerId) => openMessagesFor(partnerId)}
              onGoToDiscover={() => setActiveTab('discover')}
              onPointsEarned={() => void refreshRewards()}
            />
          </>
        )}

        {activeTab === 'rooms' && (
          <RoomsTab
            userId={userId}
            user={user}
            rewards={rewards}
            onRewardsChanged={(nextPoints) => {
              if (typeof nextPoints === 'number') {
                setRewards((prev) => ({ ...prev, points: nextPoints }));
              } else {
                void refreshRewards();
              }
            }}
            onOpenRewardsModal={() => setShowRewardsModal(true)}
            onInspectProfile={(p) => setPreviewProfile(p)}
            onOpenBlindDate={() => setActiveTab('blind_date')}
          />
        )}

        {activeTab === 'friends' && (
          <FriendsTab
            userId={userId}
            user={user}
            onlineUserIds={onlineUserIds}
            onInspectProfile={(p) => setPreviewProfile(p)}
            onBadgeChange={(count) => setFriendsBadgeCount(count)}
          />
        )}


        {activeTab === 'speed_dating' && (
          <SpeedDatingTab
            userId={userId}
            user={user}
            soundEnabled={appSettings.soundEnabled}
            onSpeedMatched={handleSpeedMatched}
            onOpenMessages={(partnerId) => openMessagesFor(partnerId)}
            onInspectProfile={(p) => setPreviewProfile(p)}
            onPointsEarned={() => void refreshRewards()}
          />
        )}

        {activeTab === 'blind_date' && (
          <BlindDateTab
            userId={userId}
            user={user}
            soundEnabled={appSettings.soundEnabled}
            onBlindMatched={handleBlindMatched}
            onOpenMessages={(partnerId) => openMessagesFor(partnerId)}
            onInspectProfile={(p) => setPreviewProfile(p)}
            onPointsEarned={() => void refreshRewards()}
          />
        )}

        {activeTab === 'likes' && (
          <LikesTab
            dailyPicks={dailyPicks}
            likedYouProfiles={likedYouProfiles}
            actionFeedback={actionFeedback}
            canSeeAdmirers={myLevel >= MAX_KUPIDO_LEVEL}
            myLevel={myLevel}
            currentPoints={rewards.points}
            getCompatibility={getCompatibility}
            onLikeProfile={(p, isSuper) => void handleDecision(p, true, isSuper)}
            onPreviewProfile={(p) => setPreviewProfile(p)}
            onInspectCompatibility={(p) => setCompatibilityProfile(p)}
            onOpenRewardsModal={() => setShowRewardsModal(true)}
            onOpenSecretAdmirers={() => setShowSecretAdmirers(true)}
            onGoToDiscover={() => setActiveTab('discover')}
          />
        )}

        {activeTab === 'game' && (
          <GameTab
            userId={userId}
            user={user}
            matches={matchesWithPresence}
            soundEnabled={appSettings.soundEnabled}
            onGameMatched={handleGameMatched}
            onOpenMessages={(partnerId) => openMessagesFor(partnerId)}
            onInspectProfile={(p) => setPreviewProfile(p)}
            onPointsEarned={() => void refreshRewards()}
          />
        )}

        {activeTab === 'messages' && (
          <>
            {actionFeedback && (
              <div
                role="status"
                aria-live="polite"
                className="mb-3 max-w-md lg:max-w-5xl mx-auto w-full rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm"
              >
                <span className="font-body text-body-sm">{actionFeedback}</span>
                <button
                  type="button"
                  onClick={() => setActionFeedback(null)}
                  aria-label="Fechar aviso"
                  className="text-white/70 dark:text-kupido-ink/70 hover:text-white dark:hover:text-kupido-ink cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}
            <MessagesTab
              matches={matchesWithPresence}
              chats={chats}
              selectedMatchId={selectedMatchId}
              unreadByMatchId={unreadByMatchId}
              mutedMatchIds={mutedMatchIds}
              mobileThreadOpen={mobileThreadOpen}
              icebreakersUnlocked={myLevel >= 2}
              adminBroadcasts={adminBroadcasts}
              onOpenAdminBroadcasts={handleOpenAdminBroadcasts}
              onOpenRewardsModal={() => setShowRewardsModal(true)}
              onSelectMatch={(matchId) => {
                setSelectedMatchId(matchId);
                setUnreadByMatchId((prev) => ({ ...prev, [matchId]: 0 }));
                setMobileThreadOpen(true);
              }}
              onCloseMobileThread={() => setMobileThreadOpen(false)}
              onSendMessage={handleSendMessage}
              onSendPhoto={handleSendPhoto}
              onInspectProfile={(match) => setPreviewProfile(match)}
              onClearChat={(match) =>
                setPendingConfirmAction({ type: 'clear', profile: match })
              }
              onUnmatch={(match) =>
                setPendingConfirmAction({ type: 'unmatch', profile: match })
              }
              onBlockUser={(match) =>
                setPendingConfirmAction({ type: 'block', profile: match })
              }
              onReportUser={(match) => setReportTargetProfile(match)}
              onToggleMute={handleToggleMute}
              activeStatuses={activeStatuses}
              myPhotoUrl={user.profilePhoto || null}
              myName={user.displayName || user.fullName || 'Tu'}
              onOpenStatus={handleOpenStatusTab}
            />
          </>
        )}

        {activeTab === 'profile' && (
          <>
            {actionFeedback && (
              <div
                role="status"
                aria-live="polite"
                className="mb-3 max-w-md lg:max-w-5xl mx-auto w-full rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm"
              >
                <span className="font-body text-body-sm">{actionFeedback}</span>
                <button
                  type="button"
                  onClick={() => setActionFeedback(null)}
                  aria-label="Fechar aviso"
                  className="text-white/70 dark:text-kupido-ink/70 hover:text-white dark:hover:text-kupido-ink cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}
            <ProfileTab
              user={user}
              settings={appSettings}
              matchesCount={matches.length}
              likesCount={likedYouProfiles.length}
              rewards={rewards}
              unreadAdminCount={unreadAdminCount}
              onOpenAdminBroadcasts={() => handleOpenAdminBroadcasts()}
              onToggleAllowChatImages={() => void handleToggleAllowChatImages()}
              onUpdateSettings={handleUpdateSettings}
              onEditProfile={() => setShowEditProfile(true)}
              onPreviewSelf={handlePreviewSelf}
              onOpenPreferences={() => setShowPreferences(true)}
              onOpenSecurity={() => setShowSecurity(true)}
              onOpenBlockedUsers={() => setShowBlockedUsers(true)}
              onOpenDeleteAccount={() => setShowDeleteAccount(true)}
              onOpenRewardsModal={() => setShowRewardsModal(true)}
              onOpenLikes={() => setActiveTab('likes')}
              onLogout={onLogout}
            />
          </>
        )}
      </main>

      {/* Live Incoming Message Banner (visible on any tab: Perfil, Descobrir, Likes, etc.) */}
      {incomingMessageToast && !(liveAdminToast && !showAdminBroadcasts) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 md:top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-md"
        >
          <div className="rounded-2xl bg-white/95 dark:bg-[#231F2B]/95 backdrop-blur-xl ring-1 ring-black/[0.08] dark:ring-white/[0.1] shadow-[0_14px_38px_-6px_rgba(20,18,24,0.22)] p-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => openMessagesFor(incomingMessageToast.partner.id)}
              className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
            >
              <ProfileAvatar
                src={incomingMessageToast.partner.photoUrl}
                name={incomingMessageToast.partner.name}
                className="w-11 h-11 rounded-full ring-2 ring-kupido-pink shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-kupido-pink shrink-0" aria-hidden="true" />
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                    Nova mensagem de {incomingMessageToast.partner.name.split(' ')[0]}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {incomingMessageToast.text}
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-sm shrink-0">
                Responder
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIncomingMessageToast(null)}
              aria-label="Dispensar aviso de mensagem"
              className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-white/[0.08] shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Live Official Admin Broadcast Toast (Suporte, Alerta, Aviso, etc.) */}
      {liveAdminToast && !showAdminBroadcasts && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 md:top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-md"
        >
          {(() => {
            const meta = ADMIN_MESSAGE_TYPE_META[liveAdminToast.messageType];
            return (
              <div
                className={`rounded-2xl bg-gradient-to-r ${meta.bannerGradientClass} text-white shadow-[0_14px_38px_-6px_rgba(20,18,24,0.34)] p-2.5 flex items-center gap-2.5 ring-1 ring-white/20`}
              >
                <button
                  type="button"
                  onClick={() => handleOpenAdminBroadcasts(liveAdminToast.id)}
                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-white/18 backdrop-blur-md flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {meta.icon}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-label text-[11px] uppercase tracking-wide text-white/85 truncate">
                      {meta.label}
                    </div>
                    <div className="font-label text-[13px] font-bold leading-tight truncate">
                      {liveAdminToast.title}
                    </div>
                    <p className="font-body text-[11.5px] text-white/90 truncate">
                      {liveAdminToast.content}
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded-full bg-white text-kupido-ink font-label text-[11.5px] font-semibold shrink-0">
                    Ler
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLiveAdminToast(null)}
                  aria-label="Fechar aviso oficial"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15 shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* Secret Admirer Live Notification ("Alguém no Kupido está interessado em ti!") */}
      {secretAdmirerBanner &&
        !liveAdminToast &&
        !incomingMessageToast &&
        likedYouProfiles.length > 0 &&
        !showSecretAdmirers && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 md:top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-md"
        >
          <div className="rounded-2xl bg-gradient-to-r from-[#BE123C] via-[#E11D48] to-[#7C3AED] text-white shadow-[0_14px_38px_-6px_rgba(225,29,72,0.38)] p-2.5 flex items-center gap-2.5 ring-1 ring-white/20">
            <button
              type="button"
              onClick={() => {
                setSecretAdmirerBanner(false);
                setShowSecretAdmirers(true);
              }}
              className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-white/18 backdrop-blur-md flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined material-symbols-filled text-[20px]" aria-hidden="true">
                  mystery
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-label text-[13px] font-bold leading-tight truncate">
                  Alguém no Kupido está interessado em ti!
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-full bg-white text-[#BE123C] font-label text-[11.5px] font-semibold shrink-0">
                Adivinhar
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSecretAdmirerBanner(false)}
              aria-label="Fechar aviso de admirador secreto"
              className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:bg-white/15 shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (64px) — 5 primary tabs */}
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/90 dark:bg-[#18151D]/90 backdrop-blur-xl border-t border-black/[0.06] dark:border-white/[0.08]"
      >
        <div className="max-w-md mx-auto h-full px-2 grid grid-cols-5 gap-0.5 items-center">
          {(
            [
              { id: 'discover', label: 'Descobrir', icon: 'explore', badge: 0 },
              { id: 'moments', label: 'Momentos', icon: 'auto_awesome', badge: 0 },
              { id: 'rooms', label: 'Salas', icon: 'forum', badge: 0 },
              { id: 'messages', label: 'Mensagens', icon: 'chat_bubble', badge: totalUnreadChats + unreadAdminCount },
              { id: 'profile', label: 'Perfil', icon: 'person', badge: 0 },
            ] as const
          ).map((item) => {
            const active =
              activeTab === item.id || (item.id === 'moments' && activeTab === 'status');
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  if (item.id === 'messages') setMobileThreadOpen(false);
                  setActiveTab(item.id);
                }}
                className={`relative flex flex-col items-center justify-center h-full gap-0.5 transition-colors duration-state-change cursor-pointer ${
                  active
                    ? 'text-kupido-pink'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <span
                    className={`material-symbols-outlined text-[22px] ${
                      active ? 'material-symbols-filled' : ''
                    }`}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  {item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-kupido-pink text-white font-label text-[9.5px] font-bold leading-none flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-[#18151D] tabular-nums">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </span>
                <span className="font-label text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Interactive Modals */}
      {showPreferences && (
        <PreferencesModal
          user={user}
          discoveryMode={discoveryMode}
          onChangeMode={setDiscoveryMode}
          applyStrictFilters={applyStrictFilters}
          onToggleStrictFilters={setApplyStrictFilters}
          preferOnline={appSettings.preferOnline}
          onTogglePreferOnline={(val) => handleUpdateSettings({ preferOnline: val })}
          onSave={handleSaveUserProfile}
          onClose={() => setShowPreferences(false)}
        />
      )}

      {showEditProfile && (
        <EditProfileModal
          user={user}
          onSave={handleSaveUserProfile}
          onClose={() => setShowEditProfile(false)}
        />
      )}

      {showSecurity && (
        <SecurityModal
          user={user}
          onPasswordChanged={() => setActionFeedback('Palavra-passe atualizada com sucesso!')}
          onOpenDeleteAccount={() => setShowDeleteAccount(true)}
          onClose={() => setShowSecurity(false)}
        />
      )}

      {showBlockedUsers && (
        <BlockedUsersModal
          userId={userId}
          onUnblocked={() => {
            setActionFeedback('Utilizador desbloqueado com sucesso.');
            void loadFromDatabase(true);
          }}
          onClose={() => setShowBlockedUsers(false)}
        />
      )}

      {showDeleteAccount && (
        <DeleteAccountModal
          userId={userId}
          email={user.email}
          onDeleted={onLogout}
          onClose={() => setShowDeleteAccount(false)}
        />
      )}

      {showNotifications && (
        <NotificationsModal
          likesCount={likedYouProfiles.length}
          canSeeAdmirers={myLevel >= MAX_KUPIDO_LEVEL}
          matches={matchesWithPresence}
          chats={chats}
          unreadByMatchId={unreadByMatchId}
          adminBroadcasts={adminBroadcasts}
          onGoToLikes={() => setActiveTab('likes')}
          onOpenSecretAdmirers={() => setShowSecretAdmirers(true)}
          onOpenAdminBroadcast={(broadcastId) => handleOpenAdminBroadcasts(broadcastId)}
          onGoToMessages={openMessagesFor}
          onClose={() => setShowNotifications(false)}
        />
      )}

      {showAdminBroadcasts && (
        <AdminBroadcastModal
          broadcasts={adminBroadcasts}
          initialBroadcastId={selectedBroadcastId}
          onMarkRead={handleMarkBroadcastRead}
          onMarkAllRead={handleMarkAllBroadcastsRead}
          onClose={() => {
            setShowAdminBroadcasts(false);
            setSelectedBroadcastId(null);
          }}
        />
      )}

      {showSecretAdmirers && (
        <SecretAdmirerModal
          user={user}
          admirers={likedYouProfiles}
          candidatePool={secretAdmirerCandidates}
          getCompatibility={getCompatibility}
          onChooseProfile={(candidate) => handleDecision(candidate, true, false, true)}
          onInspectProfile={(p) => setPreviewProfile(p)}
          onOpenMessages={(partnerId) => openMessagesFor(partnerId)}
          onGoToDiscover={() => setActiveTab('discover')}
          onClose={() => setShowSecretAdmirers(false)}
        />
      )}

      {livePreviewProfile && (
        <ProfilePreviewModal
          profile={livePreviewProfile}
          compatibility={getCompatibility(livePreviewProfile)}
          isMatched={matchedIdSet.has(livePreviewProfile.id)}
          isSelfPreview={livePreviewProfile.id === userId}
          onLike={(p) => void handleDecision(p, true, false)}
          onSuperLike={(p) => void handleDecision(p, true, true)}
          onPass={(p) => void handleDecision(p, false, false)}
          onSendMessage={(p) => {
            setPreviewProfile(null);
            openMessagesFor(p.id);
          }}
          onUnmatch={(p) => {
            setPreviewProfile(null);
            setPendingConfirmAction({ type: 'unmatch', profile: p });
          }}
          onInspectCompatibility={(p) => setCompatibilityProfile(p)}
          onClose={() => setPreviewProfile(null)}
        />
      )}

      {compatibilityProfile && (
        <CompatibilityModal
          user={user}
          profile={compatibilityProfile}
          onInspectProfile={(p) => setPreviewProfile(p)}
          onClose={() => setCompatibilityProfile(null)}
        />
      )}

      {pendingConfirmAction && (
        <ConfirmActionModal
          title={
            pendingConfirmAction.type === 'clear'
              ? `Limpar conversa com ${pendingConfirmAction.profile.name.split(' ')[0]}?`
              : pendingConfirmAction.type === 'unmatch'
                ? `Desfazer match com ${pendingConfirmAction.profile.name.split(' ')[0]}?`
                : `Bloquear ${pendingConfirmAction.profile.name.split(' ')[0]}?`
          }
          description={
            pendingConfirmAction.type === 'clear'
              ? 'Todas as mensagens desta conversa serão removidas. Vocês continuarão com o match ativo.'
              : pendingConfirmAction.type === 'unmatch'
                ? 'Esta pessoa sairá da sua lista de matches e a conversa será encerrada.'
                : 'Esta pessoa não poderá ver o seu perfil nem enviar mensagens e será removida dos seus matches.'
          }
          confirmLabel={
            pendingConfirmAction.type === 'clear'
              ? 'Limpar mensagens'
              : pendingConfirmAction.type === 'unmatch'
                ? 'Desfazer match'
                : 'Bloquear'
          }
          icon={
            pendingConfirmAction.type === 'clear'
              ? 'delete_sweep'
              : pendingConfirmAction.type === 'unmatch'
                ? 'heart_broken'
                : 'block'
          }
          destructive={pendingConfirmAction.type !== 'clear'}
          busy={confirmBusy}
          onConfirm={() => void handleConfirmChatAction()}
          onCancel={() => {
            if (!confirmBusy) setPendingConfirmAction(null);
          }}
        />
      )}

      {reportTargetProfile && (
        <ReportUserModal
          profile={reportTargetProfile}
          onSubmit={(reason, details, alsoBlock) =>
            handleSubmitReport(reportTargetProfile, reason, details, alsoBlock)
          }
          onClose={() => setReportTargetProfile(null)}
        />
      )}

      {showRewardsModal && (
        <RewardsModal
          userName={user.displayName || user.fullName || 'Membro'}
          userPhoto={user.profilePhoto}
          rewards={rewards}
          settings={appSettings}
          onEquipRewards={async (patch) => {
            const next = await updateMyRewardsEquipment(userId, rewards.points, patch);
            setRewards(next);
          }}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setShowRewardsModal(false)}
        />
      )}

      {matchPopupProfile && (
        <MatchModal
          user={user}
          profile={matchPopupProfile}
          compatibility={getCompatibility(matchPopupProfile)}
          onSendMessage={() => {
            const target = matchPopupProfile.id;
            setMatchPopupProfile(null);
            openMessagesFor(target);
          }}
          onKeepDiscovering={() => setMatchPopupProfile(null)}
        />
      )}
    </div>
  );
}
