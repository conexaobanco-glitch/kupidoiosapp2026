import {
  STATUS_MOODS,
  StatusReactionType,
  getMoodById,
} from '../data/statusData';
import { supabase } from '../lib/supabase';
import { DiscoverProfile, RegistrationData, calculateAge } from '../types/kupido';
import { computeCompatibilityBreakdown } from '../utils/compatibility';
import {
  DbProfileRow,
  fetchBlockedUserIds,
  isMissingSchemaError,
  isUuid,
  mapDbRowToDiscoverProfile,
  translateSupabaseError,
} from './kupidoService';

export const STATUS_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_STATUS_VOICE_SECONDS = 30;
const STATUS_BUCKET = 'kupido-photos';
const LOCAL_STATUSES_KEY = 'kupido_local_statuses_v1';
const LOCAL_REACTIONS_KEY = 'kupido_local_status_reactions_v1';
const LOCAL_REPLIES_KEY = 'kupido_local_status_replies_v1';

export type StatusVisibility = 'public' | 'secret';

export interface StatusReplyItem {
  id: string;
  statusId: string;
  responderId: string;
  recipientId: string;
  responderName: string;
  responderAge: number;
  responderPhoto: string | null;
  responderProfile?: DiscoverProfile;
  content: string;
  isAnonymous: boolean;
  canViewIdentity: boolean;
  startedConversation: boolean;
  createdAt: string;
}

export interface KupidoStatusPost {
  id: string;
  authorId: string;
  authorProfile: DiscoverProfile;
  moodId: string;
  moodLabel: string;
  moodEmoji: string;
  availability: string;
  content: string;
  voiceUrl: string | null;
  voiceDurationSec: number;
  visibility: StatusVisibility;
  allowedViewerIds: string[];
  challengeId: string | null;
  challengePrompt: string | null;
  createdAt: string;
  expiresAt: string;
  reactionCounts: Record<StatusReactionType, number>;
  totalReactions: number;
  myReaction: StatusReactionType | null;
  replies: StatusReplyItem[];
}

export interface StatusCompatibilityResult {
  score: number;
  sharedInterests: string[];
  sameIntent: boolean;
  moodSynergy: boolean;
  reasons: string[];
}

export interface CreateStatusInput {
  moodId: string;
  availability: string;
  content: string;
  voiceBlob?: Blob | null;
  voiceMimeType?: string;
  voiceDurationSec?: number;
  visibility: StatusVisibility;
  allowedViewerIds?: string[];
  challengeId?: string | null;
  challengePrompt?: string | null;
}

interface DbStatusRow {
  id: string;
  author_id: string;
  mood_id: string;
  mood_label: string;
  mood_emoji: string;
  availability: string;
  content: string;
  voice_url: string | null;
  voice_duration_sec: number | null;
  visibility: StatusVisibility;
  allowed_viewer_ids: string[] | null;
  challenge_id: string | null;
  challenge_prompt: string | null;
  created_at: string;
  expires_at: string;
}

interface DbStatusReactionRow {
  id: string;
  status_id: string;
  user_id: string;
  reaction: StatusReactionType;
}

interface DbStatusReplyRow {
  id: string;
  status_id: string;
  responder_id: string;
  recipient_id: string;
  content: string;
  is_anonymous: boolean;
  started_conversation: boolean;
  created_at: string;
}

export function isSafeVoiceUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:audio/')
  );
}

export function buildSelfStatusProfile(userId: string, user: RegistrationData): DiscoverProfile {
  const photos = [user.profilePhoto, ...user.galleryPhotos].filter((p): p is string => Boolean(p));
  return {
    id: userId,
    name: user.displayName || user.fullName || 'Tu',
    age: calculateAge(user.dob),
    city: user.city || 'Maputo',
    country: user.country || 'MZ',
    distanceKm: 0,
    bio: user.bio || '',
    profession: user.profession || 'Membro Kupido',
    education: user.education || '',
    lookingFor: user.lookingFor,
    interestedIn: user.interestedIn,
    minAge: user.minAge,
    maxAge: user.maxAge,
    maxDistanceKm: user.maxDistanceKm,
    personality: user.personality,
    hasChildren: user.hasChildren,
    smokes: user.smokes,
    drinks: user.drinks,
    interests: user.interests || [],
    languages: user.languages || ['Português'],
    gender: user.gender === 'Masculino' ? 'Homem' : 'Mulher',
    rawGender: user.gender,
    photoUrl: photos[0] || null,
    photos,
    accentTone: 'rose',
    likesUser: false,
    initialMessage: '',
    allowChatImages: user.allowChatImages ?? true,
  };
}

