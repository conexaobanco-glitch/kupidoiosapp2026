import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FRIEND_ACTIVITY_INVITES,
  FRIEND_ICEBREAKERS,
  FRIENDSHIP_CHAT_THEMES,
  FRIENDSHIP_VIBES,
  FriendshipThemeId,
  getFriendshipTheme,
} from '../../data/friendshipData';
import { supabase } from '../../lib/supabase';
import {
  cancelFriendRequest,
  clearPassedFriendIds,
  fetchFriendshipHub,
  FriendMessageKind,
  FriendshipChatSummary,
  FriendshipHubData,
  removeFriendship,
  respondToFriendRequest,
  savePassedFriendId,
  sendFriendMessage,
  sendFriendRequest,
  updateFriendshipTheme,
  updateFriendshipVibe,
} from '../../services/friendshipService';
import { isRecentlyOnline } from '../../services/kupidoService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { ChatEmojiPanel, isEmojiOnlyText } from './ChatEmojiPicker';
import { ProfileAvatar } from './ProfileAvatar';

type FriendsSubTab = 'explore' | 'requests' | 'chat';

interface FriendsTabProps {
  userId: string;
  user: RegistrationData;
  onlineUserIds: Set<string>;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onBadgeChange?: (count: number) => void;
}

const SEEN_STORAGE_KEY = (userId: string, friendshipId: string) =>
  `kupido_friend_seen_${userId}_${friendshipId}`;

function readSeenFriendMsgId(userId: string, friendshipId: string): string | null {
  try {
    return window.localStorage.getItem(SEEN_STORAGE_KEY(userId, friendshipId));
  } catch {
    return null;
  }
}

function writeSeenFriendMsgId(userId: string, friendshipId: string, msgId: string): void {
  try {
    window.localStorage.setItem(SEEN_STORAGE_KEY(userId, friendshipId), msgId);
  } catch {
    // ignore storage errors
  }
}

