import { getTodayDateKey } from '../data/momentsData';
import {
  DEFAULT_CHAT_ROOMS,
  KUPIDO_POINT_RULES,
  PointsActionType,
  REWARD_BADGES,
  REWARD_FRAMES,
  REWARD_TITLES,
  RoomReactionType,
  getLevelForPoints,
} from '../data/roomsAndRewardsData';
import { supabase } from '../lib/supabase';
import { DiscoverProfile, RegistrationData, calculateAge } from '../types/kupido';
import {
  DbProfileRow,
  fetchBlockedUserIds,
  isMissingSchemaError,
  isUuid,
  mapDbRowToDiscoverProfile,
  translateSupabaseError,
} from './kupidoService';

export interface ChatRoomItem {
  id: string;
  name: string;
  description: string;
  category: string;
  emoji: string;
  isEvent: boolean;
  hostId: string | null;
  createdAt: string;
  recentMessagesCount: number;
}

export interface UserRewardsState {
  userId: string;
  points: number;
  equippedBadge: string;
  equippedFrame: string;
  equippedTitle: string;
  roomHighlight: boolean;
}

export interface RoomMessageItem {
  id: string;
  roomId: string;
  senderId: string;
  senderProfile: DiscoverProfile;
  senderRewards: UserRewardsState;
  content: string;
  createdAt: string;
  reactions: {
    counts: Record<RoomReactionType, number>;
    total: number;
    myReaction: RoomReactionType | null;
  };
}

interface DbRoomRow {
  id: string;
  name: string;
  description: string;
  category: string;
  emoji: string;
  is_event: boolean;
  host_id: string | null;
  created_at: string;
}

interface DbRoomMessageRow {
  id: string;
  room_id: string;
  sender_id: string;
  content: string;
  created_at: string;
}

interface DbRoomReactionRow {
  id: string;
  message_id: string;
  user_id: string;
  reaction: RoomReactionType;
}

interface DbUserRewardsRow {
  user_id: string;
  points: number;
  equipped_badge: string;
  equipped_frame: string;
  equipped_title: string;
  room_highlight: boolean;
}

const DEFAULT_REWARDS = (userId: string): UserRewardsState => ({
  userId,
  points: 0,
  equippedBadge: 'curioso',
  equippedFrame: 'none',
  equippedTitle: 'Novo por aqui',
  roomHighlight: false,
});

const LOCAL_REWARDS_KEY = (userId: string) => `kupido_rewards_state_${userId}`;
const LOCAL_POINTS_DEDUP_KEY = (userId: string) => `kupido_points_dedup_${userId}`;

function readLocalRewards(userId: string): UserRewardsState {
  try {
    const raw = window.localStorage.getItem(LOCAL_REWARDS_KEY(userId));
    if (!raw) return DEFAULT_REWARDS(userId);
    const parsed = JSON.parse(raw) as Partial<UserRewardsState>;
    return { ...DEFAULT_REWARDS(userId), ...parsed, userId };
  } catch {
    return DEFAULT_REWARDS(userId);
  }
}

function saveLocalRewards(state: UserRewardsState): void {
  try {
    window.localStorage.setItem(LOCAL_REWARDS_KEY(state.userId), JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function buildSelfRoomProfile(userId: string, user: RegistrationData): DiscoverProfile {
  const photos = [user.profilePhoto, ...user.galleryPhotos].filter(
    (item): item is string => Boolean(item)
  );
  return {
    id: userId,
    name: user.displayName || user.fullName || 'Você',
    age: calculateAge(user.dob),
    gender: user.gender === 'Masculino' ? 'Homem' : 'Mulher',
    rawGender: user.gender,
    country: user.country,
    city: user.city || 'Maputo',
    distanceKm: 0,
    bio: user.bio || 'Membro Kupido.',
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
    photoUrl: photos[0] || null,
    photos,
    accentTone: 'rose',
    likesUser: false,
    initialMessage: '',
    isRemote: true,
  };
}

export async function fetchMyRewards(userId: string): Promise<UserRewardsState> {
  if (!isUuid(userId)) return readLocalRewards(userId);

  const { data, error } = await supabase
    .from('user_rewards')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error.message)) {
      return readLocalRewards(userId);
    }
    return readLocalRewards(userId);
  }

  if (!data) {
    const local = readLocalRewards(userId);
    await supabase.from('user_rewards').upsert(
      {
        user_id: userId,
        equipped_badge: local.equippedBadge,
        equipped_frame: local.equippedFrame,
        equipped_title: local.equippedTitle,
        room_highlight: local.roomHighlight,
      },
      { onConflict: 'user_id' }
    );
    return local;
  }

  const row = data as DbUserRewardsRow;
  const mapped: UserRewardsState = {
    userId: row.user_id,
    points: Math.max(0, row.points || 0),
    equippedBadge: row.equipped_badge || 'curioso',
    equippedFrame: row.equipped_frame || 'none',
    equippedTitle: row.equipped_title || 'Novo por aqui',
    roomHighlight: Boolean(row.room_highlight),
  };
  saveLocalRewards(mapped);
  return mapped;
}

