import { supabase } from '../lib/supabase';
import { DiscoverProfile, InterestedInOption } from '../types/kupido';
import {
  DbProfileRow,
  isMissingSchemaError,
  isUuid,
  mapDbRowToDiscoverProfile,
  translateSupabaseError,
} from './kupidoService';

export type BlindDatePreference = InterestedInOption;

export const BLIND_DATE_MIN_INTERACTIONS = 4;

export const BLIND_DATE_QUESTIONS: readonly string[] = [
  'Se pudesses escolher uma viagem surpresa amanhã, para onde íamos?',
  'Qual é o detalhe que mais te chama a atenção numa conversa?',
  'O que te faz rir mesmo depois de um dia cansativo?',
  'Preferes um encontro tranquilo ao pôr do sol ou uma noite animada com música?',
  'Qual é a qualidade que mais valorizas em alguém especial?',
  'Qual música ou filme define o teu momento atual?',
  'Se tivéssemos 2 horas livres hoje, qual seria o teu plano ideal?',
  'O que te faz sentir conexão verdadeira logo nos primeiros minutos?',
];

export interface BlindPartnerClue {
  alias: string;
  age: number;
  city: string;
  lookingFor: string;
  personality: string;
  interests: string[];
}

export interface BlindDateSessionView {
  id: string;
  userA: string;
  userB: string;
  status: 'chatting' | 'revealed' | 'ended';
  myRevealed: boolean;
  partnerRevealed: boolean;
  isRevealed: boolean;
  createdMatchId: string | null;
  createdAt: string;
  revealedAt: string | null;
  totalMessages: number;
  myMessages: number;
  partnerMessages: number;
  blindClue: BlindPartnerClue;
  partnerProfile: DiscoverProfile | null;
}

export interface BlindDateMessage {
  id: string;
  sessionId: string;
  senderId: string;
  content: string;
  createdAt: string;
}

interface RawBlindSessionPayload {
  id: string;
  user_a: string;
  user_b: string;
  status: 'chatting' | 'revealed' | 'ended';
  my_revealed: boolean;
  partner_revealed: boolean;
  is_revealed: boolean;
  created_match_id: string | null;
  created_at: string;
  revealed_at: string | null;
  total_messages: number;
  my_messages: number;
  partner_messages: number;
  blind_clue: {
    alias?: string;
    age?: number;
    city?: string;
    looking_for?: string;
    personality?: string;
    interests?: string[];
  };
  partner_profile: DbProfileRow | null;
}

interface DbBlindMessageRow {
  id: string;
  session_id: string;
  sender_id: string;
  content: string;
  created_at: string;
}