function emptyReactionCounts(): Record<StatusReactionType, number> {
  return {
    interest: 0,
    curiosity: 0,
    affection: 0,
    talk: 0,
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao converter áudio.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha ao ler áudio gravado.'));
    reader.readAsDataURL(blob);
  });
}

function extractVoicePathFromPublicUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${STATUS_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
}

async function cleanupExpiredOwnStatusVoiceFiles(userId: string): Promise<void> {
  if (!isUuid(userId)) return;
  try {
    const folder = `${userId}/status-voice`;
    const { data: files } = await supabase.storage.from(STATUS_BUCKET).list(folder, { limit: 60 });
    if (!files || files.length === 0) return;

    const cutoffMs = Date.now() - STATUS_TTL_MS;
    const stalePaths = files
      .filter((f) => {
        if (!f.name) return false;
        const createdMs = f.created_at ? new Date(f.created_at).getTime() : 0;
        const match = f.name.match(/voice-(\d+)/);
        const tsFromName = match ? Number(match[1]) : 0;
        const ts = createdMs || tsFromName;
        return ts > 0 && ts < cutoffMs;
      })
      .map((f) => `${folder}/${f.name}`);

    if (stalePaths.length > 0) {
      await supabase.storage.from(STATUS_BUCKET).remove(stalePaths);
    }
  } catch {
    // Non-blocking storage cleanup
  }
}