export async function updateMyRewardsEquipment(
  userId: string,
  currentPoints: number,
  patch: Partial<Pick<UserRewardsState, 'equippedBadge' | 'equippedFrame' | 'equippedTitle' | 'roomHighlight'>>
): Promise<UserRewardsState> {
  const levelInfo = getLevelForPoints(currentPoints);
  const myLevel = levelInfo.current.level;
  const prev = await fetchMyRewards(userId);

  let nextBadge = prev.equippedBadge;
  if (patch.equippedBadge) {
    const found = REWARD_BADGES.find((b) => b.id === patch.equippedBadge);
    if (found && myLevel >= found.minLevel) {
      nextBadge = found.id;
    }
  }

  let nextFrame = prev.equippedFrame;
  if (patch.equippedFrame) {
    const found = REWARD_FRAMES.find((f) => f.id === patch.equippedFrame);
    if (found && myLevel >= found.minLevel) {
      nextFrame = found.id;
    }
  }

  let nextTitle = prev.equippedTitle;
  if (patch.equippedTitle) {
    const found = REWARD_TITLES.find((t) => t.id === patch.equippedTitle);
    if (found && myLevel >= found.minLevel) {
      nextTitle = found.id;
    }
  }

  let nextHighlight = prev.roomHighlight;
  if (typeof patch.roomHighlight === 'boolean') {
    nextHighlight = myLevel >= 4 ? patch.roomHighlight : false;
  }

  const nextState: UserRewardsState = {
    ...prev,
    points: currentPoints,
    equippedBadge: nextBadge,
    equippedFrame: nextFrame,
    equippedTitle: nextTitle,
    roomHighlight: nextHighlight,
  };
  saveLocalRewards(nextState);

  if (isUuid(userId)) {
    const { error } = await supabase.from('user_rewards').upsert(
      {
        user_id: userId,
        equipped_badge: nextState.equippedBadge,
        equipped_frame: nextState.equippedFrame,
        equipped_title: nextState.equippedTitle,
        room_highlight: nextState.roomHighlight,
      },
      { onConflict: 'user_id' }
    );
    if (error && !isMissingSchemaError(error.message)) {
      throw new Error(translateSupabaseError(error.message));
    }
  }

  return nextState;
}

export async function awardKupidoPoints(
  userId: string,
  action: PointsActionType,
  dedupKey: string,
  targetUserId?: string | null
): Promise<{ awardedPoints: number; totalPoints: number }> {
  if (!isUuid(userId) || !dedupKey.trim()) {
    return { awardedPoints: 0, totalPoints: 0 };
  }

  const rule = KUPIDO_POINT_RULES.find((r) => r.action === action);
  const pts = rule?.points || 0;
  if (pts <= 0) return { awardedPoints: 0, totalPoints: 0 };

  const { data, error } = await supabase.rpc('award_kupido_points', {
    p_action: action,
    p_dedup_key: dedupKey.trim(),
    p_target_user_id: targetUserId || null,
  });

  if (!error && data && typeof data === 'object') {
    const result = data as { awarded_points?: number; total_points?: number };
    const awardedPoints = Number(result.awarded_points || 0);
    const totalPoints = Number(result.total_points || 0);
    if (!targetUserId || targetUserId === userId) {
      const local = readLocalRewards(userId);
      saveLocalRewards({ ...local, points: totalPoints });
    }
    return { awardedPoints, totalPoints };
  }

  // Fallback local deduplication if updated SQL RPC isn't applied yet
  const isOutdatedRpc = Boolean(
    error && error.message.toLowerCase().includes('tipo de atividade desconhecido')
  );
  if (error && !isMissingSchemaError(error.message) && !isOutdatedRpc) {
    return { awardedPoints: 0, totalPoints: readLocalRewards(userId).points };
  }

  if (targetUserId && targetUserId !== userId) {
    return { awardedPoints: 0, totalPoints: readLocalRewards(userId).points };
  }

  try {
    const rawSet = window.localStorage.getItem(LOCAL_POINTS_DEDUP_KEY(userId));
    const seenKeys: string[] = rawSet ? (JSON.parse(rawSet) as string[]) : [];
    if (seenKeys.includes(dedupKey)) {
      return { awardedPoints: 0, totalPoints: readLocalRewards(userId).points };
    }
    const nextKeys = [...seenKeys.slice(-199), dedupKey];
    window.localStorage.setItem(LOCAL_POINTS_DEDUP_KEY(userId), JSON.stringify(nextKeys));
    const local = readLocalRewards(userId);
    const nextTotal = local.points + pts;
    saveLocalRewards({ ...local, points: nextTotal });
    return { awardedPoints: pts, totalPoints: nextTotal };
  } catch {
    return { awardedPoints: 0, totalPoints: 0 };
  }
}

