import { supabase } from '../lib/supabase';
import { DiscoverProfile, InterestedInOption } from '../types/kupido';
import {
  DbProfileRow,
  isMissingSchemaError,
  isUuid,
  mapDbRowToDiscoverProfile,
  translateSupabaseError,
} from './kupidoService';

export type SpeedDatingPreference = InterestedInOption; // 'Homens' | 'Mulheres' | 'Ambos'

export interface SpeedDatingSession {
  id: string;
  userA: string;
  userB: string;
  partnerId: string;
  partnerProfile: DiscoverProfile;
  status: 'active' | 'deciding' | 'matched' | 'ended';
  startedAt: string;
  endsAt: string;
  myDecision: 'like' | 'pass' | null;
  partnerDecision: 'like' | 'pass' | null;
  createdMatchId: string | null;
}

export interface SpeedDatingMessage {
  id: string;
  sessionId: string;
  senderId: string;
  content: string;
  createdAt: string;
}

interface DbSpeedSessionRow {
  id: string;
  user_a: string;
  user_b: string;
  status: 'active' | 'deciding' | 'matched' | 'ended';
  started_at: string;
  ends_at: string;
  decision_a: 'like' | 'pass' | null;
  decision_b: 'like' | 'pass' | null;
  created_match_id: string | null;
}

interface DbSpeedMessageRow {
  id: string;
  session_id: string;
  sender_id: string;
  content: string;
  created_at: string;
}

export const SPEED_DATING_DURATION_SECONDS = 120;

export const SPEED_DATING_ICEBREAKERS = [
  'Qual seria o teu encontro perfeito de 2 horas?',
  'Praia ao pôr do sol ou jantar com música ao vivo?',
  'Qual música não sai da tua playlist esta semana?',
  'O que mais valorizas numa primeira conversa?',
] as const;

export const SPEED_DATING_EMOJIS = [
  '❤️',
  '😊',
  '😂',
  '🔥',
  '✨',
  '😍',
  '🥂',
  '🎵',
  '🌹',
  '👋',
] as const;

export async function fetchSpeedDatingWaitingCount(
  lookingFor: SpeedDatingPreference
): Promise<{ count: number; schemaMissing?: boolean }> {
  const { data, error } = await supabase.rpc('get_speed_dating_waiting_count', {
    p_looking_for: lookingFor,
  });

  if (error) {
    if (isMissingSchemaError(error.message) || error.message.toLowerCase().includes('function')) {
      return { count: 0, schemaMissing: true };
    }
    return { count: 0 };
  }

  return { count: typeof data === 'number' ? data : Number(data || 0) };
}

export async function joinSpeedDatingQueue(
  userId: string,
  lookingFor: SpeedDatingPreference
): Promise<{
  status: 'waiting' | 'matched';
  sessionId: string | null;
  schemaMissing?: boolean;
}> {
  if (!isUuid(userId)) {
    throw new Error('Inicie sessão com uma conta registada para entrar no Speed Dating.');
  }

  const { data, error } = await supabase.rpc('join_speed_dating_queue', {
    p_looking_for: lookingFor,
  });

  if (error) {
    if (isMissingSchemaError(error.message) || error.message.toLowerCase().includes('function')) {
      return { status: 'waiting', sessionId: null, schemaMissing: true };
    }
    throw new Error(translateSupabaseError(error.message));
  }

  const payload = (data || {}) as { status?: string; session_id?: string | null };
  return {
    status: payload.status === 'matched' && payload.session_id ? 'matched' : 'waiting',
    sessionId: payload.session_id || null,
  };
}

async function hydrateSpeedDatingSession(
  row: DbSpeedSessionRow,
  myUserId: string,
  myCity: string
): Promise<SpeedDatingSession | null> {
  const isUserA = row.user_a === myUserId;
  const partnerId = isUserA ? row.user_b : row.user_a;

  const { data: profileData, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', partnerId)
    .maybeSingle();

  if (profileError || !profileData) {
    return null;
  }

  const partnerProfile = mapDbRowToDiscoverProfile(
    profileData as DbProfileRow,
    myCity || 'Maputo',
    new Set(),
    row.created_match_id || undefined
  );

  return {
    id: row.id,
    userA: row.user_a,
    userB: row.user_b,
    partnerId,
    partnerProfile,
    status: row.status,
    startedAt: row.started_at,
    endsAt: row.ends_at,
    myDecision: isUserA ? row.decision_a : row.decision_b,
    partnerDecision: isUserA ? row.decision_b : row.decision_a,
    createdMatchId: row.created_match_id,
  };
}

export async function fetchSpeedDatingSessionById(
  sessionId: string,
  myUserId: string,
  myCity: string
): Promise<{ session: SpeedDatingSession | null; schemaMissing?: boolean }> {
  if (!isUuid(sessionId) || !isUuid(myUserId)) {
    return { session: null };
  }

  const { data, error } = await supabase
    .from('speed_dating_sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error.message)) {
      return { session: null, schemaMissing: true };
    }
    throw new Error(translateSupabaseError(error.message));
  }

  if (!data) return { session: null };
  const hydrated = await hydrateSpeedDatingSession(data as DbSpeedSessionRow, myUserId, myCity);
  return { session: hydrated };
}