export async function fetchBlindDateWaitingCount(
  lookingFor: BlindDatePreference
): Promise<{ count: number; schemaMissing?: boolean }> {
  const { data, error } = await supabase.rpc('get_blind_date_waiting_count', {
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

export async function joinBlindDateQueue(
  userId: string,
  lookingFor: BlindDatePreference
): Promise<{
  status: 'waiting' | 'matched';
  sessionId: string | null;
  schemaMissing?: boolean;
}> {
  if (!isUuid(userId)) {
    throw new Error('Inicie sessão com uma conta registada para entrar em Conhecer às cegas.');
  }

  const { data, error } = await supabase.rpc('join_blind_date_queue', {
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

function hydrateSessionPayload(
  raw: RawBlindSessionPayload,
  myCity: string
): BlindDateSessionView {
  const partnerProfile =
    raw.is_revealed && raw.partner_profile
      ? mapDbRowToDiscoverProfile(
          raw.partner_profile,
          myCity || 'Maputo',
          new Set(),
          raw.created_match_id || undefined
        )
      : null;

  return {
    id: raw.id,
    userA: raw.user_a,
    userB: raw.user_b,
    status: raw.status,
    myRevealed: Boolean(raw.my_revealed),
    partnerRevealed: Boolean(raw.partner_revealed),
    isRevealed: Boolean(raw.is_revealed),
    createdMatchId: raw.created_match_id || null,
    createdAt: raw.created_at,
    revealedAt: raw.revealed_at || null,
    totalMessages: Number(raw.total_messages || 0),
    myMessages: Number(raw.my_messages || 0),
    partnerMessages: Number(raw.partner_messages || 0),
    blindClue: {
      alias: raw.blind_clue?.alias || 'Conexão Misteriosa',
      age: Number(raw.blind_clue?.age || 24),
      city: raw.blind_clue?.city || 'Perto de ti',
      lookingFor: raw.blind_clue?.looking_for || 'Conhecer pessoas novas',
      personality: raw.blind_clue?.personality || 'Equilibrado',
      interests: Array.isArray(raw.blind_clue?.interests) ? raw.blind_clue.interests : [],
    },
    partnerProfile,
  };
}

export async function fetchBlindDateSessionView(
  sessionId: string,
  myCity: string
): Promise<{ session: BlindDateSessionView | null; schemaMissing?: boolean }> {
  if (!isUuid(sessionId)) return { session: null };

  const { data, error } = await supabase.rpc('get_blind_date_session_view', {
    p_session_id: sessionId,
  });

  if (error) {
    if (isMissingSchemaError(error.message) || error.message.toLowerCase().includes('function')) {
      return { session: null, schemaMissing: true };
    }
    throw new Error(translateSupabaseError(error.message));
  }

  if (!data) return { session: null };
  return { session: hydrateSessionPayload(data as RawBlindSessionPayload, myCity) };
}

export async function fetchLatestActiveBlindDateSession(
  myUserId: string,
  myCity: string
): Promise<{ session: BlindDateSessionView | null; schemaMissing?: boolean }> {
  if (!isUuid(myUserId)) return { session: null };

  const { data, error } = await supabase
    .from('blind_date_sessions')
    .select('id')
    .or(`user_a.eq.${myUserId},user_b.eq.${myUserId}`)
    .eq('status', 'chatting')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error.message)) {
      return { session: null, schemaMissing: true };
    }
    return { session: null };
  }

  if (!data?.id) return { session: null };
  return fetchBlindDateSessionView(data.id as string, myCity);
}

export async function fetchBlindDateMessages(sessionId: string): Promise<BlindDateMessage[]> {
  if (!isUuid(sessionId)) return [];

  const { data, error } = await supabase
    .from('blind_date_messages')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true })
    .limit(150);

  if (error) {
    if (isMissingSchemaError(error.message)) return [];
    throw new Error(translateSupabaseError(error.message));
  }

  return ((data || []) as DbBlindMessageRow[]).map((m) => ({
    id: m.id,
    sessionId: m.session_id,
    senderId: m.sender_id,
    content: m.content,
    createdAt: m.created_at,
  }));
}

export async function sendBlindDateMessage(
  sessionId: string,
  senderId: string,
  content: string
): Promise<BlindDateMessage> {
  const clean = content.trim();
  if (!clean) {
    throw new Error('Escreva uma mensagem antes de enviar.');
  }

  const { data, error } = await supabase
    .from('blind_date_messages')
    .insert({
      session_id: sessionId,
      sender_id: senderId,
      content: clean.slice(0, 800),
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      translateSupabaseError(error?.message || 'Não foi possível enviar a mensagem nesta sessão.')
    );
  }

  const row = data as DbBlindMessageRow;
  return {
    id: row.id,
    sessionId: row.session_id,
    senderId: row.sender_id,
    content: row.content,
    createdAt: row.created_at,
  };
}

export async function submitBlindDateReveal(
  sessionId: string
): Promise<{
  status: 'chatting' | 'revealed' | 'ended';
  revealA: boolean;
  revealB: boolean;
  matchId: string | null;
}> {
  const { data, error } = await supabase.rpc('submit_blind_date_reveal', {
    p_session_id: sessionId,
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  const res = (data || {}) as {
    status?: string;
    reveal_a?: boolean;
    reveal_b?: boolean;
    match_id?: string | null;
  };

  return {
    status: (res.status as 'chatting' | 'revealed' | 'ended') || 'chatting',
    revealA: Boolean(res.reveal_a),
    revealB: Boolean(res.reveal_b),
    matchId: res.match_id || null,
  };
}

export async function leaveBlindDate(sessionId?: string | null): Promise<void> {
  await supabase.rpc('leave_blind_date', {
    p_session_id: sessionId || null,
  });
}