export async function uploadStatusVoiceBlob(
  userId: string,
  blob: Blob,
  mimeType: string
): Promise<{ url: string; usedLocalFallback: boolean }> {
  if (!isUuid(userId)) {
    const dataUrl = await blobToDataUrl(blob);
    return { url: dataUrl, usedLocalFallback: true };
  }

  const ext = mimeType.includes('mp4')
    ? 'm4a'
    : mimeType.includes('ogg')
      ? 'ogg'
      : 'webm';
  const filePath = `${userId}/status-voice/voice-${Date.now()}.${ext}`;

  const { error } = await supabase.storage.from(STATUS_BUCKET).upload(filePath, blob, {
    contentType: mimeType || 'audio/webm',
    upsert: false,
  });

  if (error) {
    // Fallback cleanly if storage policy isn't ready yet so voice status still works locally
    const dataUrl = await blobToDataUrl(blob);
    return { url: dataUrl, usedLocalFallback: true };
  }

  const { data } = supabase.storage.from(STATUS_BUCKET).getPublicUrl(filePath);
  return { url: data.publicUrl, usedLocalFallback: false };
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function readLocalStatuses(
  myUserId: string,
  myUser: RegistrationData,
  knownProfilesById: Record<string, DiscoverProfile>
): KupidoStatusPost[] {
  const nowMs = Date.now();
  const rawList = readLocalJson<DbStatusRow[]>(LOCAL_STATUSES_KEY, []).filter(
    (s) => new Date(s.expires_at).getTime() > nowMs
  );
  writeLocalJson(LOCAL_STATUSES_KEY, rawList);

  const rawReactions = readLocalJson<DbStatusReactionRow[]>(LOCAL_REACTIONS_KEY, []);
  const rawReplies = readLocalJson<DbStatusReplyRow[]>(LOCAL_REPLIES_KEY, []);
  const selfProfile = buildSelfStatusProfile(myUserId, myUser);

  return rawList
    .filter((row) => {
      if (row.visibility === 'secret') {
        return row.author_id === myUserId || (row.allowed_viewer_ids || []).includes(myUserId);
      }
      return true;
    })
    .map((row) => {
      const authorProfile =
        row.author_id === myUserId
          ? selfProfile
          : knownProfilesById[row.author_id] || {
              ...selfProfile,
              id: row.author_id,
              name: 'Membro Kupido',
              photoUrl: null,
              photos: [],
            };

      const counts = emptyReactionCounts();
      let myReaction: StatusReactionType | null = null;
      rawReactions
        .filter((r) => r.status_id === row.id)
        .forEach((r) => {
          if (r.reaction in counts) counts[r.reaction] += 1;
          if (r.user_id === myUserId) myReaction = r.reaction;
        });

      const replies: StatusReplyItem[] = rawReplies
        .filter((rep) => rep.status_id === row.id)
        .map((rep) => {
          const canViewIdentity = !rep.is_anonymous || rep.responder_id === myUserId;
          const profile =
            rep.responder_id === myUserId ? selfProfile : knownProfilesById[rep.responder_id];
          return {
            id: rep.id,
            statusId: rep.status_id,
            responderId: rep.responder_id,
            recipientId: rep.recipient_id,
            responderName: canViewIdentity ? profile?.name || 'Membro Kupido' : 'Admirador(a) Anónimo(a)',
            responderAge: canViewIdentity ? profile?.age || 0 : 0,
            responderPhoto: canViewIdentity ? profile?.photoUrl || null : null,
            responderProfile: canViewIdentity ? profile : undefined,
            content: rep.content,
            isAnonymous: rep.is_anonymous,
            canViewIdentity,
            startedConversation: rep.started_conversation,
            createdAt: rep.created_at,
          };
        });

      return {
        id: row.id,
        authorId: row.author_id,
        authorProfile,
        moodId: row.mood_id,
        moodLabel: row.mood_label,
        moodEmoji: row.mood_emoji,
        availability: row.availability,
        content: row.content,
        voiceUrl: isSafeVoiceUrl(row.voice_url) ? row.voice_url : null,
        voiceDurationSec: Math.max(0, row.voice_duration_sec || 0),
        visibility: row.visibility,
        allowedViewerIds: row.allowed_viewer_ids || [],
        challengeId: row.challenge_id,
        challengePrompt: row.challenge_prompt,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        reactionCounts: counts,
        totalReactions: counts.interest + counts.curiosity + counts.affection + counts.talk,
        myReaction,
        replies,
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function fetchActiveStatuses(
  myUserId: string,
  myUser: RegistrationData,
  knownProfilesById: Record<string, DiscoverProfile> = {}
): Promise<{ statuses: KupidoStatusPost[]; schemaMissing?: boolean }> {
  if (!isUuid(myUserId)) {
    return { statuses: readLocalStatuses(myUserId, myUser, knownProfilesById) };
  }

  void cleanupExpiredOwnStatusVoiceFiles(myUserId);

  const nowIso = new Date().toISOString();

  const [statusRes, blockedSet] = await Promise.all([
    supabase
      .from('user_statuses')
      .select('*')
      .gt('expires_at', nowIso)
      .order('created_at', { ascending: false })
      .limit(80),
    fetchBlockedUserIds(myUserId),
  ]);

  if (statusRes.error) {
    if (isMissingSchemaError(statusRes.error.message)) {
      return {
        statuses: readLocalStatuses(myUserId, myUser, knownProfilesById),
        schemaMissing: true,
      };
    }
    throw new Error(translateSupabaseError(statusRes.error.message));
  }

  const nowMs = Date.now();
  const rows = ((statusRes.data || []) as DbStatusRow[]).filter((row) => {
    if (blockedSet.has(row.author_id)) return false;
    const expiryMs = new Date(row.expires_at).getTime();
    if (!Number.isFinite(expiryMs) || expiryMs <= nowMs) return false;
    if (row.visibility === 'secret') {
      return row.author_id === myUserId || (row.allowed_viewer_ids || []).includes(myUserId);
    }
    return true;
  });

  if (rows.length === 0) {
    return { statuses: [] };
  }

  const statusIds = rows.map((r) => r.id);
  const [reactionsRes, repliesRes] = await Promise.all([
    supabase.from('status_reactions').select('*').in('status_id', statusIds),
    supabase
      .from('status_replies')
      .select('*')
      .in('status_id', statusIds)
      .order('created_at', { ascending: true }),
  ]);

  const reactionRows = (reactionsRes.data || []) as DbStatusReactionRow[];
  const replyRows = ((repliesRes.data || []) as DbStatusReplyRow[]).filter(
    (rep) => !blockedSet.has(rep.responder_id)
  );

  const neededProfileIds = Array.from(
    new Set([
      ...rows.map((r) => r.author_id),
      ...replyRows.filter((rep) => !rep.is_anonymous).map((rep) => rep.responder_id),
    ])
  ).filter((id) => id !== myUserId && isUuid(id));

  const missingProfileIds = neededProfileIds.filter((id) => !knownProfilesById[id]);
  const loadedProfiles: Record<string, DiscoverProfile> = {
    ...knownProfilesById,
    [myUserId]: buildSelfStatusProfile(myUserId, myUser),
  };

  if (missingProfileIds.length > 0) {
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('*')
      .in('id', missingProfileIds);
    ((profilesData || []) as DbProfileRow[]).forEach((pRow) => {
      loadedProfiles[pRow.id] = mapDbRowToDiscoverProfile(
        pRow,
        myUser.city || 'Maputo',
        new Set()
      );
    });
  }

  const reactionsByStatus = new Map<string, DbStatusReactionRow[]>();
  reactionRows.forEach((rx) => {
    const arr = reactionsByStatus.get(rx.status_id) || [];
    arr.push(rx);
    reactionsByStatus.set(rx.status_id, arr);
  });

  const repliesByStatus = new Map<string, DbStatusReplyRow[]>();
  replyRows.forEach((rep) => {
    const arr = repliesByStatus.get(rep.status_id) || [];
    arr.push(rep);
    repliesByStatus.set(rep.status_id, arr);
  });

  const statuses: KupidoStatusPost[] = rows.map((row) => {
    const authorProfile = loadedProfiles[row.author_id] || {
      ...buildSelfStatusProfile(row.author_id, myUser),
      id: row.author_id,
      name: 'Membro Kupido',
      photoUrl: null,
      photos: [],
    };

    const counts = emptyReactionCounts();
    let myReaction: StatusReactionType | null = null;
    (reactionsByStatus.get(row.id) || []).forEach((rx) => {
      if (rx.reaction in counts) counts[rx.reaction] += 1;
      if (rx.user_id === myUserId) myReaction = rx.reaction;
    });

    const replies: StatusReplyItem[] = (repliesByStatus.get(row.id) || [])
      .filter(
        (rep) =>
          !rep.is_anonymous ||
          rep.responder_id === myUserId ||
          row.author_id === myUserId ||
          rep.recipient_id === myUserId
      )
      .map((rep) => {
        const canViewIdentity = !rep.is_anonymous || rep.responder_id === myUserId;
        const responderProfile = canViewIdentity ? loadedProfiles[rep.responder_id] : undefined;
        return {
          id: rep.id,
          statusId: rep.status_id,
          responderId: rep.responder_id,
          recipientId: rep.recipient_id,
          responderName: canViewIdentity
            ? responderProfile?.name || 'Membro Kupido'
            : 'Admirador(a) Anónimo(a)',
          responderAge: canViewIdentity ? responderProfile?.age || 0 : 0,
          responderPhoto: canViewIdentity ? responderProfile?.photoUrl || null : null,
          responderProfile,
          content: rep.content,
          isAnonymous: rep.is_anonymous,
          canViewIdentity,
          startedConversation: rep.started_conversation,
          createdAt: rep.created_at,
        };
      });

    return {
      id: row.id,
      authorId: row.author_id,
      authorProfile,
      moodId: row.mood_id,
      moodLabel: row.mood_label,
      moodEmoji: row.mood_emoji,
      availability: row.availability,
      content: row.content,
      voiceUrl: isSafeVoiceUrl(row.voice_url) ? row.voice_url : null,
      voiceDurationSec: Math.max(0, row.voice_duration_sec || 0),
      visibility: row.visibility,
      allowedViewerIds: row.allowed_viewer_ids || [],
      challengeId: row.challenge_id,
      challengePrompt: row.challenge_prompt,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      reactionCounts: counts,
      totalReactions: counts.interest + counts.curiosity + counts.affection + counts.talk,
      myReaction,
      replies,
    };
  });

  return { statuses };
}

export async function createUserStatus(
  userId: string,
  input: CreateStatusInput
): Promise<{ usedLocalFallback: boolean; statusId: string }> {
  const mood = getMoodById(input.moodId);
  const trimmed = input.content.trim().slice(0, 320);
  if (!trimmed && !input.voiceBlob) {
    throw new Error('Escreve uma frase ou grava um Status de voz antes de publicar.');
  }

  let voiceUrl: string | null = null;
  let usedLocalVoice = false;
  if (input.voiceBlob) {
    const uploaded = await uploadStatusVoiceBlob(
      userId,
      input.voiceBlob,
      input.voiceMimeType || 'audio/webm'
    );
    voiceUrl = uploaded.url;
    usedLocalVoice = uploaded.usedLocalFallback;
  }

  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + STATUS_TTL_MS).toISOString();
  const allowedViewerIds =
    input.visibility === 'secret'
      ? Array.from(new Set((input.allowedViewerIds || []).filter((id) => id !== userId)))
      : [];

  if (!isUuid(userId)) {
    const id = `local-status-${Date.now()}`;
    const existing = readLocalJson<DbStatusRow[]>(LOCAL_STATUSES_KEY, []);
    existing.unshift({
      id,
      author_id: userId,
      mood_id: mood.id,
      mood_label: mood.label,
      mood_emoji: mood.emoji,
      availability: input.availability,
      content: trimmed,
      voice_url: voiceUrl,
      voice_duration_sec: Math.min(MAX_STATUS_VOICE_SECONDS, Math.max(0, Math.round(input.voiceDurationSec || 0))),
      visibility: input.visibility,
      allowed_viewer_ids: allowedViewerIds,
      challenge_id: input.challengeId || null,
      challenge_prompt: input.challengePrompt || null,
      created_at: nowIso,
      expires_at: expiresIso,
    });
    writeLocalJson(LOCAL_STATUSES_KEY, existing);
    return { usedLocalFallback: true, statusId: id };
  }

  const { data, error } = await supabase
    .from('user_statuses')
    .insert({
      author_id: userId,
      mood_id: mood.id,
      mood_label: mood.label,
      mood_emoji: mood.emoji,
      availability: input.availability,
      content: trimmed,
      voice_url: usedLocalVoice ? null : voiceUrl,
      voice_duration_sec: Math.min(MAX_STATUS_VOICE_SECONDS, Math.max(0, Math.round(input.voiceDurationSec || 0))),
      visibility: input.visibility,
      allowed_viewer_ids: allowedViewerIds,
      challenge_id: input.challengeId || null,
      challenge_prompt: input.challengePrompt || null,
      expires_at: expiresIso,
    })
    .select('id')
    .single();

  if (error) {
    if (isMissingSchemaError(error.message)) {
      const id = `local-status-${Date.now()}`;
      const existing = readLocalJson<DbStatusRow[]>(LOCAL_STATUSES_KEY, []);
      existing.unshift({
        id,
        author_id: userId,
        mood_id: mood.id,
        mood_label: mood.label,
        mood_emoji: mood.emoji,
        availability: input.availability,
        content: trimmed,
        voice_url: voiceUrl,
        voice_duration_sec: Math.min(MAX_STATUS_VOICE_SECONDS, Math.max(0, Math.round(input.voiceDurationSec || 0))),
        visibility: input.visibility,
        allowed_viewer_ids: allowedViewerIds,
        challenge_id: input.challengeId || null,
        challenge_prompt: input.challengePrompt || null,
        created_at: nowIso,
        expires_at: expiresIso,
      });
      writeLocalJson(LOCAL_STATUSES_KEY, existing);
      return { usedLocalFallback: true, statusId: id };
    }
    throw new Error(translateSupabaseError(error.message));
  }

  return { usedLocalFallback: false, statusId: data.id as string };
}

export async function deleteUserStatus(
  userId: string,
  status: KupidoStatusPost,
  schemaMissing = false
): Promise<void> {
  if (schemaMissing || !isUuid(userId) || status.id.startsWith('local-status-')) {
    const existing = readLocalJson<DbStatusRow[]>(LOCAL_STATUSES_KEY, []);
    writeLocalJson(
      LOCAL_STATUSES_KEY,
      existing.filter((item) => !(item.id === status.id && item.author_id === userId))
    );
    return;
  }

  const { error } = await supabase
    .from('user_statuses')
    .delete()
    .eq('id', status.id)
    .eq('author_id', userId);

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  const voicePath = extractVoicePathFromPublicUrl(status.voiceUrl);
  if (voicePath) {
    await supabase.storage.from(STATUS_BUCKET).remove([voicePath]).catch(() => undefined);
  }
}

export async function toggleStatusReaction(
  userId: string,
  statusId: string,
  reaction: StatusReactionType,
  currentReaction: StatusReactionType | null,
  schemaMissing = false
): Promise<void> {
  if (schemaMissing || !isUuid(userId) || statusId.startsWith('local-status-')) {
    const existing = readLocalJson<DbStatusReactionRow[]>(LOCAL_REACTIONS_KEY, []);
    const filtered = existing.filter((r) => !(r.status_id === statusId && r.user_id === userId));
    if (currentReaction !== reaction) {
      filtered.push({
        id: `local-rx-${Date.now()}`,
        status_id: statusId,
        user_id: userId,
        reaction,
      });
    }
    writeLocalJson(LOCAL_REACTIONS_KEY, filtered);
    return;
  }

  if (currentReaction === reaction) {
    const { error } = await supabase
      .from('status_reactions')
      .delete()
      .eq('status_id', statusId)
      .eq('user_id', userId);
    if (error) throw new Error(translateSupabaseError(error.message));
    return;
  }

  const { error } = await supabase.from('status_reactions').upsert(
    {
      status_id: statusId,
      user_id: userId,
      reaction,
    },
    { onConflict: 'status_id,user_id' }
  );

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function sendStatusReply(
  userId: string,
  status: KupidoStatusPost,
  content: string,
  options: { isAnonymous: boolean; startedConversation: boolean },
  schemaMissing = false
): Promise<void> {
  const trimmed = content.trim().slice(0, 420);
  if (!trimmed) {
    throw new Error('Escreve uma resposta antes de enviar.');
  }

  if (schemaMissing || !isUuid(userId) || status.id.startsWith('local-status-')) {
    const existing = readLocalJson<DbStatusReplyRow[]>(LOCAL_REPLIES_KEY, []);
    existing.push({
      id: `local-rep-${Date.now()}`,
      status_id: status.id,
      responder_id: userId,
      recipient_id: status.authorId,
      content: trimmed,
      is_anonymous: options.isAnonymous,
      started_conversation: options.startedConversation,
      created_at: new Date().toISOString(),
    });
    writeLocalJson(LOCAL_REPLIES_KEY, existing);
    return;
  }

  const { error } = await supabase.from('status_replies').insert({
    status_id: status.id,
    responder_id: userId,
    recipient_id: status.authorId,
    content: trimmed,
    is_anonymous: options.isAnonymous,
    started_conversation: options.startedConversation,
  });

  if (error) {
    if (isMissingSchemaError(error.message)) {
      const existing = readLocalJson<DbStatusReplyRow[]>(LOCAL_REPLIES_KEY, []);
      existing.push({
        id: `local-rep-${Date.now()}`,
        status_id: status.id,
        responder_id: userId,
        recipient_id: status.authorId,
        content: trimmed,
        is_anonymous: options.isAnonymous,
        started_conversation: options.startedConversation,
        created_at: new Date().toISOString(),
      });
      writeLocalJson(LOCAL_REPLIES_KEY, existing);
      return;
    }
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function revealStatusReplyIdentity(
  userId: string,
  replyId: string,
  schemaMissing = false
): Promise<void> {
  if (schemaMissing || !isUuid(userId) || replyId.startsWith('local-rep-')) {
    const existing = readLocalJson<DbStatusReplyRow[]>(LOCAL_REPLIES_KEY, []);
    writeLocalJson(
      LOCAL_REPLIES_KEY,
      existing.map((r) =>
        r.id === replyId && r.responder_id === userId ? { ...r, is_anonymous: false } : r
      )
    );
    return;
  }

  const { error } = await supabase
    .from('status_replies')
    .update({ is_anonymous: false })
    .eq('id', replyId)
    .eq('responder_id', userId);

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export function computeStatusCompatibility(
  myUser: RegistrationData,
  status: KupidoStatusPost,
  myActiveAvailability?: string | null,
  myActiveMoodId?: string | null
): StatusCompatibilityResult {
  const base = computeCompatibilityBreakdown(myUser, status.authorProfile).total;
  const myInterestSet = new Set(myUser.interests.map((i) => i.toLowerCase()));
  const sharedInterests = status.authorProfile.interests.filter((i) =>
    myInterestSet.has(i.toLowerCase())
  );

  const reasons: string[] = [];
  let bonus = 0;

  // Intent alignment between user profile goal and Status availability
  const avail = status.availability.toLowerCase();
  const myGoal = myUser.lookingFor.toLowerCase();
  const sameIntent =
    (myActiveAvailability && myActiveAvailability === status.availability) ||
    (avail.includes('sério') && (myGoal.includes('sério') || myGoal.includes('casamento'))) ||
    (avail.includes('amizade') && (myGoal.includes('amizade') || myGoal.includes('conhecer'))) ||
    (avail.includes('conversar') || avail.includes('conhecer'));

  if (myActiveAvailability && myActiveAvailability === status.availability) {
    bonus += 10;
    reasons.push(`Mesma intenção: ${status.availability.toLowerCase()}`);
  } else if (sameIntent) {
    bonus += 6;
    reasons.push('Intenção alinhada com o teu objetivo');
  }

  if (sharedInterests.length > 0) {
    bonus += Math.min(12, sharedInterests.length * 4);
    reasons.push(`Partilham ${sharedInterests.slice(0, 2).join(', ')}`);
  }

  const warmMoodPairs: Record<string, string[]> = {
    feliz: ['feliz', 'animado', 'apaixonado', 'curioso'],
    pensativo: ['pensativo', 'tranquilo', 'curioso'],
    romantico: ['romantico', 'apaixonado', 'feliz'],
    apaixonado: ['apaixonado', 'romantico', 'feliz'],
    solitario: ['tranquilo', 'carinhoso', 'pensativo', 'solitario'],
    animado: ['animado', 'feliz', 'curioso'],
    tranquilo: ['tranquilo', 'pensativo', 'feliz'],
    curioso: ['curioso', 'pensativo', 'animado'],
  };

  const moodSynergy = Boolean(
    myActiveMoodId &&
      (myActiveMoodId === status.moodId ||
        (warmMoodPairs[myActiveMoodId] || []).includes(status.moodId))
  );

  if (moodSynergy) {
    bonus += 6;
    const moodMeta = STATUS_MOODS.find((m) => m.id === status.moodId);
    if (moodMeta) {
      reasons.push(`Sintonia no estado ${moodMeta.label}`);
    }
  }

  const score = Math.min(99, Math.max(55, Math.round(base * 0.8 + bonus)));
  return {
    score,
    sharedInterests,
    sameIntent,
    moodSynergy,
    reasons,
  };
}
