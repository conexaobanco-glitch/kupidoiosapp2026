import {
  TruthOrDareCategory,
  TruthOrDareRoomCategory,
  TruthOrDareType,
  pickRandomTodPrompt,
} from '../data/truthOrDareQuestions';
import { supabase } from '../lib/supabase';
import { DiscoverProfile, RegistrationData } from '../types/kupido';
import {
  DbProfileRow,
  fetchBlockedUserIds,
  isMissingSchemaError,
  isUuid,
  mapDbRowToDiscoverProfile,
  translateSupabaseError,
} from './kupidoService';
import { buildSelfRoomProfile } from './roomsService';

export interface TodRoomSummary {
  id: string;
  code: string;
  title: string;
  hostId: string;
  hostName: string;
  hostPhotoUrl: string | null;
  category: TruthOrDareRoomCategory;
  isPrivate: boolean;
  status: 'waiting' | 'playing' | 'ended';
  roundNumber: number;
  participantsCount: number;
  participantPreviews: Array<{ id: string; name: string; photoUrl: string | null }>;
  createdAt: string;
  updatedAt: string;
}

export interface TodParticipant {
  userId: string;
  profile: DiscoverProfile;
  joinedAt: string;
  completedCount: number;
  skippedCount: number;
}

export type TodEventType =
  | 'join'
  | 'leave'
  | 'choose'
  | 'answer'
  | 'complete'
  | 'skip'
  | 'cheer'
  | 'chat';

export interface TodEventItem {
  id: string;
  roomId: string;
  actorId: string;
  actorName: string;
  actorPhotoUrl: string | null;
  eventType: TodEventType;
  choice: TruthOrDareType | null;
  content: string;
  createdAt: string;
}

export interface TodRoomState {
  id: string;
  code: string;
  title: string;
  hostId: string;
  category: TruthOrDareRoomCategory;
  isPrivate: boolean;
  status: 'waiting' | 'playing' | 'ended';
  currentPlayerId: string | null;
  currentChoice: TruthOrDareType | null;
  currentPromptId: string | null;
  currentPromptText: string | null;
  currentPromptCategory: TruthOrDareCategory | null;
  roundNumber: number;
  usedPromptIds: string[];
  participants: TodParticipant[];
  events: TodEventItem[];
}

interface DbTodRoomRow {
  id: string;
  code: string;
  title: string;
  host_id: string;
  category: TruthOrDareRoomCategory;
  is_private: boolean;
  status: 'waiting' | 'playing' | 'ended';
  current_player_id: string | null;
  current_choice: TruthOrDareType | null;
  current_prompt_id: string | null;
  current_prompt_text: string | null;
  current_prompt_category: TruthOrDareCategory | null;
  round_number: number;
  used_prompt_ids: string[] | null;
  created_at: string;
  updated_at: string;
}

interface DbTodParticipantRow {
  room_id: string;
  user_id: string;
  joined_at: string;
  last_seen_at: string;
  completed_count: number;
  skipped_count: number;
}

interface DbTodEventRow {
  id: string;
  room_id: string;
  actor_id: string;
  event_type: TodEventType;
  choice: TruthOrDareType | null;
  content: string;
  created_at: string;
}

function isSchemaMissingRpcOrTable(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    isMissingSchemaError(message) ||
    lower.includes('could not find the function') ||
    lower.includes('function public.') ||
    lower.includes('tod_rooms')
  );
}

async function fetchProfilesByIds(
  ids: string[],
  selfUserId: string,
  selfUser?: RegistrationData
): Promise<Map<string, DiscoverProfile>> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => isUuid(id))));
  const map = new Map<string, DiscoverProfile>();

  if (selfUser && isUuid(selfUserId)) {
    map.set(selfUserId, buildSelfRoomProfile(selfUserId, selfUser));
  }

  if (uniqueIds.length === 0) return map;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .in('id', uniqueIds);

  if (!error && data) {
    (data as DbProfileRow[]).forEach((row) => {
      map.set(
        row.id,
        mapDbRowToDiscoverProfile(row, selfUser?.city || 'Maputo', new Set())
      );
    });
  }

  return map;
}

