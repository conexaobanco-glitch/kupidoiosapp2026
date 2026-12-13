import { FriendshipThemeId } from '../data/friendshipData';
import { supabase } from '../lib/supabase';
import { DiscoverProfile } from '../types/kupido';
import {
  DbProfileRow,
  fetchBlockedUserIds,
  isMissingSchemaError,
  isUuid,
  mapDbRowToDiscoverProfile,
  translateSupabaseError,
} from './kupidoService';

export type FriendMessageKind = 'text' | 'activity' | 'icebreaker';

export interface FriendRequestItem {
  id: string;
  senderId: string;
  receiverId: string;
  direction: 'incoming' | 'outgoing';
  status: 'pending' | 'accepted' | 'declined';
  vibe: string;
  note: string;
  createdAt: string;
  profile: DiscoverProfile;
}

export interface FriendMessageItem {
  id: string;
  friendshipId: string;
  sender: 'me' | 'them';
  kind: FriendMessageKind;
  text: string;
  timestamp: string;
  createdAt: string;
}

export interface FriendshipChatSummary {
  friendshipId: string;
  partner: DiscoverProfile;
  vibe: string;
  chatTheme: FriendshipThemeId;
  createdAt: string;
  messages: FriendMessageItem[];
}

export interface FriendshipHubData {
  exploreProfiles: DiscoverProfile[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  friendships: FriendshipChatSummary[];
  schemaMissing: boolean;
}

interface DbFriendRequestRow {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: 'pending' | 'accepted' | 'declined';
  vibe: string;
  note: string;
  created_at: string;
}

interface DbFriendshipRow {
  id: string;
  user_a: string;
  user_b: string;
  vibe: string;
  chat_theme: FriendshipThemeId;
  created_at: string;
}

interface DbFriendMessageRow {
  id: string;
  friendship_id: string;
  sender_id: string;
  kind: FriendMessageKind;
  content: string;
  created_at: string;
}

const LOCAL_FRIEND_PASS_KEY = (userId: string) => `kupido_friend_passed_ids_${userId}`;
const LOCAL_FRIEND_THEME_KEY = (friendshipId: string) => `kupido_friend_theme_${friendshipId}`;

function readPassedFriendIds(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_FRIEND_PASS_KEY(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function savePassedFriendId(userId: string, targetId: string): void {
  try {
    const curr = readPassedFriendIds(userId);
    if (!curr.includes(targetId)) {
      window.localStorage.setItem(LOCAL_FRIEND_PASS_KEY(userId), JSON.stringify([...curr, targetId]));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearPassedFriendIds(userId: string): void {
  try {
    window.localStorage.removeItem(LOCAL_FRIEND_PASS_KEY(userId));
  } catch {
    // ignore storage errors
  }
}

function readLocalTheme(friendshipId: string, fallback: FriendshipThemeId): FriendshipThemeId {
  try {
    const raw = window.localStorage.getItem(LOCAL_FRIEND_THEME_KEY(friendshipId));
    if (
      raw === 'ocean' ||
      raw === 'mint' ||
      raw === 'sunset' ||
      raw === 'lavender' ||
      raw === 'midnight'
    ) {
      return raw;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function writeLocalTheme(friendshipId: string, theme: FriendshipThemeId): void {
  try {
    window.localStorage.setItem(LOCAL_FRIEND_THEME_KEY(friendshipId), theme);
  } catch {
    // ignore
  }
}

function isFriendshipFocused(profile: DiscoverProfile): boolean {
  return profile.lookingFor === 'Amizade' || profile.lookingFor === 'Conhecer pessoas novas';
}

export async function fetchFriendshipHub(
  myUserId: string,
  myCity = 'Maputo'
): Promise<FriendshipHubData> {
  if (!isUuid(myUserId)) {
    return {
      exploreProfiles: [],
      incomingRequests: [],
      outgoingRequests: [],
      friendships: [],
      schemaMissing: false,
    };
  }

  const [profilesRes, requestsRes, friendshipsRes, blockedSet] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .neq('id', myUserId)
      .order('created_at', { ascending: false })
      .limit(120),
    supabase
      .from('friend_requests')
      .select('*')
      .or(`sender_id.eq.${myUserId},receiver_id.eq.${myUserId}`)
      .order('created_at', { ascending: false }),
    supabase
      .from('friendships')
      .select('*')
      .or(`user_a.eq.${myUserId},user_b.eq.${myUserId}`)
      .order('created_at', { ascending: false }),
    fetchBlockedUserIds(myUserId),
  ]);

  if (profilesRes.error) {
    throw new Error(translateSupabaseError(profilesRes.error.message));
  }

  const missingSchema = Boolean(
    (requestsRes.error && isMissingSchemaError(requestsRes.error.message)) ||
      (friendshipsRes.error && isMissingSchemaError(friendshipsRes.error.message))
  );

  const profileRows = ((profilesRes.data || []) as DbProfileRow[]).filter(
    (row) => !blockedSet.has(row.id)
  );
  const emptyLikes = new Set<string>();
  const profileMap = new Map<string, DiscoverProfile>();
  profileRows.forEach((row) => {
    profileMap.set(row.id, mapDbRowToDiscoverProfile(row, myCity, emptyLikes));
  });

  if (missingSchema) {
    const passedSet = new Set(readPassedFriendIds(myUserId));
    const exploreProfiles = Array.from(profileMap.values())
      .filter((p) => !passedSet.has(p.id))
      .sort((a, b) => Number(isFriendshipFocused(b)) - Number(isFriendshipFocused(a)));

    return {
      exploreProfiles,
      incomingRequests: [],
      outgoingRequests: [],
      friendships: [],
      schemaMissing: true,
    };
  }

  if (requestsRes.error) {
    throw new Error(translateSupabaseError(requestsRes.error.message));
  }
  if (friendshipsRes.error) {
    throw new Error(translateSupabaseError(friendshipsRes.error.message));
  }

  const requestRows = (requestsRes.data || []) as DbFriendRequestRow[];
  const friendshipRows = (friendshipsRes.data || []) as DbFriendshipRow[];

  const friendshipIds = friendshipRows.map((f) => f.id);
  let messagesByFriendship: Record<string, FriendMessageItem[]> = {};

  if (friendshipIds.length > 0) {
    const msgRes = await supabase
      .from('friend_messages')
      .select('*')
      .in('friendship_id', friendshipIds)
      .order('created_at', { ascending: true });

    if (msgRes.error && !isMissingSchemaError(msgRes.error.message)) {
      throw new Error(translateSupabaseError(msgRes.error.message));
    }

    messagesByFriendship = {};
    ((msgRes.data || []) as DbFriendMessageRow[]).forEach((m) => {
      if (!messagesByFriendship[m.friendship_id]) {
        messagesByFriendship[m.friendship_id] = [];
      }
      messagesByFriendship[m.friendship_id].push({
        id: m.id,
        friendshipId: m.friendship_id,
        sender: m.sender_id === myUserId ? 'me' : 'them',
        kind: m.kind || 'text',
        text: m.content,
        createdAt: m.created_at,
        timestamp: new Date(m.created_at).toLocaleTimeString('pt-PT', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    });
  }

  const friendPartnerIds = new Set<string>();
  const friendships: FriendshipChatSummary[] = [];

  for (const row of friendshipRows) {
    const partnerId = row.user_a === myUserId ? row.user_b : row.user_a;
    if (blockedSet.has(partnerId)) continue;
    const partner = profileMap.get(partnerId);
    if (!partner) continue;
    friendPartnerIds.add(partnerId);
    friendships.push({
      friendshipId: row.id,
      partner,
      vibe: row.vibe || '☕ Café & Conversa',
      chatTheme: readLocalTheme(row.id, row.chat_theme || 'ocean'),
      createdAt: row.created_at,
      messages: messagesByFriendship[row.id] || [],
    });
  }

  const incomingRequests: FriendRequestItem[] = [];
  const outgoingRequests: FriendRequestItem[] = [];
  const interactedRequestPartnerIds = new Set<string>();

  for (const req of requestRows) {
    const isIncoming = req.receiver_id === myUserId;
    const partnerId = isIncoming ? req.sender_id : req.receiver_id;
    if (blockedSet.has(partnerId) || friendPartnerIds.has(partnerId)) continue;
    const partner = profileMap.get(partnerId);
    if (!partner) continue;

    if (req.status === 'pending' || (!isIncoming && req.status === 'declined')) {
      interactedRequestPartnerIds.add(partnerId);
    }

    if (req.status === 'pending') {
      const mapped: FriendRequestItem = {
        id: req.id,
        senderId: req.sender_id,
        receiverId: req.receiver_id,
        direction: isIncoming ? 'incoming' : 'outgoing',
        status: req.status,
        vibe: req.vibe || '☕ Café & Conversa',
        note: req.note || '',
        createdAt: req.created_at,
        profile: partner,
      };
      if (isIncoming) {
        incomingRequests.push(mapped);
      } else {
        outgoingRequests.push(mapped);
      }
    }
  }

  const passedSet = new Set(readPassedFriendIds(myUserId));
  const exploreProfiles = Array.from(profileMap.values())
    .filter(
      (p) =>
        !friendPartnerIds.has(p.id) &&
        !interactedRequestPartnerIds.has(p.id) &&
        !passedSet.has(p.id)
    )
    .sort((a, b) => Number(isFriendshipFocused(b)) - Number(isFriendshipFocused(a)));

  return {
    exploreProfiles,
    incomingRequests,
    outgoingRequests,
    friendships,
    schemaMissing: false,
  };
}

export async function sendFriendRequest(
  myUserId: string,
  targetId: string,
  vibe: string,
  note = ''
): Promise<{ becameFriends: boolean; friendshipId?: string }> {
  if (!isUuid(myUserId) || !isUuid(targetId)) {
    throw new Error('Perfil inválido para enviar pedido de amizade.');
  }

  const { error } = await supabase.from('friend_requests').upsert(
    {
      sender_id: myUserId,
      receiver_id: targetId,
      status: 'pending',
      vibe: vibe.trim() || '☕ Café & Conversa',
      note: note.trim().slice(0, 240),
    },
    { onConflict: 'sender_id,receiver_id' }
  );

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  const [u1, u2] = myUserId < targetId ? [myUserId, targetId] : [targetId, myUserId];
  const { data: friendshipRow } = await supabase
    .from('friendships')
    .select('id')
    .eq('user_a', u1)
    .eq('user_b', u2)
    .maybeSingle();

  if (friendshipRow?.id) {
    return { becameFriends: true, friendshipId: friendshipRow.id };
  }
  return { becameFriends: false };
}

export async function respondToFriendRequest(
  requestId: string,
  accept: boolean
): Promise<void> {
  const { error } = await supabase
    .from('friend_requests')
    .update({ status: accept ? 'accepted' : 'declined', updated_at: new Date().toISOString() })
    .eq('id', requestId);

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  const { error } = await supabase.from('friend_requests').delete().eq('id', requestId);
  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function updateFriendshipTheme(
  friendshipId: string,
  chatTheme: FriendshipThemeId
): Promise<void> {
  writeLocalTheme(friendshipId, chatTheme);
  const { error } = await supabase
    .from('friendships')
    .update({ chat_theme: chatTheme })
    .eq('id', friendshipId);

  if (error && !isMissingSchemaError(error.message)) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function updateFriendshipVibe(friendshipId: string, vibe: string): Promise<void> {
  const { error } = await supabase
    .from('friendships')
    .update({ vibe })
    .eq('id', friendshipId);

  if (error && !isMissingSchemaError(error.message)) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function sendFriendMessage(
  friendshipId: string,
  senderId: string,
  content: string,
  kind: FriendMessageKind = 'text'
): Promise<FriendMessageItem> {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Escreva uma mensagem antes de enviar.');
  }

  const { data, error } = await supabase
    .from('friend_messages')
    .insert({
      friendship_id: friendshipId,
      sender_id: senderId,
      kind,
      content: trimmed,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  const row = data as DbFriendMessageRow;
  return {
    id: row.id,
    friendshipId: row.friendship_id,
    sender: 'me',
    kind: row.kind || kind,
    text: row.content,
    createdAt: row.created_at,
    timestamp: new Date(row.created_at).toLocaleTimeString('pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function fetchFriendshipBadgeCount(myUserId: string): Promise<number> {
  if (!isUuid(myUserId)) return 0;

  try {
    const [reqRes, fRes] = await Promise.all([
      supabase
        .from('friend_requests')
        .select('id')
        .eq('receiver_id', myUserId)
        .eq('status', 'pending'),
      supabase
        .from('friendships')
        .select('id')
        .or(`user_a.eq.${myUserId},user_b.eq.${myUserId}`),
    ]);

    if (
      (reqRes.error && isMissingSchemaError(reqRes.error.message)) ||
      (fRes.error && isMissingSchemaError(fRes.error.message))
    ) {
      return 0;
    }

    const pendingCount = reqRes.data?.length || 0;
    const friendshipIds = (fRes.data || []).map((r: { id: string }) => r.id);
    if (friendshipIds.length === 0) return pendingCount;

    const msgRes = await supabase
      .from('friend_messages')
      .select('id, friendship_id, sender_id, created_at')
      .in('friendship_id', friendshipIds)
      .order('created_at', { ascending: true });

    if (msgRes.error) return pendingCount;

    const byFriendship: Record<string, { id: string; sender_id: string }[]> = {};
    (msgRes.data || []).forEach((m: { id: string; friendship_id: string; sender_id: string }) => {
      if (!byFriendship[m.friendship_id]) byFriendship[m.friendship_id] = [];
      byFriendship[m.friendship_id].push(m);
    });

    let unreadMsgs = 0;
    for (const fId of friendshipIds) {
      const msgs = byFriendship[fId] || [];
      if (!msgs.length) continue;
      let seenId: string | null = null;
      try {
        seenId = window.localStorage.getItem(`kupido_friend_seen_${myUserId}_${fId}`);
      } catch {
        seenId = null;
      }
      const idx = seenId ? msgs.findIndex((m) => m.id === seenId) : -1;
      unreadMsgs += (idx >= 0 ? msgs.slice(idx + 1) : msgs).filter(
        (m) => m.sender_id !== myUserId
      ).length;
    }

    return pendingCount + unreadMsgs;
  } catch {
    return 0;
  }
}

