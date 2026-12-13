import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getTodayDateKey } from '../../data/momentsData';
import {
  QUICK_ROOM_EMOJIS,
  ROOM_CATEGORIES,
  ROOM_MESSAGE_REACTIONS,
  RoomCategory,
  RoomReactionType,
  getBadgeMeta,
  getFrameMeta,
  getLevelForPoints,
} from '../../data/roomsAndRewardsData';
import { supabase } from '../../lib/supabase';
import {
  ChatRoomItem,
  RoomMessageItem,
  UserRewardsState,
  awardKupidoPoints,
  buildSelfRoomProfile,
  createEventRoom,
  deleteEventRoom,
  fetchChatRooms,
  fetchRoomMessagesAndParticipants,
  sendRoomMessage,
  toggleRoomMessageReaction,
} from '../../services/roomsService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { ProfileAvatar } from './ProfileAvatar';

interface RoomsTabProps {
  userId: string;
  user: RegistrationData;
  rewards: UserRewardsState;
  onRewardsChanged: (nextPoints?: number) => void;
  onOpenRewardsModal: () => void;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onOpenBlindDate?: () => void;
}

interface PresenceParticipant {
  userId: string;
  roomId: string | null;
  name: string;
  photoUrl: string | null;
}

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RoomsTab({
  userId,
  user,
  rewards,
  onRewardsChanged,
  onOpenRewardsModal,
  onInspectProfile,
  onOpenBlindDate,
}: RoomsTabProps) {
  const [rooms, setRooms] = useState<ChatRoomItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<RoomCategory>('Todas');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [pointsToast, setPointsToast] = useState<string | null>(null);

  // Presence map across all rooms (roomId -> unique userId -> presence payload)
  const [presenceList, setPresenceList] = useState<PresenceParticipant[]>([]);
  const lobbyChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Active room chat state
  const [messages, setMessages] = useState<RoomMessageItem[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, DiscoverProfile>>({});
  const [rewardsById, setRewardsById] = useState<Record<string, UserRewardsState>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draft, setDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [openReactionPickerFor, setOpenReactionPickerFor] = useState<string | null>(null);

  // Create Event modal state
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [eventName, setEventName] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventCategory, setEventCategory] = useState<string>('Social');
  const [eventEmoji, setEventEmoji] = useState<string>('🎉');
  const [creatingEvent, setCreatingEvent] = useState(false);

  const messageInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const selfProfile = useMemo(() => buildSelfRoomProfile(userId, user), [userId, user]);
  const levelInfo = useMemo(() => getLevelForPoints(rewards.points), [rewards.points]);

  const loadRooms = useCallback(async (silent = false) => {
    if (!silent) setLoadingRooms(true);
    try {
      const res = await fetchChatRooms();
      setRooms(res.rooms);
      setSchemaMissing(Boolean(res.schemaMissing));
    } catch (err) {
      if (!silent) {
        setErrorText(
          err instanceof Error ? err.message : 'Não foi possível carregar as salas.'
        );
      }
    } finally {
      if (!silent) setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms(false);
  }, [loadRooms]);

  useEffect(() => {
    if (!pointsToast) return;
    const t = window.setTimeout(() => setPointsToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [pointsToast]);

  // Global Realtime Presence + Rooms table updates
  useEffect(() => {
    const channel = supabase.channel('kupido-salas-presence-v1', {
      config: { presence: { key: userId } },
    });
    lobbyChannelRef.current = channel;

    const syncPresence = () => {
      const state = channel.presenceState<PresenceParticipant>();
      const flattened: PresenceParticipant[] = [];
      const seenUser = new Set<string>();
      Object.values(state).forEach((entries) => {
        entries.forEach((entry) => {
          if (entry.userId && !seenUser.has(entry.userId)) {
            seenUser.add(entry.userId);
            flattened.push(entry);
          }
        });
      });
      setPresenceList(flattened);
    };

    channel
      .on('presence', { event: 'sync' }, syncPresence)
      .on('presence', { event: 'join' }, syncPresence)
      .on('presence', { event: 'leave' }, syncPresence)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_rooms' },
        () => {
          void loadRooms(true);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void channel.track({
            userId,
            roomId: activeRoomId,
            name: selfProfile.name,
            photoUrl: selfProfile.photoUrl,
          });
        }
      });

    return () => {
      lobbyChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [userId, selfProfile.name, selfProfile.photoUrl, loadRooms]);

  // Update tracked roomId whenever user enters or leaves a room
  useEffect(() => {
    const channel = lobbyChannelRef.current;
    if (!channel) return;
    void channel.track({
      userId,
      roomId: activeRoomId,
      name: selfProfile.name,
      photoUrl: selfProfile.photoUrl,
    });
  }, [activeRoomId, userId, selfProfile.name, selfProfile.photoUrl]);

  const onlineUserIdsInActiveRoom = useMemo(() => {
    if (!activeRoomId) return [];
    return presenceList
      .filter((p) => p.roomId === activeRoomId)
      .map((p) => p.userId);
  }, [presenceList, activeRoomId]);

  const onlineCountByRoom = useMemo(() => {
    const map: Record<string, number> = {};
    presenceList.forEach((p) => {
      if (p.roomId) {
        map[p.roomId] = (map[p.roomId] || 0) + 1;
      }
    });
    return map;
  }, [presenceList]);

  const loadActiveRoomData = useCallback(
    async (roomId: string, silent = false) => {
      if (!silent) setLoadingMessages(true);
      try {
        const res = await fetchRoomMessagesAndParticipants(
          roomId,
          userId,
          user,
          onlineUserIdsInActiveRoom
        );
        setMessages(res.messages);
        setProfilesById(res.profilesById);
        setRewardsById(res.rewardsById);
        if (res.schemaMissing) setSchemaMissing(true);
        setErrorText(null);
      } catch (err) {
        if (!silent) {
          setErrorText(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar as mensagens desta sala.'
          );
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [userId, user, onlineUserIdsInActiveRoom]
  );

  // Load room feed + subscribe to real-time messages and reactions for the active room
  useEffect(() => {
    if (!activeRoomId) return;
    void loadActiveRoomData(activeRoomId, false);

    const roomChannel = supabase
      .channel(`kupido-room-feed-${activeRoomId}-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_room_messages',
          filter: `room_id=eq.${activeRoomId}`,
        },
        () => {
          void loadActiveRoomData(activeRoomId, true);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_room_message_reactions',
        },
        () => {
          void loadActiveRoomData(activeRoomId, true);
          onRewardsChanged();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(roomChannel);
    };
  }, [activeRoomId, userId, loadActiveRoomData, onRewardsChanged]);

  useEffect(() => {
    if (activeRoomId && messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeRoomId, messages.length]);

  const handleEnterRoom = async (room: ChatRoomItem) => {
    setActiveRoomId(room.id);
    setShowEmojiPicker(false);
    setOpenReactionPickerFor(null);
    const todayKey = getTodayDateKey();
    const res = await awardKupidoPoints(userId, 'join_room', `join_room:${room.id}:${todayKey}`);
    if (res.awardedPoints > 0) {
      onRewardsChanged(res.totalPoints);
      setPointsToast(`+${res.awardedPoints} Kupido Points por participar em "${room.name}"!`);
    }
  };

  const handleSendRoomMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeRoomId) return;
    const text = draft.trim();
    if (!text) return;

    setSendingMessage(true);
    setErrorText(null);
    setDraft('');
    setShowEmojiPicker(false);
    try {
      await sendRoomMessage(userId, activeRoomId, text);
      await loadActiveRoomData(activeRoomId, true);
    } catch (err) {
      setDraft(text);
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível enviar a mensagem na sala.'
      );
    } finally {
      setSendingMessage(false);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setDraft((prev) => `${prev}${emoji}`);
    messageInputRef.current?.focus();
  };

  const handleToggleReaction = async (msg: RoomMessageItem, reaction: RoomReactionType) => {
    setOpenReactionPickerFor(null);

    // Optimistic update
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msg.id) return m;
        const nextCounts = { ...m.reactions.counts };
        const prevRx = m.reactions.myReaction;
        if (prevRx) nextCounts[prevRx] = Math.max(0, nextCounts[prevRx] - 1);
        const nextMy = prevRx === reaction ? null : reaction;
        if (nextMy) nextCounts[nextMy] += 1;
        const total = nextCounts.heart + nextCounts.laugh + nextCounts.fire + nextCounts.clap;
        return { ...m, reactions: { counts: nextCounts, total, myReaction: nextMy } };
      })
    );

    try {
      await toggleRoomMessageReaction(userId, msg.id, reaction, msg.reactions.myReaction);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível registar a reação.'
      );
      if (activeRoomId) void loadActiveRoomData(activeRoomId, true);
    }
  };

  const handleCreateEvent = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingEvent(true);
    setErrorText(null);
    try {
      const res = await createEventRoom(userId, {
        name: eventName,
        description: eventDescription,
        category: eventCategory,
        emoji: eventEmoji,
      });
      setRooms((prev) => [res.room, ...prev]);
      setShowCreateEvent(false);
      setEventName('');
      setEventDescription('');
      if (res.awardedPoints > 0) {
        onRewardsChanged(res.totalPoints);
        setPointsToast(`+${res.awardedPoints} Kupido Points por organizar "${res.room.name}"!`);
      }
      setActiveRoomId(res.room.id);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível criar o evento.'
      );
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleDeleteEvent = async (room: ChatRoomItem) => {
    try {
      await deleteEventRoom(userId, room.id);
      setRooms((prev) => prev.filter((r) => r.id !== room.id));
      setActiveRoomId(null);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível encerrar este evento.'
      );
    }
  };

  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      if (selectedCategory === 'Todas') return true;
      if (selectedCategory === 'Eventos') return room.isEvent;
      return room.category === selectedCategory;
    });
  }, [rooms, selectedCategory]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || null,
    [rooms, activeRoomId]
  );

  // Merge online participants + recent speakers into unique participant chips
  const roomParticipants = useMemo(() => {
    if (!activeRoomId) return [];
    const seen = new Set<string>();
    const list: { profile: DiscoverProfile; online: boolean; rewards: UserRewardsState }[] = [];

    presenceList
      .filter((p) => p.roomId === activeRoomId)
      .forEach((p) => {
        if (seen.has(p.userId)) return;
        seen.add(p.userId);
        const profile =
          profilesById[p.userId] ||
          (p.userId === userId
            ? selfProfile
            : {
                ...selfProfile,
                id: p.userId,
                name: p.name || 'Membro Kupido',
                photoUrl: p.photoUrl || null,
                photos: p.photoUrl ? [p.photoUrl] : [],
              });
        list.push({
          profile,
          online: true,
          rewards: rewardsById[p.userId] || {
            userId: p.userId,
            points: 0,
            equippedBadge: 'curioso',
            equippedFrame: 'none',
            equippedTitle: 'Novo por aqui',
            roomHighlight: false,
          },
        });
      });

    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (seen.has(m.senderId)) continue;
      seen.add(m.senderId);
      list.push({
        profile: m.senderProfile,
        online: false,
        rewards: m.senderRewards,
      });
      if (list.length >= 18) break;
    }

    return list;
  }, [activeRoomId, presenceList, profilesById, rewardsById, messages, userId, selfProfile]);

  // === ACTIVE ROOM VIEW ===
  if (activeRoom) {
    const onlineCount = Math.max(1, onlineCountByRoom[activeRoom.id] || 0);

    return (
      <div className="max-w-3xl mx-auto w-full flex-1 flex flex-col gap-3">
        {pointsToast && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink px-4 py-2.5 flex items-center justify-between gap-2 shadow-sm font-label text-label-sm"
          >
            <span>{pointsToast}</span>
            <button
              type="button"
              onClick={onOpenRewardsModal}
              className="underline text-kupido-pink shrink-0 cursor-pointer"
            >
              Ver nível
            </button>
          </div>
        )}

        {errorText && (
          <div
            role="alert"
            className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-2.5 flex items-center justify-between gap-3 font-body text-body-sm"
          >
            <span>{errorText}</span>
            <button type="button" onClick={() => setErrorText(null)} className="cursor-pointer">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        <section className="surface-card-lg rounded-[26px] flex flex-col overflow-hidden h-[calc(100dvh-164px)] md:h-[calc(100dvh-146px)] min-h-[460px]">
          {/* Room Header */}
          <div className="px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveRoomId(null)}
                aria-label="Voltar às salas"
                className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface flex items-center justify-center hover:bg-light-surface-container shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  arrow_back
                </span>
              </button>

              <div className="w-10 h-10 rounded-2xl bg-kupido-pink/12 flex items-center justify-center text-[20px] shrink-0">
                <span aria-hidden="true">{activeRoom.emoji}</span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                    {activeRoom.name}
                  </h1>
                  {activeRoom.isEvent && (
                    <span className="px-2 py-0.5 rounded-full bg-kupido-pink/12 text-kupido-pink font-label text-[10.5px] shrink-0">
                      Evento
                    </span>
                  )}
                </div>
                <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {activeRoom.description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-label text-[11.5px] tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                <span>{onlineCount} online</span>
              </span>

              {activeRoom.isEvent && activeRoom.hostId === userId && (
                <button
                  type="button"
                  onClick={() => void handleDeleteEvent(activeRoom)}
                  aria-label="Encerrar evento"
                  title="Encerrar evento"
                  className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-error dark:text-dark-error flex items-center justify-center hover:bg-light-error-container/60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    delete_outline
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Participants Strip (Clickable photos to visit profiles) */}
          <div className="px-4 py-2.5 border-b border-black/[0.05] dark:border-white/[0.08] bg-light-surface-container-low/55 dark:bg-white/[0.025] flex items-center gap-2.5 overflow-x-auto no-scrollbar shrink-0">
            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap shrink-0">
              Na sala:
            </span>
            {roomParticipants.map(({ profile, online, rewards: pRewards }) => {
              const frame = getFrameMeta(pRewards.equippedFrame);
              const firstName = profile.name.split(' ')[0];
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => onInspectProfile(profile)}
                  title={`Visitar perfil de ${profile.name}`}
                  className="inline-flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-full bg-white dark:bg-[#231F2B] ring-1 ring-black/[0.05] dark:ring-white/[0.08] hover:ring-kupido-pink/50 transition-all shrink-0 cursor-pointer"
                >
                  <div className="relative">
                    <ProfileAvatar
                      src={profile.photoUrl}
                      name={profile.name}
                      className={`w-6 h-6 rounded-full ${frame.ringClass}`}
                      textClassName="text-[11px]"
                    />
                    {online && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#231F2B]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <span className="font-label text-[11.5px] text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                    {profile.id === userId ? 'Você' : firstName}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Real-time Messages Feed */}
          <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
            {loadingMessages ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center py-8">
                <span className="material-symbols-outlined text-[26px] text-kupido-pink animate-spin" aria-hidden="true">
                  progress_activity
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  A ligar à sala em tempo real...
                </p>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center py-10 px-4">
                <div className="w-12 h-12 rounded-2xl bg-kupido-pink/12 text-kupido-pink flex items-center justify-center text-[24px]">
                  <span aria-hidden="true">{activeRoom.emoji}</span>
                </div>
                <h2 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
                  Ainda sem mensagens nesta sala
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                  Diga olá ou partilhe a sua opinião sobre {activeRoom.name.toLowerCase()} para começar a conversa!
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMe = msg.senderId === userId;
                const badge = getBadgeMeta(msg.senderRewards.equippedBadge);
                const frame = getFrameMeta(msg.senderRewards.equippedFrame);
                const hasHighlight = msg.senderRewards.roomHighlight;
                const pickerOpen = openReactionPickerFor === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => onInspectProfile(msg.senderProfile)}
                      aria-label={`Visitar perfil de ${msg.senderProfile.name}`}
                      className="shrink-0 mt-0.5 cursor-pointer"
                    >
                      <ProfileAvatar
                        src={msg.senderProfile.photoUrl}
                        name={msg.senderProfile.name}
                        className={`w-9 h-9 rounded-full ${frame.ringClass}`}
                        textClassName="text-[12px]"
                      />
                    </button>

                    <div
                      className={`max-w-[80%] sm:max-w-[74%] flex flex-col gap-1 ${
                        isMe ? 'items-end' : 'items-start'
                      }`}
                    >
                      {/* Sender Name + Badge + Title */}
                      <div
                        className={`flex items-center gap-1.5 flex-wrap px-1 ${
                          isMe ? 'justify-end' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onInspectProfile(msg.senderProfile)}
                          className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface hover:text-kupido-pink transition-colors cursor-pointer"
                        >
                          {isMe ? 'Você' : msg.senderProfile.name.split(' ')[0]}
                        </button>
                        <span className="text-[12px]" title={badge.label} aria-hidden="true">
                          {badge.emoji}
                        </span>
                        {msg.senderRewards.equippedTitle && (
                          <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {msg.senderRewards.equippedTitle}
                          </span>
                        )}
                        <span className="font-body text-[10.5px] text-light-outline dark:text-dark-outline tabular-nums">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                      </div>

                      {/* Message Bubble */}
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed break-words whitespace-pre-wrap ${
                          hasHighlight
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-light-on-surface dark:text-dark-on-surface ring-1 ring-amber-400/45 shadow-xs'
                            : isMe
                              ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                              : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {msg.content}
                      </div>

                      {/* Reactions Display + React Button */}
                      <div
                        className={`flex items-center gap-1 flex-wrap relative ${
                          isMe ? 'justify-end' : ''
                        }`}
                      >
                        {ROOM_MESSAGE_REACTIONS.map((rx) => {
                          const count = msg.reactions.counts[rx.type] || 0;
                          if (count === 0) return null;
                          const active = msg.reactions.myReaction === rx.type;
                          return (
                            <button
                              key={rx.type}
                              type="button"
                              onClick={() => void handleToggleReaction(msg, rx.type)}
                              className={`px-2 py-0.5 rounded-full text-[11.5px] inline-flex items-center gap-1 transition-all cursor-pointer ${
                                active
                                  ? 'bg-kupido-pink/15 text-kupido-pink ring-1 ring-kupido-pink/35 font-semibold'
                                  : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container'
                              }`}
                            >
                              <span aria-hidden="true">{rx.emoji}</span>
                              <span className="tabular-nums">{count}</span>
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() =>
                            setOpenReactionPickerFor((prev) => (prev === msg.id ? null : msg.id))
                          }
                          aria-label="Reagir à mensagem"
                          className="px-2 py-0.5 rounded-full bg-black/[0.04] dark:bg-white/[0.06] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-kupido-pink inline-flex items-center gap-0.5 text-[11.5px] transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            add_reaction
                          </span>
                        </button>

                        {pickerOpen && (
                          <div
                            className={`absolute bottom-full mb-1 z-20 rounded-full bg-white dark:bg-[#231F2B] shadow-lg ring-1 ring-black/[0.08] dark:ring-white/[0.12] px-2 py-1 flex items-center gap-1 ${
                              isMe ? 'right-0' : 'left-0'
                            }`}
                          >
                            {ROOM_MESSAGE_REACTIONS.map((rx) => (
                              <button
                                key={rx.type}
                                type="button"
                                aria-label={rx.label}
                                onClick={() => void handleToggleReaction(msg, rx.type)}
                                className="w-8 h-8 rounded-full hover:bg-light-surface-container-low dark:hover:bg-white/[0.1] flex items-center justify-center text-[17px] transition-transform hover:scale-110 cursor-pointer"
                              >
                                {rx.emoji}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Emoji Tray */}
          {showEmojiPicker && (
            <div className="px-4 py-2.5 border-t border-black/[0.05] dark:border-white/[0.08] bg-light-surface-container-low/80 dark:bg-white/[0.04] flex flex-wrap gap-1.5 shrink-0">
              {QUICK_ROOM_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleInsertEmoji(emoji)}
                  className="w-9 h-9 rounded-xl bg-white dark:bg-[#231F2B] hover:scale-105 transition-transform flex items-center justify-center text-[18px] shadow-2xs cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => void handleSendRoomMessage(e)}
            className="p-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={() => setShowEmojiPicker((v) => !v)}
              aria-label="Inserir emoji"
              aria-expanded={showEmojiPicker}
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                showEmojiPicker
                  ? 'bg-kupido-pink text-white'
                  : 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                mood
              </span>
            </button>

            <input
              ref={messageInputRef}
              type="text"
              maxLength={800}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Escreva em ${activeRoom.name}...`}
              className="flex-1 min-w-0 h-10 rounded-full bg-light-surface-container-low dark:bg-white/[0.07] px-4 font-body text-[14.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
            />

            <button
              type="submit"
              disabled={sendingMessage || !draft.trim()}
              aria-label="Enviar mensagem"
              className="w-10 h-10 rounded-full bg-kupido-pink text-white flex items-center justify-center shrink-0 hover:brightness-95 active:scale-95 transition-all disabled:opacity-45 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                send
              </span>
            </button>
          </form>
        </section>
      </div>
    );
  }

  // === LOBBY VIEW ===
  return (
    <div className="max-w-5xl mx-auto w-full flex flex-col gap-4">
      {schemaMissing && (
        <div
          role="alert"
          className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container p-4 font-body text-body-sm"
        >
          Para guardar mensagens das salas em tempo real e os seus Kupido Points, execute o script SQL atualizado no Supabase SQL Editor.
        </div>
      )}

      {pointsToast && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink px-4 py-2.5 flex items-center justify-between gap-2 shadow-sm font-label text-label-sm"
        >
          <span>{pointsToast}</span>
          <button
            type="button"
            onClick={onOpenRewardsModal}
            className="underline text-kupido-pink shrink-0 cursor-pointer"
          >
            Ver recompensas
          </button>
        </div>
      )}

      {errorText && (
        <div
          role="alert"
          className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-2.5 flex items-center justify-between gap-3 font-body text-body-sm"
        >
          <span>{errorText}</span>
          <button type="button" onClick={() => setErrorText(null)} className="cursor-pointer">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* Top Hero + Kupido Points Banner */}
      <section className="surface-card-lg rounded-[26px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="font-headline text-[21px] sm:text-[24px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Salas de Conversa
        </h1>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onOpenRewardsModal}
            className="px-3.5 py-2 min-h-[42px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-[12.5px] inline-flex items-center gap-2 hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span aria-hidden="true">{getBadgeMeta(rewards.equippedBadge).emoji}</span>
            <span>
              Nív. {levelInfo.current.level} ·{' '}
              <strong className="text-kupido-pink tabular-nums">{rewards.points} pts</strong>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateEvent(true)}
            className="px-4 py-2 min-h-[42px] rounded-full bg-kupido-pink text-white font-label text-[12.5px] shadow-sm hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add_circle
            </span>
            <span>Organizar evento (+30 pts)</span>
          </button>
        </div>
      </section>

      {/* Conhecer às cegas Highlight Entry */}
      {onOpenBlindDate && (
        <button
          type="button"
          onClick={onOpenBlindDate}
          className="surface-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left ring-1 ring-kupido-pink/20 hover:ring-kupido-pink/45 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-kupido-pink/12 dark:bg-kupido-pink/20 text-kupido-pink flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                visibility_off
              </span>
            </div>
            <div className="min-w-0">
              <div className="font-label text-[13.5px] text-light-on-surface dark:text-dark-on-surface truncate">
                Conhecer às cegas
              </div>
            </div>
          </div>
          <span className="font-label text-[12.5px] text-kupido-pink shrink-0">
            Entrar →
          </span>
        </button>
      )}

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {ROOM_CATEGORIES.map((category) => {
          const active = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`px-3.5 py-2 min-h-[36px] rounded-full font-label text-[12.5px] whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                  : 'bg-white dark:bg-[#1C1922] text-light-on-surface-variant dark:text-dark-on-surface-variant ring-1 ring-black/[0.05] dark:ring-white/[0.08] hover:text-light-on-surface dark:hover:text-white'
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Rooms Grid */}
      {loadingRooms ? (
        <div className="surface-card rounded-[24px] p-10 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-[28px] text-kupido-pink animate-spin" aria-hidden="true">
            progress_activity
          </span>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            A carregar salas públicas...
          </p>
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="surface-card rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-[28px] text-kupido-pink" aria-hidden="true">
            forum
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Ainda não existem salas nesta categoria. Crie um evento ao vivo!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredRooms.map((room) => {
            const online = onlineCountByRoom[room.id] || 0;
            return (
              <article
                key={room.id}
                className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-shadow"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-11 h-11 rounded-2xl bg-kupido-pink/12 flex items-center justify-center text-[22px] shrink-0">
                      <span aria-hidden="true">{room.emoji}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {room.isEvent && (
                        <span className="px-2.5 py-0.5 rounded-full bg-kupido-pink/12 text-kupido-pink font-label text-[11px]">
                          Evento
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-full bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[11px] tabular-nums inline-flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            online > 0 ? 'bg-emerald-500' : 'bg-light-outline dark:bg-dark-outline'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{online} online</span>
                      </span>
                    </div>
                  </div>

                  <h2 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface leading-snug">
                    {room.name}
                  </h2>
                </div>

                <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <span className="font-body text-[11.5px] text-light-outline dark:text-dark-outline tabular-nums">
                    {room.recentMessagesCount}{' '}
                    {room.recentMessagesCount === 1 ? 'mensagem hoje' : 'mensagens hoje'}
                  </span>

                  <button
                    type="button"
                    onClick={() => void handleEnterRoom(room)}
                    className="px-4 py-2 min-h-[38px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-[12.5px] hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
                  >
                    Entrar na sala
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Organize Event Modal */}
      {showCreateEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-event-title"
        >
          <form
            onSubmit={(e) => void handleCreateEvent(e)}
            className="w-full sm:max-w-md bg-light-surface-bright dark:bg-[#18151D] rounded-t-[28px] sm:rounded-[28px] p-5 shadow-2xl ring-1 ring-black/[0.06] dark:ring-white/[0.1] flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="create-event-title"
                className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface"
              >
                Organizar evento nas salas
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateEvent(false)}
                aria-label="Fechar"
                className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="event-name-input"
                className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Nome do evento
              </label>
              <input
                id="event-name-input"
                type="text"
                required
                maxLength={60}
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="Ex.: Noite de Kizomba & Afrobeats"
                className="w-full h-11 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] px-4 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:ring-2 focus:ring-kupido-pink/30 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="event-category-select"
                  className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  Categoria
                </label>
                <select
                  id="event-category-select"
                  value={eventCategory}
                  onChange={(e) => setEventCategory(e.target.value)}
                  className="h-11 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] px-3 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                >
                  {ROOM_CATEGORIES.filter((c) => c !== 'Todas' && c !== 'Eventos').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                  Ícone
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {['🎉', '❤️', '🎵', '⚽', '✈️', '😂', '🌙', '☕'].map((emo) => (
                    <button
                      key={emo}
                      type="button"
                      onClick={() => setEventEmoji(emo)}
                      className={`w-9 h-10 rounded-xl flex items-center justify-center text-[18px] shrink-0 cursor-pointer ${
                        eventEmoji === emo
                          ? 'bg-kupido-pink/15 ring-1 ring-kupido-pink'
                          : 'bg-light-surface-container-low dark:bg-white/[0.07]'
                      }`}
                    >
                      {emo}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="event-desc-input"
                className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              >
                Tema da conversa
              </label>
              <textarea
                id="event-desc-input"
                rows={2}
                maxLength={180}
                value={eventDescription}
                onChange={(e) => setEventDescription(e.target.value)}
                placeholder="Descreva o assunto para atrair pessoas com os mesmos gostos..."
                className="w-full resize-none rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] px-4 py-2.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface focus:ring-2 focus:ring-kupido-pink/30 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreateEvent(false)}
                className="px-4 py-2.5 min-h-[42px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] font-label text-label-sm cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creatingEvent || eventName.trim().length < 3}
                className="px-5 py-2.5 min-h-[42px] rounded-full bg-kupido-pink text-white font-label text-label-sm hover:brightness-95 disabled:opacity-55 cursor-pointer"
              >
                {creatingEvent ? 'A criar...' : 'Criar evento'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