export async function fetchOpenTodRooms(
  userId: string
): Promise<{ rooms: TodRoomSummary[]; schemaMissing?: boolean }> {
  if (!isUuid(userId)) {
    return { rooms: [] };
  }

  const [blockedIds, roomsRes] = await Promise.all([
    fetchBlockedUserIds(userId).catch(() => new Set<string>()),
    supabase
      .from('tod_rooms')
      .select('*')
      .neq('status', 'ended')
      .order('updated_at', { ascending: false })
      .limit(24),
  ]);

  if (roomsRes.error) {
    if (isSchemaMissingRpcOrTable(roomsRes.error.message)) {
      return { rooms: [], schemaMissing: true };
    }
    throw new Error(translateSupabaseError(roomsRes.error.message));
  }

  const roomRows = ((roomsRes.data || []) as DbTodRoomRow[]).filter(
    (room) => !blockedIds.has(room.host_id)
  );

  if (roomRows.length === 0) {
    return { rooms: [] };
  }

  const roomIds = roomRows.map((r) => r.id);
  const { data: participantsData } = await supabase
    .from('tod_participants')
    .select('*')
    .in('room_id', roomIds)
    .order('joined_at', { ascending: true });

  const participantRows = ((participantsData || []) as DbTodParticipantRow[]).filter(
    (p) => !blockedIds.has(p.user_id)
  );

  const profileIds = [
    ...roomRows.map((r) => r.host_id),
    ...participantRows.map((p) => p.user_id),
  ];
  const profileMap = await fetchProfilesByIds(profileIds, userId);

  const participantsByRoom = new Map<string, DbTodParticipantRow[]>();
  participantRows.forEach((row) => {
    const list = participantsByRoom.get(row.room_id) || [];
    list.push(row);
    participantsByRoom.set(row.room_id, list);
  });

  const summaries: TodRoomSummary[] = roomRows
    .map((room) => {
      const hostProfile = profileMap.get(room.host_id);
      const roomParticipants = participantsByRoom.get(room.id) || [];
      const participantPreviews = roomParticipants.slice(0, 4).map((p) => {
        const prof = profileMap.get(p.user_id);
        return {
          id: p.user_id,
          name: prof?.name || 'Jogador',
          photoUrl: prof?.photoUrl || null,
        };
      });

      return {
        id: room.id,
        code: room.code,
        title: room.title,
        hostId: room.host_id,
        hostName: hostProfile?.name || 'Anfitrião',
        hostPhotoUrl: hostProfile?.photoUrl || null,
        category: room.category,
        isPrivate: Boolean(room.is_private),
        status: room.status,
        roundNumber: room.round_number || 0,
        participantsCount: roomParticipants.length,
        participantPreviews,
        createdAt: room.created_at,
        updatedAt: room.updated_at,
      };
    })
    .filter((summary) => summary.participantsCount > 0 || summary.hostId === userId);

  return { rooms: summaries };
}

export async function createTodRoom(
  userId: string,
  title: string,
  category: TruthOrDareRoomCategory,
  isPrivate: boolean
): Promise<{ roomId: string; code: string }> {
  if (!isUuid(userId)) {
    throw new Error('Inicie sessão com uma conta registada para criar uma mesa.');
  }

  const { data, error } = await supabase.rpc('create_tod_room', {
    p_title: title.trim() || 'Mesa de Verdade ou Consequência',
    p_category: category,
    p_is_private: isPrivate,
  });

  if (error) {
    if (isSchemaMissingRpcOrTable(error.message)) {
      throw new Error(
        'As mesas multiplayer ainda não foram ativadas no Supabase. Execute o script SQL atualizado.'
      );
    }
    throw new Error(translateSupabaseError(error.message));
  }

  const payload = (data || {}) as { room_id?: string; code?: string };
  if (!payload.room_id) {
    throw new Error('Não foi possível abrir a mesa.');
  }

  return {
    roomId: payload.room_id,
    code: payload.code || '',
  };
}