export function FriendsTab({
  userId,
  user,
  onlineUserIds,
  onInspectProfile,
  onBadgeChange,
}: FriendsTabProps) {
  const [subTab, setSubTab] = useState<FriendsSubTab>('explore');
  const [hub, setHub] = useState<FriendshipHubData>({
    exploreProfiles: [],
    incomingRequests: [],
    outgoingRequests: [],
    friendships: [],
    schemaMissing: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Explore controls
  const [onlyFriendshipGoal, setOnlyFriendshipGoal] = useState(false);
  const [onlyOnlineExplore, setOnlyOnlineExplore] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [selectedVibe, setSelectedVibe] = useState<string>(FRIENDSHIP_VIBES[0]);
  const [inviteNote, setInviteNote] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [respondingReqId, setRespondingReqId] = useState<string | null>(null);

  // Chat controls
  const [selectedFriendshipId, setSelectedFriendshipId] = useState<string>('');
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [draftMsg, setDraftMsg] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showVibePicker, setShowVibePicker] = useState(false);
  const [showActivitiesDrawer, setShowActivitiesDrawer] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [confirmUnfriendId, setConfirmUnfriendId] = useState<string | null>(null);
  const [seenRevision, setSeenRevision] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const themePickerRef = useRef<HTMLDivElement | null>(null);
  const vibePickerRef = useRef<HTMLDivElement | null>(null);

  const checkProfileOnline = useCallback(
    (profile: DiscoverProfile): boolean => {
      if (onlineUserIds.has(profile.id)) return true;
      return isRecentlyOnline(profile.lastSeenAt);
    },
    [onlineUserIds]
  );

  const loadHub = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const next = await fetchFriendshipHub(userId, user.city || 'Maputo');
        setHub(next);
        setSelectedFriendshipId((curr) => {
          if (curr && next.friendships.some((f) => f.friendshipId === curr)) return curr;
          return next.friendships[0]?.friendshipId || '';
        });
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error ? err.message : 'Não foi possível carregar o Modo Amizade.'
          );
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [userId, user.city]
  );

  useEffect(() => {
    void loadHub(false);

    const channel = supabase
      .channel(`kupido-friends-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friend_requests' },
        () => {
          void loadHub(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friendships' },
        () => {
          void loadHub(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friend_messages' },
        () => {
          void loadHub(true);
        }
      )
      .subscribe();

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadHub(true);
      }
    }, 12000);

    return () => {
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [userId, loadHub]);

  // Auto-clear feedback banner
  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Close header popovers on outside click
  useEffect(() => {
    if (!showThemePicker && !showVibePicker) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        showThemePicker &&
        themePickerRef.current &&
        !themePickerRef.current.contains(e.target as Node)
      ) {
        setShowThemePicker(false);
      }
      if (
        showVibePicker &&
        vibePickerRef.current &&
        !vibePickerRef.current.contains(e.target as Node)
      ) {
        setShowVibePicker(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showThemePicker, showVibePicker]);

  const unreadByFriendship = useMemo(() => {
    const map: Record<string, number> = {};
    void seenRevision;
    for (const f of hub.friendships) {
      const seenId = readSeenFriendMsgId(userId, f.friendshipId);
      const msgs = f.messages;
      if (!msgs.length) {
        map[f.friendshipId] = 0;
        continue;
      }
      const idx = seenId ? msgs.findIndex((m) => m.id === seenId) : -1;
      const unseen = (idx >= 0 ? msgs.slice(idx + 1) : msgs).filter(
        (m) => m.sender === 'them'
      ).length;
      map[f.friendshipId] = unseen;
    }
    return map;
  }, [hub.friendships, userId, seenRevision]);

  const totalUnreadChat = useMemo(
    () => Object.values(unreadByFriendship).reduce((acc, n) => acc + n, 0),
    [unreadByFriendship]
  );

  useEffect(() => {
    if (onBadgeChange) {
      onBadgeChange(hub.incomingRequests.length + totalUnreadChat);
    }
  }, [hub.incomingRequests.length, totalUnreadChat, onBadgeChange]);

  const filteredExploreProfiles = useMemo(() => {
    return hub.exploreProfiles
      .map((p) => ({ ...p, isOnline: checkProfileOnline(p) }))
      .filter((p) => {
        if (
          onlyFriendshipGoal &&
          p.lookingFor !== 'Amizade' &&
          p.lookingFor !== 'Conhecer pessoas novas'
        ) {
          return false;
        }
        if (onlyOnlineExplore && !p.isOnline) return false;
        return true;
      });
  }, [hub.exploreProfiles, onlyFriendshipGoal, onlyOnlineExplore, checkProfileOnline]);

  const currentExploreProfile = filteredExploreProfiles[0] || null;

  useEffect(() => {
    setPhotoIndex(0);
    setInviteNote('');
  }, [currentExploreProfile?.id]);

  const currentPhotos = useMemo(() => {
    if (!currentExploreProfile) return [];
    const list =
      currentExploreProfile.photos && currentExploreProfile.photos.length > 0
        ? currentExploreProfile.photos
        : currentExploreProfile.photoUrl
          ? [currentExploreProfile.photoUrl]
          : [];
    return list;
  }, [currentExploreProfile]);

  const sharedInterestsForExplore = useMemo(() => {
    if (!currentExploreProfile) return [];
    const mySet = new Set(user.interests.map((i) => i.toLowerCase()));
    return currentExploreProfile.interests.filter((i) => mySet.has(i.toLowerCase()));
  }, [currentExploreProfile, user.interests]);

  const activeFriendship: FriendshipChatSummary | null = useMemo(() => {
    return (
      hub.friendships.find((f) => f.friendshipId === selectedFriendshipId) ||
      hub.friendships[0] ||
      null
    );
  }, [hub.friendships, selectedFriendshipId]);

  const activeTheme = useMemo(
    () => getFriendshipTheme(activeFriendship?.chatTheme),
    [activeFriendship?.chatTheme]
  );

  const activeSharedInterests = useMemo(() => {
    if (!activeFriendship) return [];
    const mySet = new Set(user.interests.map((i) => i.toLowerCase()));
    return activeFriendship.partner.interests.filter((i) => mySet.has(i.toLowerCase()));
  }, [activeFriendship, user.interests]);

  // Mark currently active friendship thread as seen
  useEffect(() => {
    if (subTab !== 'chat' || !activeFriendship) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768 && !mobileChatOpen) return;
    const msgs = activeFriendship.messages;
    const last = msgs[msgs.length - 1];
    if (last && readSeenFriendMsgId(userId, activeFriendship.friendshipId) !== last.id) {
      writeSeenFriendMsgId(userId, activeFriendship.friendshipId, last.id);
      setSeenRevision((v) => v + 1);
    }
  }, [subTab, activeFriendship, mobileChatOpen, userId]);

  // Auto-scroll messages
  useEffect(() => {
    if (subTab === 'chat' && activeFriendship) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [subTab, activeFriendship?.friendshipId, activeFriendship?.messages.length, mobileChatOpen]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draftMsg, activeFriendship?.friendshipId]);

  const filteredFriendships = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    return hub.friendships.filter((f) => {
      if (!q) return true;
      const last = f.messages[f.messages.length - 1]?.text || '';
      return (
        f.partner.name.toLowerCase().includes(q) ||
        f.partner.city.toLowerCase().includes(q) ||
        f.vibe.toLowerCase().includes(q) ||
        last.toLowerCase().includes(q)
      );
    });
  }, [hub.friendships, chatSearch]);

  const handlePassExplore = (profile: DiscoverProfile) => {
    savePassedFriendId(userId, profile.id);
    setHub((prev) => ({
      ...prev,
      exploreProfiles: prev.exploreProfiles.filter((p) => p.id !== profile.id),
    }));
    setFeedback(`Perfil de ${profile.name.split(' ')[0]} saltado no Modo Amizade.`);
  };

  const handleSendInvite = async (profile: DiscoverProfile) => {
    if (sendingInvite) return;
    setSendingInvite(true);
    setError(null);
    try {
      const res = await sendFriendRequest(userId, profile.id, selectedVibe, inviteNote);
      setInviteNote('');
      await loadHub(true);
      if (res.becameFriends && res.friendshipId) {
        setSelectedFriendshipId(res.friendshipId);
        setMobileChatOpen(true);
        setSubTab('chat');
        setFeedback(`Amizade confirmada com ${profile.name.split(' ')[0]}!`);
      } else {
        setFeedback(`Convite de amizade enviado para ${profile.name.split(' ')[0]}!`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível enviar o convite de amizade.'
      );
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRespondRequest = async (requestId: string, accept: boolean, partnerId: string) => {
    setRespondingReqId(requestId);
    setError(null);
    try {
      await respondToFriendRequest(requestId, accept);
      const next = await fetchFriendshipHub(userId, user.city || 'Maputo');
      setHub(next);
      if (accept) {
        const matchedFriendship =
          next.friendships.find((f) => f.partner.id === partnerId) || next.friendships[0];
        if (matchedFriendship) {
          setSelectedFriendshipId(matchedFriendship.friendshipId);
        }
        setMobileChatOpen(true);
        setSubTab('chat');
        setFeedback(`Agora vocês são amigos! Comecem a conversar.`);
      } else {
        setFeedback(`Convite recusado.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao responder ao convite.');
    } finally {
      setRespondingReqId(null);
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    setRespondingReqId(requestId);
    setError(null);
    try {
      await cancelFriendRequest(requestId);
      setHub((prev) => ({
        ...prev,
        outgoingRequests: prev.outgoingRequests.filter((r) => r.id !== requestId),
      }));
      setFeedback('Convite cancelado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cancelar convite.');
    } finally {
      setRespondingReqId(null);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraftMsg((prev) => `${prev}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? draftMsg.length;
    const end = el.selectionEnd ?? draftMsg.length;
    const nextValue = `${draftMsg.slice(0, start)}${emoji}${draftMsg.slice(end)}`;
    setDraftMsg(nextValue);
    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const cursorPos = start + emoji.length;
      textareaRef.current.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleSendChat = async (content: string, kind: FriendMessageKind = 'text') => {
    if (!activeFriendship || !content.trim() || sendingMsg) return;
    setShowEmojiPicker(false);
    setSendingMsg(true);
    setError(null);
    const targetFriendshipId = activeFriendship.friendshipId;
    if (kind === 'text') {
      setDraftMsg('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }
    try {
      const saved = await sendFriendMessage(targetFriendshipId, userId, content, kind);
      writeSeenFriendMsgId(userId, targetFriendshipId, saved.id);
      setHub((prev) => ({
        ...prev,
        friendships: prev.friendships.map((f) =>
          f.friendshipId === targetFriendshipId
            ? {
                ...f,
                messages: f.messages.some((m) => m.id === saved.id)
                  ? f.messages
                  : [...f.messages, saved],
              }
            : f
        ),
      }));
      setShowActivitiesDrawer(false);
    } catch (err) {
      if (kind === 'text') setDraftMsg(content);
      setError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleComposerSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSendChat(draftMsg, 'text');
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendChat(draftMsg, 'text');
    }
  };

  const handleChangeTheme = async (themeId: FriendshipThemeId) => {
    if (!activeFriendship) return;
    const fId = activeFriendship.friendshipId;
    setShowThemePicker(false);
    setHub((prev) => ({
      ...prev,
      friendships: prev.friendships.map((f) =>
        f.friendshipId === fId ? { ...f, chatTheme: themeId } : f
      ),
    }));
    try {
      await updateFriendshipTheme(fId, themeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar tema do chat.');
    }
  };

  const handleChangeVibe = async (vibe: string) => {
    if (!activeFriendship) return;
    const fId = activeFriendship.friendshipId;
    setShowVibePicker(false);
    setHub((prev) => ({
      ...prev,
      friendships: prev.friendships.map((f) =>
        f.friendshipId === fId ? { ...f, vibe } : f
      ),
    }));
    try {
      await updateFriendshipVibe(fId, vibe);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar vibe da amizade.');
    }
  };

  const handleConfirmUnfriend = async (friendshipId: string) => {
    setConfirmUnfriendId(null);
    setError(null);
    try {
      await removeFriendship(friendshipId);
      setHub((prev) => {
        const remaining = prev.friendships.filter((f) => f.friendshipId !== friendshipId);
        setSelectedFriendshipId(remaining[0]?.friendshipId || '');
        return { ...prev, friendships: remaining };
      });
      setMobileChatOpen(false);
      setFeedback('Amizade removida.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remover a amizade.');
    }
  };

  const handleResetPassed = () => {
    clearPassedFriendIds(userId);
    void loadHub(false);
    setFeedback('Perfis ignorados restaurados para explorar novamente.');
  };

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-3.5 sm:gap-4 overflow-x-hidden">
      {/* Dedicated Social Mode Header Card (distinct Teal/Sky identity, never romantic pink) */}
      <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#0F766E] via-[#0D9488] to-[#0284C7] text-white p-3.5 sm:p-5 shadow-[0_10px_28px_-8px_rgba(13,148,136,0.32)] overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-white/15 backdrop-blur-md ring-1 ring-white/25 flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined text-[20px] sm:text-[24px] material-symbols-filled"
                aria-hidden="true"
              >
                diversity_3
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-headline text-[17px] sm:text-[20px] font-bold tracking-tight leading-tight">
                  Modo Amizade
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-label font-semibold uppercase tracking-wider">
                  Social
                </span>
              </div>
            </div>
          </div>

          {/* Dedicated Sub-navigation — 3 equal columns on mobile so nothing ever clips */}
          <div
            role="tablist"
            aria-label="Secções do Modo Amizade"
            className="w-full md:w-auto grid grid-cols-3 md:inline-flex items-center gap-1 p-1 rounded-2xl bg-black/20 backdrop-blur-md ring-1 ring-white/15 shrink-0"
          >
            {(
              [
                {
                  id: 'explore',
                  label: 'Explorar',
                  mobileLabel: 'Explorar',
                  icon: 'travel_explore',
                  badge: 0,
                },
                {
                  id: 'requests',
                  label: 'Pedidos',
                  mobileLabel: 'Pedidos',
                  icon: 'person_add',
                  badge: hub.incomingRequests.length,
                },
                {
                  id: 'chat',
                  label: 'Chat Amizade',
                  mobileLabel: 'Chat',
                  icon: 'forum',
                  badge: totalUnreadChat,
                },
              ] as const
            ).map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (tab.id === 'chat') setMobileChatOpen(false);
                    setSubTab(tab.id);
                  }}
                  className={`relative min-w-0 px-1.5 sm:px-3 py-1.5 rounded-xl font-label text-[11.5px] sm:text-[12.5px] inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-[#0F766E] shadow-xs font-semibold'
                      : 'text-white/90 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px] sm:text-[16px] shrink-0" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span className="sm:hidden truncate">{tab.mobileLabel}</span>
                  <span className="hidden sm:inline whitespace-nowrap">{tab.label}</span>
                  {tab.badge > 0 && (
                    <span
                      className={`min-w-[16px] h-[16px] px-1 rounded-full text-[9.5px] font-bold flex items-center justify-center tabular-nums shrink-0 ${
                        active ? 'bg-[#0284C7] text-white' : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      {tab.badge > 9 ? '9+' : tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Schema migration notice when SQL tables haven't been executed yet */}
      {hub.schemaMissing && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-700/40 px-4 py-3 flex items-start gap-3 text-amber-900 dark:text-amber-100"
        >
          <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
            database
          </span>
          <div className="font-body text-body-sm">
            <p className="font-semibold">Falta ativar as tabelas de Amizade no Supabase</p>
            <p className="text-amber-800/90 dark:text-amber-200/80 mt-0.5">
              Execute o script atualizado <code className="font-mono text-xs">supabase/schema.sql</code> no
              SQL Editor do seu projeto Supabase para guardar convites e mensagens do Chat de Amizade.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-2.5 flex items-center justify-between gap-3"
        >
          <span className="font-body text-body-sm">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-label underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-[#0F766E] text-white px-4 py-2.5 flex items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
              check_circle
            </span>
            <span className="font-body text-body-sm truncate">{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="text-white/80 hover:text-white cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* ==================== SUB-TAB 1: EXPLORAR AMIGOS ==================== */}
      {subTab === 'explore' && (
        <div className="max-w-md mx-auto w-full flex flex-col gap-3">
            {/* Filters bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyFriendshipGoal((v) => !v)}
                  className={`px-3 py-1.5 rounded-full font-label text-[12px] sm:text-label-sm inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    onlyFriendshipGoal
                      ? 'bg-[#0D9488] text-white shadow-xs'
                      : 'bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-dark-on-surface ring-1 ring-black/[0.06] dark:ring-white/[0.08] hover:bg-light-surface-container-low dark:hover:bg-[#2D2837]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    handshake
                  </span>
                  <span>Focados em amizade</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyOnlineExplore((v) => !v)}
                  className={`px-3 py-1.5 rounded-full font-label text-[12px] sm:text-label-sm inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    onlyOnlineExplore
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-dark-on-surface ring-1 ring-black/[0.06] dark:ring-white/[0.08] hover:bg-light-surface-container-low dark:hover:bg-[#2D2837]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      onlyOnlineExplore ? 'bg-white' : 'bg-emerald-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span>Online agora</span>
                </button>
              </div>

              <span className="font-label text-[11.5px] sm:text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {filteredExploreProfiles.length}{' '}
                {filteredExploreProfiles.length === 1 ? 'pessoa disponível' : 'pessoas disponíveis'}
              </span>
            </div>

            {loading ? (
              <div className="rounded-3xl bg-white dark:bg-[#231F2B] p-10 text-center ring-1 ring-black/[0.05] dark:ring-white/[0.08] shadow-xs">
                <div className="w-10 h-10 mx-auto rounded-full border-3 border-teal-500/25 border-t-teal-600 animate-spin" />
                <p className="mt-3 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  A procurar pessoas para fazer amizade...
                </p>
              </div>
            ) : !currentExploreProfile ? (
              <div className="rounded-3xl bg-white dark:bg-[#231F2B] p-8 text-center ring-1 ring-black/[0.05] dark:ring-white/[0.08] shadow-xs flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-teal-500/12 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
                    group
                  </span>
                </div>
                <h2 className="font-headline text-title-md font-bold">
                  Viste todos os perfis disponíveis
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                  {onlyFriendshipGoal || onlyOnlineExplore
                    ? 'Experimenta desativar algum filtro acima para ver mais pessoas abertas a conhecer gente nova.'
                    : 'Podes rever quem saltaste ou aguardar novos membros na tua cidade.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                  {(onlyFriendshipGoal || onlyOnlineExplore) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyFriendshipGoal(false);
                        setOnlyOnlineExplore(false);
                      }}
                      className="px-4 py-2 rounded-full bg-teal-600 text-white font-label text-label-md hover:bg-teal-700 transition-colors cursor-pointer"
                    >
                      Mostrar todos
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetPassed}
                    className="px-4 py-2 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container transition-colors cursor-pointer"
                  >
                    Rever perfis saltados
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadHub(false)}
                    className="px-4 py-2 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container transition-colors cursor-pointer"
                  >
                    Atualizar
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-white dark:bg-[#231F2B] ring-1 ring-black/[0.06] dark:ring-white/[0.08] shadow-[0_14px_36px_-10px_rgba(15,118,110,0.16)] overflow-hidden">
                {/* Photo Stage */}
                <div className="relative h-[280px] sm:h-[340px] bg-slate-900 overflow-hidden">
                  {currentPhotos.length > 0 ? (
                    <img
                      src={currentPhotos[Math.min(photoIndex, currentPhotos.length - 1)]}
                      alt={currentExploreProfile.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-teal-700 to-sky-700 text-white text-5xl font-headline font-bold">
                      {currentExploreProfile.name.charAt(0).toUpperCase()}
                    </div>
                  )}

                  {/* Multi-photo indicator bars */}
                  {currentPhotos.length > 1 && (
                    <>
                      <div className="absolute top-2.5 left-3 right-3 flex gap-1.5 z-10">
                        {currentPhotos.map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-1 flex-1 rounded-full transition-all ${
                              idx === photoIndex ? 'bg-white shadow-xs' : 'bg-white/35'
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoIndex((idx) =>
                            idx === 0 ? currentPhotos.length - 1 : idx - 1
                          )
                        }
                        aria-label="Foto anterior"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8.5 h-8.5 sm:w-9 sm:h-9 rounded-full bg-black/40 text-white hover:bg-black/60 backdrop-blur-sm flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          chevron_left
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoIndex((idx) =>
                            idx === currentPhotos.length - 1 ? 0 : idx + 1
                          )
                        }
                        aria-label="Próxima foto"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8.5 h-8.5 sm:w-9 sm:h-9 rounded-full bg-black/40 text-white hover:bg-black/60 backdrop-blur-sm flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          chevron_right
                        </span>
                      </button>
                    </>
                  )}

                  <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

                  {/* Top status pills */}
                  <div className="absolute top-5.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                    <span
                      className={`px-2.5 py-1 rounded-full backdrop-blur-md text-white font-label text-[11px] font-semibold shadow-xs ${
                        currentExploreProfile.lookingFor === 'Amizade' ||
                        currentExploreProfile.lookingFor === 'Conhecer pessoas novas'
                          ? 'bg-teal-600/95'
                          : 'bg-black/50 ring-1 ring-white/20'
                      }`}
                    >
                      {currentExploreProfile.lookingFor === 'Amizade' ||
                      currentExploreProfile.lookingFor === 'Conhecer pessoas novas'
                        ? currentExploreProfile.lookingFor
                        : `Objetivo: ${currentExploreProfile.lookingFor || 'Conhecer pessoas'}`}
                    </span>
                    {currentExploreProfile.isOnline && (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/95 backdrop-blur-md text-white font-label text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-xs">
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                        Online agora
                      </span>
                    )}
                  </div>

                  {/* Bottom identity overlay */}
                  <div className="absolute bottom-3.5 left-3.5 right-3.5 text-white flex items-end justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <h2 className="font-headline text-[21px] sm:text-[23px] font-bold tracking-tight truncate leading-tight">
                        {currentExploreProfile.name}
                        {currentExploreProfile.age > 0 ? `, ${currentExploreProfile.age}` : ''}
                      </h2>
                      <p className="font-body text-[12.5px] sm:text-[13px] text-white/90 truncate mt-0.5">
                        {currentExploreProfile.profession || 'Membro Kupido'} ·{' '}
                        {currentExploreProfile.city}
                        {currentExploreProfile.distanceKm > 0
                          ? ` (${currentExploreProfile.distanceKm} km)`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectProfile(currentExploreProfile)}
                      className="px-3 py-1.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md text-white font-label text-[12px] inline-flex items-center gap-1 shrink-0 cursor-pointer ring-1 ring-white/20"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        person
                      </span>
                      <span>Ver perfil</span>
                    </button>
                  </div>
                </div>

                {/* Details + Vibe Picker + Invite Note */}
                <div className="p-4 sm:p-5 flex flex-col gap-4">
                  <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface leading-relaxed">
                    {currentExploreProfile.bio}
                  </p>

                  {/* Interests (shared highlighted in teal) */}
                  {currentExploreProfile.interests.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {currentExploreProfile.interests.slice(0, 7).map((interest) => {
                        const isShared = sharedInterestsForExplore.some(
                          (s) => s.toLowerCase() === interest.toLowerCase()
                        );
                        return (
                          <span
                            key={interest}
                            className={`px-2.5 py-1 rounded-full font-label text-[11.5px] ${
                              isShared
                                ? 'bg-teal-500/14 text-teal-800 dark:text-teal-200 ring-1 ring-teal-500/30 font-semibold'
                                : 'bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface-variant dark:text-dark-on-surface-variant'
                            }`}
                          >
                            {isShared ? `★ ${interest}` : interest}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Vibe selection for friendship invite */}
                  <div className="rounded-2xl bg-teal-50/75 dark:bg-teal-950/25 ring-1 ring-teal-500/15 p-3.5 flex flex-col gap-2.5">
                    <span className="font-label text-label-sm font-semibold text-teal-900 dark:text-teal-200">
                      Vibe do convite
                    </span>

                    <div className="flex flex-wrap gap-1.5">
                      {FRIENDSHIP_VIBES.map((vibe) => {
                        const active = selectedVibe === vibe;
                        return (
                          <button
                            key={vibe}
                            type="button"
                            onClick={() => setSelectedVibe(vibe)}
                            className={`px-2.5 py-1 rounded-full font-label text-[11.5px] transition-all cursor-pointer ${
                              active
                                ? 'bg-[#0D9488] text-white shadow-xs'
                                : 'bg-white dark:bg-[#1E2A2B] text-light-on-surface dark:text-dark-on-surface ring-1 ring-black/[0.06] dark:ring-white/[0.08] hover:bg-teal-500/10'
                            }`}
                          >
                            {vibe}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={inviteNote}
                      onChange={(e) => setInviteNote(e.target.value)}
                      maxLength={180}
                      placeholder="Nota simpática opcional (ex: Vi que curtes música, bora trocar ideias?)"
                      className="w-full rounded-xl bg-white dark:bg-[#18151D] px-3 py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline ring-1 ring-black/[0.08] dark:ring-white/[0.1] focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handlePassExplore(currentExploreProfile)}
                      className="px-4 py-3 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                        close
                      </span>
                      <span>Saltar</span>
                    </button>

                    <button
                      type="button"
                      disabled={sendingInvite || hub.schemaMissing}
                      onClick={() => void handleSendInvite(currentExploreProfile)}
                      className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#0284C7] text-white font-label text-label-md font-semibold shadow-sm hover:opacity-95 active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                        person_add
                      </span>
                      <span>
                        {sendingInvite
                          ? 'A enviar...'
                          : `Convidar ${currentExploreProfile.name.split(' ')[0]}`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
        </div>
      )}

      {/* ==================== SUB-TAB 2: PEDIDOS DE AMIZADE ==================== */}
      {subTab === 'requests' && (
        <div className="max-w-md mx-auto md:max-w-none w-full grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Incoming */}
          <div className="rounded-3xl bg-white dark:bg-[#231F2B] p-5 ring-1 ring-black/[0.05] dark:ring-white/[0.08] shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md font-bold flex items-center gap-2">
                <span className="material-symbols-outlined text-teal-600" aria-hidden="true">
                  inbox
                </span>
                <span>Convites recebidos</span>
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-teal-500/12 text-teal-700 dark:text-teal-300 font-label text-label-sm tabular-nums">
                {hub.incomingRequests.length}
              </span>
            </div>

            {hub.incomingRequests.length === 0 ? (
              <div className="py-10 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-body-sm">
                Nenhum convite de amizade pendente neste momento.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {hub.incomingRequests.map((req) => {
                  const busy = respondingReqId === req.id;
                  const online = checkProfileOnline(req.profile);
                  return (
                    <div
                      key={req.id}
                      className="rounded-2xl bg-light-surface-container-low/70 dark:bg-white/[0.04] p-3.5 ring-1 ring-black/[0.05] dark:ring-white/[0.06] flex flex-col gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => onInspectProfile(req.profile)}
                          className="relative shrink-0 cursor-pointer"
                        >
                          <ProfileAvatar
                            src={req.profile.photoUrl}
                            name={req.profile.name}
                            className="w-12 h-12 rounded-2xl"
                          />
                          {online && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#231F2B]" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onInspectProfile(req.profile)}
                              className="font-headline text-title-sm font-bold truncate hover:underline cursor-pointer"
                            >
                              {req.profile.name}
                              {req.profile.age > 0 ? `, ${req.profile.age}` : ''}
                            </button>
                            <span className="px-2 py-0.5 rounded-full bg-teal-500/12 text-teal-700 dark:text-teal-300 font-label text-[11px] shrink-0">
                              {req.vibe}
                            </span>
                          </div>
                          <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {req.profile.city} · {req.profile.lookingFor}
                          </p>
                          {req.note && (
                            <p className="mt-1.5 rounded-xl bg-white dark:bg-[#18151D] px-3 py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface ring-1 ring-black/[0.04] dark:ring-white/[0.06]">
                              “{req.note}”
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleRespondRequest(req.id, true, req.profile.id)
                          }
                          className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#0284C7] text-white font-label text-label-sm font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                        >
                          {busy ? 'A guardar...' : 'Aceitar e conversar'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleRespondRequest(req.id, false, req.profile.id)
                          }
                          className="py-2 px-3 rounded-xl bg-white dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm ring-1 ring-black/[0.06] dark:ring-white/[0.08] hover:bg-black/[0.04] disabled:opacity-50 cursor-pointer"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Outgoing */}
          <div className="rounded-3xl bg-white dark:bg-[#231F2B] p-5 ring-1 ring-black/[0.05] dark:ring-white/[0.08] shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md font-bold flex items-center gap-2">
                <span className="material-symbols-outlined text-sky-600" aria-hidden="true">
                  outbox
                </span>
                <span>Convites enviados</span>
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-500/12 text-sky-700 dark:text-sky-300 font-label text-label-sm tabular-nums">
                {hub.outgoingRequests.length}
              </span>
            </div>

            {hub.outgoingRequests.length === 0 ? (
              <div className="py-10 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-body-sm">
                Ainda não tens convites aguardando resposta.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {hub.outgoingRequests.map((req) => {
                  const busy = respondingReqId === req.id;
                  return (
                    <div
                      key={req.id}
                      className="rounded-2xl bg-light-surface-container-low/70 dark:bg-white/[0.04] p-3.5 ring-1 ring-black/[0.05] dark:ring-white/[0.06] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ProfileAvatar
                          src={req.profile.photoUrl}
                          name={req.profile.name}
                          className="w-11 h-11 rounded-2xl shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-headline text-title-sm font-bold truncate">
                            {req.profile.name}
                          </p>
                          <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {req.vibe} · A aguardar resposta
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleCancelRequest(req.id)}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm ring-1 ring-black/[0.06] dark:ring-white/[0.08] hover:text-red-600 shrink-0 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 3: CHAT DE AMIZADE PERSONALIZADO ==================== */}
      {subTab === 'chat' && (
        <div className="max-w-md mx-auto lg:max-w-none w-full grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[500px]">
          {/* Friends Conversation List */}
          <div
            className={`lg:col-span-4 min-w-0 flex flex-col gap-3 rounded-3xl bg-white dark:bg-[#231F2B] p-4 ring-1 ring-black/[0.05] dark:ring-white/[0.08] shadow-xs ${
              mobileChatOpen ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="relative flex items-center">
              <span
                aria-hidden="true"
                className="material-symbols-outlined absolute left-3.5 text-[18px] text-light-outline dark:text-dark-outline"
              >
                search
              </span>
              <input
                type="search"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Pesquisar amigos ou vibe..."
                className="w-full rounded-full bg-light-surface-container-low dark:bg-white/[0.06] pl-10 pr-4 py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {filteredFriendships.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 gap-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-500/12 text-teal-600 dark:text-teal-300 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    diversity_1
                  </span>
                </div>
                <p className="font-headline text-title-sm font-bold">
                  {hub.friendships.length === 0
                    ? 'Ainda não tens amigos aqui'
                    : 'Nenhum amigo encontrado'}
                </p>
                <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {hub.friendships.length === 0
                    ? 'Explora perfis e envia um convite para desbloquear este chat personalizado!'
                    : 'Tenta pesquisar outro nome ou cidade.'}
                </p>
                {hub.friendships.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setSubTab('explore')}
                    className="px-4 py-2 rounded-full bg-[#0D9488] text-white font-label text-label-sm cursor-pointer"
                  >
                    Explorar pessoas
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 overflow-y-auto max-h-[460px] pr-0.5">
                {filteredFriendships.map((f) => {
                  const isActive = activeFriendship?.friendshipId === f.friendshipId;
                  const unread = unreadByFriendship[f.friendshipId] || 0;
                  const lastMsg = f.messages[f.messages.length - 1];
                  const partnerOnline = checkProfileOnline(f.partner);
                  const fTheme = getFriendshipTheme(f.chatTheme);
                  return (
                    <button
                      key={f.friendshipId}
                      type="button"
                      onClick={() => {
                        setSelectedFriendshipId(f.friendshipId);
                        setMobileChatOpen(true);
                        setConfirmUnfriendId(null);
                      }}
                      className={`w-full rounded-2xl p-2.5 flex items-center gap-3 text-left transition-all cursor-pointer ${
                        isActive
                          ? 'bg-teal-500/12 dark:bg-teal-500/18 ring-1 ring-teal-500/30'
                          : 'hover:bg-light-surface-container-low dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <ProfileAvatar
                          src={f.partner.photoUrl}
                          name={f.partner.name}
                          className="w-12 h-12 rounded-2xl"
                        />
                        {partnerOnline && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#231F2B]" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-headline text-[14.5px] font-bold truncate">
                            {f.partner.name.split(' ')[0]}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ background: fTheme.previewCss }}
                            title={`Tema: ${fTheme.label}`}
                          />
                        </div>
                        <p className="font-label text-[11px] text-teal-700 dark:text-teal-300 truncate">
                          {f.vibe}
                        </p>
                        <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {lastMsg
                            ? `${lastMsg.sender === 'me' ? 'Tu: ' : ''}${lastMsg.text}`
                            : 'Conversa pronta — envia o primeiro olá!'}
                        </p>
                      </div>

                      {unread > 0 && (
                        <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#0284C7] text-white text-[10.5px] font-bold flex items-center justify-center tabular-nums shrink-0">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Personalized Friend Thread Canvas */}
          <div
            className={`lg:col-span-8 rounded-3xl ring-1 ring-black/[0.06] dark:ring-white/[0.08] shadow-xs overflow-hidden flex flex-col min-h-[520px] max-h-[680px] ${
              mobileChatOpen ? 'flex' : 'hidden lg:flex'
            } ${activeTheme.canvasClass}`}
          >
            {!activeFriendship ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 gap-3">
                <div className="w-16 h-16 rounded-3xl bg-teal-500/12 text-teal-600 dark:text-teal-300 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
                    palette
                  </span>
                </div>
                <h3 className="font-headline text-title-md font-bold">
                  Chat de Amizade
                </h3>
              </div>
            ) : (
              <>
                {/* Personalized Chat Header */}
                <div className="bg-white/90 dark:bg-[#1B1822]/90 backdrop-blur-md border-b border-black/[0.06] dark:border-white/[0.08] px-3.5 py-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setMobileChatOpen(false)}
                        aria-label="Voltar à lista de amigos"
                        className="lg:hidden w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          arrow_back
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onInspectProfile(activeFriendship.partner)}
                        className="relative shrink-0 cursor-pointer"
                      >
                        <ProfileAvatar
                          src={activeFriendship.partner.photoUrl}
                          name={activeFriendship.partner.name}
                          className="w-10 h-10 rounded-2xl"
                        />
                        {checkProfileOnline(activeFriendship.partner) && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#1B1822]" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectProfile(activeFriendship.partner)}
                            className="font-headline text-[15.5px] font-bold truncate hover:underline cursor-pointer"
                          >
                            {activeFriendship.partner.name}
                          </button>
                        </div>
                        <p className="font-body text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {checkProfileOnline(activeFriendship.partner) ? 'Online agora · ' : ''}
                          {activeFriendship.partner.city}
                        </p>
                      </div>
                    </div>

                    {/* Theme, Vibe, Unfriend Controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Vibe Picker Button */}
                      <div className="relative" ref={vibePickerRef}>
                        <button
                          type="button"
                          onClick={() => {
                            setShowVibePicker((v) => !v);
                            setShowThemePicker(false);
                          }}
                          className="px-2.5 py-1.5 rounded-full bg-teal-500/12 text-teal-800 dark:text-teal-200 font-label text-[11.5px] hover:bg-teal-500/20 transition-colors cursor-pointer max-w-[130px] truncate"
                          title="Alterar vibe da amizade"
                        >
                          {activeFriendship.vibe}
                        </button>
                        {showVibePicker && (
                          <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#231F2B] shadow-xl ring-1 ring-black/[0.08] dark:ring-white/[0.12] p-2 z-30 flex flex-col gap-1">
                            <span className="px-2 py-1 font-label text-[11px] font-semibold uppercase tracking-wider text-light-outline dark:text-dark-outline">
                              Vibe desta amizade
                            </span>
                            {FRIENDSHIP_VIBES.map((v) => (
                              <button
                                key={v}
                                type="button"
                                onClick={() => void handleChangeVibe(v)}
                                className={`w-full text-left px-2.5 py-1.5 rounded-xl font-label text-label-sm transition-colors cursor-pointer ${
                                  activeFriendship.vibe === v
                                    ? 'bg-teal-500/15 text-teal-700 dark:text-teal-200 font-semibold'
                                    : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                {v}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Wallpaper / Bubble Theme Picker */}
                      <div className="relative" ref={themePickerRef}>
                        <button
                          type="button"
                          onClick={() => {
                            setShowThemePicker((v) => !v);
                            setShowVibePicker(false);
                          }}
                          title="Personalizar tema do chat"
                          aria-label="Personalizar tema do chat"
                          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] hover:bg-light-surface-container flex items-center justify-center cursor-pointer"
                        >
                          <span
                            className="w-4 h-4 rounded-full ring-2 ring-white dark:ring-[#231F2B]"
                            style={{ background: activeTheme.previewCss }}
                          />
                        </button>
                        {showThemePicker && (
                          <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#231F2B] shadow-xl ring-1 ring-black/[0.08] dark:ring-white/[0.12] p-2.5 z-30 flex flex-col gap-1.5">
                            <span className="px-1.5 font-label text-[11px] font-semibold uppercase tracking-wider text-light-outline dark:text-dark-outline">
                              Tema do Chat de Amizade
                            </span>
                            {FRIENDSHIP_CHAT_THEMES.map((t) => {
                              const selected = activeTheme.id === t.id;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => void handleChangeTheme(t.id)}
                                  className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 font-label text-label-sm transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-teal-500/12 text-teal-800 dark:text-teal-200 font-semibold'
                                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2">
                                    <span
                                      className="w-4 h-4 rounded-full shrink-0"
                                      style={{ background: t.previewCss }}
                                    />
                                    <span>{t.label}</span>
                                  </span>
                                  {selected && (
                                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                      check
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setConfirmUnfriendId((curr) =>
                            curr === activeFriendship.friendshipId
                              ? null
                              : activeFriendship.friendshipId
                          )
                        }
                        title="Desfazer amizade"
                        aria-label="Desfazer amizade"
                        className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] hover:text-red-600 flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          person_remove
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Inline safe confirm for removing friendship */}
                  {confirmUnfriendId === activeFriendship.friendshipId && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-800/40 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="text-red-900 dark:text-red-200">
                        Remover {activeFriendship.partner.name.split(' ')[0]} da lista de amigos?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmUnfriendId(null)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 font-label cursor-pointer"
                        >
                          Manter
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConfirmUnfriend(activeFriendship.friendshipId)}
                          className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-label font-semibold cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Shared Interests Strip */}
                  {activeSharedInterests.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      <span className="font-label text-[11px] font-semibold text-teal-700 dark:text-teal-300 shrink-0">
                        Em comum:
                      </span>
                      {activeSharedInterests.slice(0, 6).map((item) => (
                        <span
                          key={item}
                          className="px-2 py-0.5 rounded-full bg-teal-500/10 text-teal-800 dark:text-teal-200 font-label text-[11px] whitespace-nowrap"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Message Stream */}
                <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                  {activeFriendship.messages.length === 0 ? (
                    <div className="my-auto mx-auto max-w-sm rounded-3xl bg-white/85 dark:bg-[#1E2530]/85 backdrop-blur-md p-5 text-center ring-1 ring-black/[0.05] dark:ring-white/[0.08] flex flex-col items-center gap-2.5">
                      <span
                        className={`material-symbols-outlined text-[28px] ${activeTheme.accentTextClass}`}
                        aria-hidden="true"
                      >
                        waving_hand
                      </span>
                      <p className="font-headline text-title-sm font-bold">
                        Nova amizade com {activeFriendship.partner.name.split(' ')[0]}!
                      </p>
                    </div>
                  ) : (
                    activeFriendship.messages.map((msg) => {
                      const isMe = msg.sender === 'me';

                      if (msg.kind === 'activity') {
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[84%] sm:max-w-[74%] rounded-2xl p-3.5 ${
                                isMe ? activeTheme.myBubbleClass : activeTheme.friendBubbleClass
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-[11px] font-label font-semibold uppercase tracking-wider opacity-90 mb-1">
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  event_available
                                </span>
                                <span>Convite de Rolê</span>
                              </div>
                              <p className="font-body text-body-md leading-snug">{msg.text}</p>
                              <div className="mt-2 flex items-center justify-between gap-3">
                                {!isMe ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleSendChat(
                                        'Topo sim! Que dia e hora dá melhor para ti?',
                                        'text'
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-full bg-teal-600 text-white font-label text-[11px] font-semibold hover:bg-teal-700 cursor-pointer"
                                  >
                                    Topar convite!
                                  </button>
                                ) : (
                                  <span />
                                )}
                                <span className="text-[10.5px] opacity-75 tabular-nums">
                                  {msg.timestamp}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      if (msg.kind === 'icebreaker') {
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[84%] sm:max-w-[74%] rounded-2xl p-3.5 ${
                                isMe ? activeTheme.myBubbleClass : activeTheme.friendBubbleClass
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-[11px] font-label font-semibold uppercase tracking-wider opacity-90 mb-1">
                                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                  lightbulb
                                </span>
                                <span>Quebra-gelo de Amizade</span>
                              </div>
                              <p className="font-body text-body-md leading-snug">{msg.text}</p>
                              <div className="mt-1.5 text-right text-[10.5px] opacity-75 tabular-nums">
                                {msg.timestamp}
                              </div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 ${
                              isMe
                                ? `${activeTheme.myBubbleClass} rounded-br-md`
                                : `${activeTheme.friendBubbleClass} rounded-bl-md`
                            }`}
                          >
                            <p
                              className={`font-body whitespace-pre-wrap break-words leading-snug ${
                                isEmojiOnlyText(msg.text)
                                  ? 'text-[30px] leading-tight tracking-wide py-0.5'
                                  : 'text-body-md'
                              }`}
                            >
                              {msg.text}
                            </p>
                            <div className="mt-1 text-right text-[10px] opacity-70 tabular-nums">
                              {msg.timestamp}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Activity Invites Drawer ("Combinar rolê") */}
                {showActivitiesDrawer && (
                  <div className="bg-white/95 dark:bg-[#1B1822]/95 border-t border-black/[0.06] dark:border-white/[0.08] p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-label text-label-sm font-semibold text-teal-800 dark:text-teal-200">
                        Enviar convite rápido de atividade
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowActivitiesDrawer(false)}
                        className="text-xs font-label text-light-outline hover:text-light-on-surface cursor-pointer"
                      >
                        Fechar
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {FRIEND_ACTIVITY_INVITES.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() =>
                            void handleSendChat(`${act.emoji} ${act.title}: ${act.message}`, 'activity')
                          }
                          className="rounded-xl bg-teal-500/10 hover:bg-teal-500/20 px-2.5 py-2 text-left transition-colors cursor-pointer"
                        >
                          <span className="font-label text-label-sm font-semibold block truncate">
                            {act.emoji} {act.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Personalized Composer */}
                <form
                  onSubmit={handleComposerSubmit}
                  className="bg-white/95 dark:bg-[#1B1822]/95 backdrop-blur-md border-t border-black/[0.06] dark:border-white/[0.08] p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setShowActivitiesDrawer((v) => !v)}
                      className={`px-2.5 py-1 rounded-full font-label text-[11.5px] inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                        showActivitiesDrawer
                          ? `${activeTheme.accentBgClass} text-white`
                          : 'bg-teal-500/10 text-teal-800 dark:text-teal-200 hover:bg-teal-500/18'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        event_available
                      </span>
                      <span>Combinar rolê</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const pick =
                          FRIEND_ICEBREAKERS[
                            Math.floor(Math.random() * FRIEND_ICEBREAKERS.length)
                          ];
                        void handleSendChat(pick, 'icebreaker');
                      }}
                      className="px-2.5 py-1 rounded-full bg-sky-500/10 text-sky-800 dark:text-sky-200 hover:bg-sky-500/18 font-label text-[11.5px] inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        lightbulb
                      </span>
                      <span>Quebra-gelo</span>
                    </button>
                  </div>

                  <ChatEmojiPanel
                    open={showEmojiPicker}
                    onSelectEmoji={handleInsertEmoji}
                    onClose={() => setShowEmojiPicker(false)}
                    accentTone="teal"
                  />

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker((v) => !v)}
                      aria-label="Inserir emoji"
                      aria-expanded={showEmojiPicker}
                      title="Inserir emoji"
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        showEmojiPicker
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-teal-600'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        mood
                      </span>
                    </button>

                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={draftMsg}
                      onChange={(e) => setDraftMsg(e.target.value)}
                      onKeyDown={handleComposerKeyDown}
                      placeholder={`Conversar com ${activeFriendship.partner.name.split(' ')[0]}...`}
                      className="flex-1 resize-none rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-teal-500 max-h-[120px]"
                    />
                    <button
                      type="submit"
                      disabled={!draftMsg.trim() || sendingMsg}
                      aria-label="Enviar mensagem de amizade"
                      className={`w-10 h-10 rounded-full text-white flex items-center justify-center shrink-0 shadow-xs transition-all disabled:opacity-45 cursor-pointer ${activeTheme.accentBgClass}`}
                    >
                      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                        send
                      </span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