export async function fetchLatestActiveSpeedDatingSession(
  myUserId: string,
  myCity: string
): Promise<{ session: SpeedDatingSession | null; schemaMissing?: boolean }> {
  if (!isUuid(myUserId)) return { session: null };

  const { data, error } = await supabase
    .from('speed_dating_sessions')
    .select('*')
    .or(`user_a.eq.${myUserId},user_b.eq.${myUserId}`)
    .in('status', ['active', 'deciding'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error.message)) {
      return { session: null, schemaMissing: true };
    }
    return { session: null };
  }

  if (!data) return { session: null };

  const row = data as DbSpeedSessionRow;
  const isUserA = row.user_a === myUserId;
  const myDecision = isUserA ? row.decision_a : row.decision_b;
  if (row.status === 'deciding' && myDecision !== null) {
    // Only resume undecided sessions automatically if still waiting for partner
    const partnerDecision = isUserA ? row.decision_b : row.decision_a;
    if (partnerDecision !== null) return { session: null };
  }

  const hydrated = await hydrateSpeedDatingSession(row, myUserId, myCity);
  return { session: hydrated };
}

export async function fetchSpeedDatingMessages(
  sessionId: string
): Promise<SpeedDatingMessage[]> {
  if (!isUuid(sessionId)) return [];

  const { data, error } = await supabase
    .from('speed_dating_messages')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true })
    .limit(120);

  if (error) {
    if (isMissingSchemaError(error.message)) return [];
    throw new Error(translateSupabaseError(error.message));
  }

  return ((data || []) as DbSpeedMessageRow[]).map((m) => ({
    id: m.id,
    sessionId: m.session_id,
    senderId: m.sender_id,
    content: m.content,
    createdAt: m.created_at,
  }));
}

export async function sendSpeedDatingMessage(
  sessionId: string,
  senderId: string,
  content: string
): Promise<SpeedDatingMessage> {
  const clean = content.trim();
  if (!clean) {
    throw new Error('Escreva uma mensagem antes de enviar.');
  }

  const { data, error } = await supabase
    .from('speed_dating_messages')
    .insert({
      session_id: sessionId,
      sender_id: senderId,
      content: clean.slice(0, 800),
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      translateSupabaseError(
        error?.message || 'O tempo desta ronda terminou ou a sessão foi encerrada.'
      )
    );
  }

  const row = data as DbSpeedMessageRow;
  return {
    id: row.id,
    sessionId: row.session_id,
    senderId: row.sender_id,
    content: row.content,
    createdAt: row.created_at,
  };
}

export async function submitSpeedDatingDecision(
  sessionId: string,
  decision: 'like' | 'pass'
): Promise<{
  status: 'active' | 'deciding' | 'matched' | 'ended';
  decisionA: 'like' | 'pass' | null;
  decisionB: 'like' | 'pass' | null;
  matchId: string | null;
}> {
  const { data, error } = await supabase.rpc('submit_speed_dating_decision', {
    p_session_id: sessionId,
    p_decision: decision,
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  const res = (data || {}) as {
    status?: string;
    decision_a?: 'like' | 'pass' | null;
    decision_b?: 'like' | 'pass' | null;
    match_id?: string | null;
  };

  return {
    status: (res.status as 'active' | 'deciding' | 'matched' | 'ended') || 'ended',
    decisionA: res.decision_a ?? null,
    decisionB: res.decision_b ?? null,
    matchId: res.match_id ?? null,
  };
}

export async function leaveSpeedDating(sessionId?: string | null): Promise<void> {
  await supabase.rpc('leave_speed_dating', {
    p_session_id: sessionId || null,
  });
}