export async function fetchChatRooms(): Promise<{
  rooms: ChatRoomItem[];
  schemaMissing?: boolean;
}> {
  const { data: roomsData, error: roomsError } = await supabase
    .from('chat_rooms')
    .select('*')
    .order('is_event', { ascending: false })
    .order('created_at', { ascending: true });

  if (roomsError) {
    if (isMissingSchemaError(roomsError.message)) {
      return {
        rooms: DEFAULT_CHAT_ROOMS.map((seed) => ({
          id: seed.id,
          name: seed.name,
          description: seed.description,
          category: seed.category,
          emoji: seed.emoji,
          isEvent: false,
          hostId: null,
          createdAt: new Date().toISOString(),
          recentMessagesCount: 0,
        })),
        schemaMissing: true,
      };
    }
    throw new Error(translateSupabaseError(roomsError.message));
  }

  const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recentMsgs } = await supabase
    .from('chat_room_messages')
    .select('room_id')
    .gte('created_at', sinceIso)
    .limit(400);

  const countByRoom = new Map<string, number>();
  ((recentMsgs || []) as { room_id: string }[]).forEach((row) => {
    countByRoom.set(row.room_id, (countByRoom.get(row.room_id) || 0) + 1);
  });

  const dbRooms = (roomsData || []) as DbRoomRow[];
  const rooms: ChatRoomItem[] = dbRooms.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    emoji: r.emoji,
    isEvent: Boolean(r.is_event),
    hostId: r.host_id,
    createdAt: r.created_at,
    recentMessagesCount: countByRoom.get(r.id) || 0,
  }));

  return { rooms };
}