export async function joinTodRoom(userId: string, roomId: string): Promise<void> {
  if (!isUuid(userId)) {
    throw new Error('Inicie sessão com uma conta registada para jogar.');
  }

  const { error } = await supabase.rpc('join_tod_room', { p_room_id: roomId });
  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function joinTodRoomByCode(
  userId: string,
  code: string
): Promise<{ roomId: string; code: string }> {
  if (!isUuid(userId)) {
    throw new Error('Inicie sessão com uma conta registada para entrar por código.');
  }

  const { data, error } = await supabase.rpc('join_tod_room_by_code', {
    p_code: code.trim().toUpperCase(),
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  const payload = (data || {}) as { room_id?: string; code?: string };
  if (!payload.room_id) {
    throw new Error('Mesa não encontrada.');
  }

  return {
    roomId: payload.room_id,
    code: payload.code || code.trim().toUpperCase(),
  };
}

export async function fetchTodRoomState(
  userId: string,
  roomId: string,
  selfUser?: RegistrationData
): Promise<TodRoomState | null> {
  if (!isUuid(userId) || !isUuid(roomId)) return null;

  const [blockedIds, roomRes, participantsRes, eventsRes] = await Promise.all([
    fetchBlockedUserIds(userId).catch(() => new Set<string>()),
    supabase.from('tod_rooms').select('*').eq('id', roomId).maybeSingle(),
    supabase
      .from('tod_participants')
      .select('*')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true }),
    supabase
      .from('tod_events')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .limit(60),
  ]);

  if (roomRes.error || !roomRes.data) {
    return null;
  }

  const room = roomRes.data as DbTodRoomRow;
  if (room.status === 'ended') {
    return null;
  }

  const participantRows = ((participantsRes.data || []) as DbTodParticipantRow[]).filter(
    (p) => !blockedIds.has(p.user_id)
  );
  const eventRows = ((eventsRes.data || []) as DbTodEventRow[])
    .filter((e) => !blockedIds.has(e.actor_id))
    .reverse();

  const profileIds = [
    ...participantRows.map((p) => p.user_id),
    ...eventRows.map((e) => e.actor_id),
  ];
  const profileMap = await fetchProfilesByIds(profileIds, userId, selfUser);

  const participants: TodParticipant[] = participantRows.map((row) => {
    const profile = profileMap.get(row.user_id) || {
      id: row.user_id,
      name: 'Jogador Kupido',
      age: 24,
      gender: 'Mulher',
      country: 'Moçambique',
      city: 'Maputo',
      distanceKm: 0,
      bio: '',
      profession: 'Membro Kupido',
      education: '',
      lookingFor: 'Conhecer pessoas novas',
      interestedIn: 'Ambos',
      minAge: 18,
      maxAge: 60,
      maxDistanceKm: 100,
      personality: 'Equilibrado',
      hasChildren: 'Não',
      smokes: 'Não',
      drinks: 'Socialmente',
      interests: [],
      languages: ['Português'],
      photoUrl: null,
      photos: [],
      accentTone: 'rose',
      likesUser: false,
      initialMessage: '',
      isRemote: true,
    };

    return {
      userId: row.user_id,
      profile,
      joinedAt: row.joined_at,
      completedCount: row.completed_count || 0,
      skippedCount: row.skipped_count || 0,
    };
  });

  const events: TodEventItem[] = eventRows.map((row) => {
    const actor = profileMap.get(row.actor_id);
    return {
      id: row.id,
      roomId: row.room_id,
      actorId: row.actor_id,
      actorName: actor?.name || 'Jogador',
      actorPhotoUrl: actor?.photoUrl || null,
      eventType: row.event_type,
      choice: row.choice,
      content: row.content,
      createdAt: row.created_at,
    };
  });

  return {
    id: room.id,
    code: room.code,
    title: room.title,
    hostId: room.host_id,
    category: room.category,
    isPrivate: Boolean(room.is_private),
    status: room.status,
    currentPlayerId: room.current_player_id,
    currentChoice: room.current_choice,
    currentPromptId: room.current_prompt_id,
    currentPromptText: room.current_prompt_text,
    currentPromptCategory: room.current_prompt_category,
    roundNumber: room.round_number || 0,
    usedPromptIds: Array.isArray(room.used_prompt_ids) ? room.used_prompt_ids : [],
    participants,
    events,
  };
}

export async function chooseTodPrompt(
  userId: string,
  roomId: string,
  choice: TruthOrDareType,
  roomCategory: TruthOrDareRoomCategory,
  usedPromptIds: string[]
): Promise<void> {
  if (!isUuid(userId)) {
    throw new Error('Sessão inválida.');
  }

  const picked = pickRandomTodPrompt(choice, roomCategory, usedPromptIds);

  const { error } = await supabase.rpc('tod_choose_prompt', {
    p_room_id: roomId,
    p_choice: choice,
    p_prompt_id: picked.id,
    p_prompt_text: picked.text,
    p_prompt_category: picked.category,
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function finishTodTurn(
  userId: string,
  roomId: string,
  outcome: 'complete' | 'skip',
  answer?: string
): Promise<void> {
  if (!isUuid(userId)) {
    throw new Error('Sessão inválida.');
  }

  const { error } = await supabase.rpc('tod_finish_turn', {
    p_room_id: roomId,
    p_outcome: outcome,
    p_answer: answer?.trim() || null,
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function sendTodEventMessage(
  userId: string,
  roomId: string,
  eventType: 'chat' | 'cheer' | 'answer',
  content: string,
  choice: TruthOrDareType | null = null
): Promise<void> {
  if (!isUuid(userId)) {
    throw new Error('Sessão inválida.');
  }
  const clean = content.trim();
  if (!clean) return;

  const { error } = await supabase.from('tod_events').insert({
    room_id: roomId,
    actor_id: userId,
    event_type: eventType,
    choice,
    content: clean.slice(0, 500),
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function leaveTodRoom(userId: string, roomId: string): Promise<void> {
  if (!isUuid(userId) || !isUuid(roomId)) return;
  await supabase.rpc('leave_tod_room', { p_room_id: roomId });
}