export async function createEventRoom(
  userId: string,
  input: { name: string; description: string; category: string; emoji: string }
): Promise<{ room: ChatRoomItem; awardedPoints: number; totalPoints: number }> {
  if (!isUuid(userId)) {
    throw new Error('Inicie sessão para organizar um evento nas salas.');
  }

  const cleanName = input.name.trim();
  const cleanDescription = input.description.trim();
  if (cleanName.length < 3) {
    throw new Error('Escolha um título com pelo menos 3 caracteres.');
  }

  const roomId = `event-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await supabase
    .from('chat_rooms')
    .insert({
      id: roomId,
      name: cleanName.slice(0, 60),
      description: cleanDescription.slice(0, 180) || 'Evento ao vivo organizado pela comunidade.',
      category: input.category || 'Social',
      emoji: input.emoji || '🎉',
      is_event: true,
      host_id: userId,
      starts_at: new Date().toISOString(),
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  const todayKey = getTodayDateKey();
  const rewardRes = await awardKupidoPoints(userId, 'host_event', `host_event_day:${todayKey}`);

  const row = data as DbRoomRow;
  return {
    room: {
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      emoji: row.emoji,
      isEvent: true,
      hostId: row.host_id,
      createdAt: row.created_at,
      recentMessagesCount: 0,
    },
    awardedPoints: rewardRes.awardedPoints,
    totalPoints: rewardRes.totalPoints,
  };
}

export async function deleteEventRoom(userId: string, roomId: string): Promise<void> {
  if (!isUuid(userId)) return;
  const { error } = await supabase
    .from('chat_rooms')
    .delete()
    .eq('id', roomId)
    .eq('host_id', userId)
    .eq('is_event', true);

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function fetchRoomMessagesAndParticipants(
  roomId: string,
  myUserId: string,
  myUser: RegistrationData,
  extraParticipantIds: string[] = []
): Promise<{
  messages: RoomMessageItem[];
  profilesById: Record<string, DiscoverProfile>;
  rewardsById: Record<string, UserRewardsState>;
  schemaMissing?: boolean;
}> {
  if (!isUuid(myUserId)) {
    return {
      messages: [],
      profilesById: { [myUserId]: buildSelfRoomProfile(myUserId, myUser) },
      rewardsById: { [myUserId]: readLocalRewards(myUserId) },
    };
  }

  const [msgsRes, blockedSet] = await Promise.all([
    supabase
      .from('chat_room_messages')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .limit(80),
    fetchBlockedUserIds(myUserId),
  ]);

  if (msgsRes.error) {
    if (isMissingSchemaError(msgsRes.error.message)) {
      return {
        messages: [],
        profilesById: { [myUserId]: buildSelfRoomProfile(myUserId, myUser) },
        rewardsById: { [myUserId]: readLocalRewards(myUserId) },
        schemaMissing: true,
      };
    }
    throw new Error(translateSupabaseError(msgsRes.error.message));
  }

  const rawMessages = ((msgsRes.data || []) as DbRoomMessageRow[])
    .filter((m) => !blockedSet.has(m.sender_id))
    .reverse();

  const messageIds = rawMessages.map((m) => m.id);
  const { data: reactionsData } =
    messageIds.length > 0
      ? await supabase
          .from('chat_room_message_reactions')
          .select('*')
          .in('message_id', messageIds)
      : { data: [] };

  const rawReactions = (reactionsData || []) as DbRoomReactionRow[];

  const allUserIds = Array.from(
    new Set([
      ...rawMessages.map((m) => m.sender_id),
      ...extraParticipantIds.filter((id) => !blockedSet.has(id)),
    ])
  ).filter((id) => isUuid(id));

  const otherIds = allUserIds.filter((id) => id !== myUserId);

  const [profilesRes, rewardsRes, myRewards] = await Promise.all([
    otherIds.length > 0
      ? supabase.from('profiles').select('*').in('id', otherIds)
      : Promise.resolve({ data: [] }),
    allUserIds.length > 0
      ? supabase.from('user_rewards').select('*').in('user_id', allUserIds)
      : Promise.resolve({ data: [] }),
    fetchMyRewards(myUserId),
  ]);

  const profilesById: Record<string, DiscoverProfile> = {
    [myUserId]: buildSelfRoomProfile(myUserId, myUser),
  };

  ((profilesRes.data || []) as DbProfileRow[]).forEach((row) => {
    profilesById[row.id] = mapDbRowToDiscoverProfile(row, myUser.city || 'Maputo', new Set());
  });

  const rewardsById: Record<string, UserRewardsState> = {
    [myUserId]: myRewards,
  };

  ((rewardsRes.data || []) as DbUserRewardsRow[]).forEach((row) => {
    rewardsById[row.user_id] = {
      userId: row.user_id,
      points: Math.max(0, row.points || 0),
      equippedBadge: row.equipped_badge || 'curioso',
      equippedFrame: row.equipped_frame || 'none',
      equippedTitle: row.equipped_title || 'Novo por aqui',
      roomHighlight: Boolean(row.room_highlight),
    };
  });

  const reactionsByMessage = new Map<string, DbRoomReactionRow[]>();
  rawReactions.forEach((r) => {
    const arr = reactionsByMessage.get(r.message_id) || [];
    arr.push(r);
    reactionsByMessage.set(r.message_id, arr);
  });

  const messages: RoomMessageItem[] = rawMessages.map((m) => {
    const senderProfile =
      profilesById[m.sender_id] ||
      ({
        ...buildSelfRoomProfile(m.sender_id, myUser),
        id: m.sender_id,
        name: 'Membro Kupido',
        photoUrl: null,
        photos: [],
      } satisfies DiscoverProfile);

    const senderRewards = rewardsById[m.sender_id] || DEFAULT_REWARDS(m.sender_id);
    const rxRows = reactionsByMessage.get(m.id) || [];
    const counts: Record<RoomReactionType, number> = {
      heart: 0,
      laugh: 0,
      fire: 0,
      clap: 0,
    };
    let myReaction: RoomReactionType | null = null;
    rxRows.forEach((r) => {
      if (r.reaction in counts) counts[r.reaction] += 1;
      if (r.user_id === myUserId) myReaction = r.reaction;
    });

    const total = counts.heart + counts.laugh + counts.fire + counts.clap;

    return {
      id: m.id,
      roomId: m.room_id,
      senderId: m.sender_id,
      senderProfile,
      senderRewards,
      content: m.content,
      createdAt: m.created_at,
      reactions: {
        counts,
        total,
        myReaction,
      },
    };
  });

  return { messages, profilesById, rewardsById };
}

export async function sendRoomMessage(
  userId: string,
  roomId: string,
  content: string
): Promise<void> {
  if (!isUuid(userId)) {
    throw new Error('Inicie sessão para participar na sala.');
  }
  const trimmed = content.trim();
  if (!trimmed) return;

  const { error } = await supabase.from('chat_room_messages').insert({
    room_id: roomId,
    sender_id: userId,
    content: trimmed.slice(0, 800),
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function toggleRoomMessageReaction(
  userId: string,
  messageId: string,
  reaction: RoomReactionType,
  currentReaction: RoomReactionType | null
): Promise<void> {
  if (!isUuid(userId)) return;

  if (currentReaction === reaction) {
    const { error } = await supabase
      .from('chat_room_message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(translateSupabaseError(error.message));
    }
    return;
  }

  const { error } = await supabase.from('chat_room_message_reactions').upsert(
    {
      message_id: messageId,
      user_id: userId,
      reaction,
    },
    { onConflict: 'message_id,user_id' }
  );

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}
