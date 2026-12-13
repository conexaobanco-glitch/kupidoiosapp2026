import { supabase } from '../lib/supabase';
import {
  GAME_MATCH_THRESHOLD,
  GameCompatibilityScore,
  computeGameCompatibility,
} from '../data/compatGameQuestions';
import {
  ZodiacSignDef,
  ZodiacSignId,
  computeZodiacPairScore,
  getZodiacSignFromDob,
} from '../data/zodiacGameData';
import {
  AlcoholOption,
  ChatMessage,
  DiscoverProfile,
  GenderOption,
  INITIAL_REGISTRATION_DATA,
  InterestedInOption,
  LookingForOption,
  PersonalityOption,
  RegistrationData,
  YesNoOption,
  calculateAge,
} from '../types/kupido';

export interface DbProfileRow {
  id: string;
  full_name: string;
  display_name: string;
  dob: string;
  gender: GenderOption;
  country: string;
  city: string;
  phone: string;
  email: string;
  profile_photo_url: string | null;
  gallery_photos: string[];
  bio: string;
  profession: string;
  education: string;
  languages: string[];
  looking_for: LookingForOption;
  interested_in: InterestedInOption;
  min_age: number;
  max_age: number;
  max_distance_km: number;
  interests: string[];
  personality: PersonalityOption;
  has_children: YesNoOption;
  smokes: YesNoOption;
  drinks: AlcoholOption;
  accepted_terms: boolean;
  accepted_privacy: boolean;
  last_seen_at?: string | null;
  allow_chat_images?: boolean;
}

export const ONLINE_WINDOW_MS = 4 * 60 * 1000;
export const CHAT_PHOTO_TTL_MS = 24 * 60 * 60 * 1000;

export function isRecentlyOnline(lastSeenAt?: string | null): boolean {
  if (!lastSeenAt) return false;
  const ts = new Date(lastSeenAt).getTime();
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts <= ONLINE_WINDOW_MS;
}

export async function touchMyLastSeen(userId: string): Promise<void> {
  if (!isUuid(userId)) return;
  try {
    const nowIso = new Date().toISOString();
    await supabase.from('profiles').update({ last_seen_at: nowIso }).eq('id', userId);
  } catch {
    // non-fatal if last_seen_at column hasn't been added yet; Realtime Presence still tracks active users
  }
}

export async function updateAllowChatImagesPreference(
  userId: string,
  allow: boolean
): Promise<{ syncedToDb: boolean }> {
  if (!isUuid(userId)) return { syncedToDb: false };
  const { error } = await supabase
    .from('profiles')
    .update({ allow_chat_images: allow })
    .eq('id', userId);

  if (error) {
    if (isMissingSchemaError(error.message)) {
      return { syncedToDb: false };
    }
    throw new Error(translateSupabaseError(error.message));
  }

  return { syncedToDb: true };
}

export async function checkPartnerAllowsChatImages(
  partnerId: string
): Promise<{ allowed: boolean; partnerName?: string }> {
  if (!isUuid(partnerId)) return { allowed: false };
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', partnerId)
    .maybeSingle();

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
  const row = data as DbProfileRow | null;
  if (!row) return { allowed: false };
  return {
    allowed: Boolean(row.allow_chat_images),
    partnerName: row.display_name || row.full_name || 'Este utilizador',
  };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

const MZ_COORDS: Record<string, [number, number]> = {
  maputo: [-25.9692, 32.5732],
  matola: [-25.9622, 32.4589],
  'xai-xai': [-25.0519, 33.6442],
  inhambane: [-23.865, 35.3833],
  maxixe: [-23.8597, 35.3472],
  beira: [-19.8436, 34.8389],
  chimoio: [-19.1164, 33.4833],
  quelimane: [-17.8786, 36.8883],
  tete: [-16.1564, 33.5867],
  nampula: [-15.1165, 39.2666],
  nacala: [-14.5428, 40.6728],
  pemba: [-12.974, 40.5178],
  lichinga: [-13.3128, 35.2406],
};

function computeCityDistanceKm(cityA: string, cityB: string): number {
  const a = cityA.trim().toLowerCase();
  const b = cityB.trim().toLowerCase();
  if (!a || !b || a === b) return 4;
  const cA = MZ_COORDS[a];
  const cB = MZ_COORDS[b];
  if (!cA || !cB) return 15;
  const R = 6371;
  const dLat = ((cB[0] - cA[0]) * Math.PI) / 180;
  const dLon = ((cB[1] - cA[1]) * Math.PI) / 180;
  const lat1 = (cA[0] * Math.PI) / 180;
  const lat2 = (cB[0] * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.max(1, Math.round(2 * R * Math.asin(Math.sqrt(h))));
}

export function translateSupabaseError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail/telefone ou palavra-passe incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'O seu e-mail ainda não foi confirmado. Verifique a sua caixa de entrada e clique no link de confirmação.';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'Já existe uma conta registada com este e-mail. Tente iniciar sessão.';
  }
  if (lower.includes('password should be at least')) {
    return 'A palavra-passe deve ter no mínimo 6 a 8 caracteres.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (lower.includes('relation') && lower.includes('does not exist')) {
    return 'As tabelas do banco de dados ainda não foram criadas no Supabase. Execute o SQL no SQL Editor.';
  }
  if (lower.includes('permission denied')) {
    return 'Faltam permissões de acesso nas tabelas do Supabase. Execute os comandos GRANT no SQL Editor do Supabase.';
  }
  if (lower.includes('invalid email')) {
    return 'Introduza um endereço de e-mail válido.';
  }
  return message;
}

export function mapDbProfileToRegistration(row: DbProfileRow): RegistrationData {
  const gallery: (string | null)[] = [null, null, null, null, null];
  (row.gallery_photos || []).slice(0, 5).forEach((url, idx) => {
    gallery[idx] = url || null;
  });

  return {
    ...INITIAL_REGISTRATION_DATA,
    fullName: row.full_name || '',
    displayName: row.display_name || '',
    dob: row.dob || '1999-05-14',
    gender: row.gender || 'Feminino',
    country: row.country || 'MZ',
    city: row.city || '',
    phone: row.phone || '',
    email: row.email || '',
    profilePhoto: row.profile_photo_url || null,
    galleryPhotos: gallery,
    bio: row.bio || '',
    profession: row.profession || '',
    education: row.education || '',
    languages: row.languages?.length ? row.languages : ['Português'],
    lookingFor: row.looking_for || 'Namoro sério',
    interestedIn: row.interested_in || 'Homens',
    minAge: row.min_age ?? 22,
    maxAge: row.max_age ?? 35,
    maxDistanceKm: row.max_distance_km ?? 30,
    interests: row.interests || [],
    personality: row.personality || 'Equilibrado',
    hasChildren: row.has_children || 'Não',
    smokes: row.smokes || 'Não',
    drinks: row.drinks || 'Socialmente',
    acceptTerms: Boolean(row.accepted_terms),
    acceptPrivacy: Boolean(row.accepted_privacy),
    allowChatImages: Boolean(row.allow_chat_images),
  };
}

export function mapDbRowToDiscoverProfile(
  row: DbProfileRow,
  myCity: string,
  likedUserIds: Set<string>,
  matchId?: string
): DiscoverProfile {
  const photos = Array.from(
    new Set(
      [row.profile_photo_url, ...(row.gallery_photos || [])].filter(
        (u): u is string => Boolean(u && u.trim())
      )
    )
  );

  return {
    id: row.id,
    matchId,
    name: row.display_name || row.full_name || 'Membro Kupido',
    age: calculateAge(row.dob),
    gender: row.gender === 'Masculino' ? 'Homem' : 'Mulher',
    rawGender: row.gender || 'Feminino',
    country: row.country || 'MZ',
    city: row.city || 'Moçambique',
    distanceKm: computeCityDistanceKm(myCity, row.city || ''),
    profession: row.profession || 'Membro Kupido',
    education: row.education || '',
    lookingFor: row.looking_for,
    interestedIn: row.interested_in,
    minAge: row.min_age,
    maxAge: row.max_age,
    maxDistanceKm: row.max_distance_km,
    personality: row.personality,
    hasChildren: row.has_children,
    smokes: row.smokes,
    drinks: row.drinks,
    bio: row.bio || 'Membro ativo no Kupido.',
    interests: row.interests || [],
    languages: row.languages || ['Português'],
    photoUrl: photos[0] || null,
    photos,
    accentTone: 'from-[#E10064]/15 to-[#8700F7]/15',
    likesUser: likedUserIds.has(row.id),
    initialMessage: '',
    isRemote: true,
    lastSeenAt: row.last_seen_at ?? null,
    isOnline: isRecentlyOnline(row.last_seen_at),
    allowChatImages: Boolean(row.allow_chat_images),
  };
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const bstr = atob(parts[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  } catch {
    return null;
  }
}

export async function uploadDataUrlPhoto(
  userId: string,
  photoValue: string | null,
  slotKey: string
): Promise<string | null> {
  if (!photoValue) return null;
  if (photoValue.startsWith('http://') || photoValue.startsWith('https://')) {
    return photoValue;
  }
  if (!photoValue.startsWith('data:image/')) {
    return null;
  }

  const blob = dataUrlToBlob(photoValue);
  if (!blob) return null;

  const path = `${userId}/${slotKey}-${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from('kupido-photos')
    .upload(path, blob, { upsert: true, contentType: blob.type || 'image/jpeg' });

  if (error) {
    throw new Error(`Erro ao enviar foto (${slotKey}): ${translateSupabaseError(error.message)}`);
  }

  const { data } = supabase.storage.from('kupido-photos').getPublicUrl(path);
  return data.publicUrl || null;
}

export async function fetchMyProfile(userId: string): Promise<RegistrationData | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  if (!data) return null;
  return mapDbProfileToRegistration(data as DbProfileRow);
}

export async function upsertMyProfile(
  userId: string,
  form: RegistrationData
): Promise<RegistrationData> {
  const uploadedProfileUrl = await uploadDataUrlPhoto(userId, form.profilePhoto, 'avatar');
  const uploadedGallery = await Promise.all(
    form.galleryPhotos.map((img, idx) => uploadDataUrlPhoto(userId, img, `gallery-${idx}`))
  );

  const payload: DbProfileRow = {
    id: userId,
    full_name: form.fullName.trim(),
    display_name: form.displayName.trim() || form.fullName.trim().split(' ')[0] || 'Kupido',
    dob: form.dob || '1999-05-14',
    gender: form.gender,
    country: form.country || 'MZ',
    city: form.city.trim(),
    phone: form.phone.trim(),
    email: form.email.trim(),
    profile_photo_url: uploadedProfileUrl,
    gallery_photos: uploadedGallery.filter((u): u is string => Boolean(u)),
    bio: form.bio.trim(),
    profession: form.profession.trim(),
    education: form.education,
    languages: form.languages.length ? form.languages : ['Português'],
    looking_for: form.lookingFor,
    interested_in: form.interestedIn,
    min_age: form.minAge,
    max_age: form.maxAge,
    max_distance_km: form.maxDistanceKm,
    interests: form.interests,
    personality: form.personality,
    has_children: form.hasChildren,
    smokes: form.smokes,
    drinks: form.drinks,
    accepted_terms: form.acceptTerms,
    accepted_privacy: form.acceptPrivacy,
    allow_chat_images: Boolean(form.allowChatImages),
  };

  let { data, error } = await supabase
    .from('profiles')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();

  if (error && isMissingSchemaError(error.message)) {
    const fallbackPayload = { ...payload };
    delete fallbackPayload.allow_chat_images;
    const retry = await supabase
      .from('profiles')
      .upsert(fallbackPayload, { onConflict: 'id' })
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  return mapDbProfileToRegistration(data as DbProfileRow);
}

const LOCAL_BLOCKS_KEY = (userId: string) => `kupido_blocked_ids_${userId}`;
const LOCAL_UNMATCHED_KEY = (userId: string) => `kupido_unmatched_match_ids_${userId}`;
const LOCAL_CLEARED_AT_KEY = (userId: string, partnerId: string) =>
  `kupido_cleared_at_${userId}_${partnerId}`;

function readLocalStringList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function appendLocalStringList(key: string, value: string): void {
  try {
    const existing = readLocalStringList(key);
    if (!existing.includes(value)) {
      window.localStorage.setItem(key, JSON.stringify([...existing, value]));
    }
  } catch {
    // ignore storage errors
  }
}

function readClearedTimestamp(userId: string, partnerId: string): number {
  try {
    const raw = window.localStorage.getItem(LOCAL_CLEARED_AT_KEY(userId, partnerId));
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeClearedTimestamp(userId: string, partnerId: string, ts: number): void {
  try {
    window.localStorage.setItem(LOCAL_CLEARED_AT_KEY(userId, partnerId), String(ts));
  } catch {
    // ignore storage errors
  }
}

export function isMissingSchemaError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('does not exist') ||
    lower.includes('schema cache') ||
    lower.includes('permission denied')
  );
}

export async function fetchBlockedUserIds(myUserId: string): Promise<Set<string>> {
  const blocked = new Set<string>(readLocalStringList(LOCAL_BLOCKS_KEY(myUserId)));
  if (!isUuid(myUserId)) return blocked;

  const { data, error } = await supabase
    .from('blocks')
    .select('blocker_id, blocked_id')
    .or(`blocker_id.eq.${myUserId},blocked_id.eq.${myUserId}`);

  if (error) {
    if (isMissingSchemaError(error.message)) {
      return blocked;
    }
    return blocked;
  }

  (data || []).forEach((row: { blocker_id: string; blocked_id: string }) => {
    const otherId = row.blocker_id === myUserId ? row.blocked_id : row.blocker_id;
    if (otherId) blocked.add(otherId);
  });

  return blocked;
}

export async function fetchRemoteDiscoverProfiles(
  myUserId: string,
  myCity = 'Maputo'
): Promise<{
  profiles: DiscoverProfile[];
  swipedIds: string[];
  incomingLikeIds: string[];
  lastPassedId: string | null;
}> {
  const [profilesRes, mySwipesRes, incomingSwipesRes, blockedSet] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .neq('id', myUserId)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('swipes')
      .select('target_id, liked, created_at')
      .eq('swiper_id', myUserId)
      .order('created_at', { ascending: false }),
    supabase
      .from('swipes')
      .select('swiper_id')
      .eq('target_id', myUserId)
      .eq('liked', true),
    fetchBlockedUserIds(myUserId),
  ]);

  if (profilesRes.error) {
    throw new Error(translateSupabaseError(profilesRes.error.message));
  }

  const mySwipeRows = (mySwipesRes.data || []) as {
    target_id: string;
    liked: boolean;
    created_at?: string;
  }[];
  const swipedIds = mySwipeRows.map((s) => s.target_id);
  const incomingLikeIds = (incomingSwipesRes.data || [])
    .map((s: { swiper_id: string }) => s.swiper_id)
    .filter((id) => !blockedSet.has(id));
  const likedSet = new Set(incomingLikeIds);
  const rows = ((profilesRes.data || []) as DbProfileRow[]).filter(
    (row) => !blockedSet.has(row.id)
  );
  const availableProfileIds = new Set(rows.map((r) => r.id));
  const lastPassedRow = mySwipeRows.find(
    (s) => s.liked === false && availableProfileIds.has(s.target_id)
  );

  const mapped = rows.map((row) => mapDbRowToDiscoverProfile(row, myCity, likedSet));
  return {
    profiles: mapped,
    swipedIds,
    incomingLikeIds,
    lastPassedId: lastPassedRow?.target_id ?? null,
  };
}

export async function recordRemoteSwipe(
  swiperId: string,
  targetId: string,
  liked: boolean,
  isSuper = false
): Promise<{ isMatch: boolean; matchId?: string }> {
  if (!isUuid(targetId)) {
    throw new Error('Perfil inválido para registar na base de dados.');
  }

  let { error } = await supabase.from('swipes').upsert(
    {
      swiper_id: swiperId,
      target_id: targetId,
      liked,
      is_super: isSuper,
    },
    { onConflict: 'swiper_id,target_id' }
  );

  // Fallback if database schema doesn't yet have the is_super column
  if (error && error.message.toLowerCase().includes('is_super')) {
    const retry = await supabase.from('swipes').upsert(
      {
        swiper_id: swiperId,
        target_id: targetId,
        liked,
      },
      { onConflict: 'swiper_id,target_id' }
    );
    error = retry.error;
  }

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  if (!liked) {
    return { isMatch: false };
  }

  const [u1, u2] = swiperId < targetId ? [swiperId, targetId] : [targetId, swiperId];
  const { data: matchRow } = await supabase
    .from('matches')
    .select('id')
    .eq('user_a', u1)
    .eq('user_b', u2)
    .maybeSingle();

  if (matchRow?.id) {
    return { isMatch: true, matchId: matchRow.id };
  }
  return { isMatch: false };
}

export async function undoRemotePassSwipe(
  swiperId: string,
  targetId: string
): Promise<void> {
  if (!isUuid(swiperId) || !isUuid(targetId)) return;
  try {
    await supabase
      .from('swipes')
      .delete()
      .eq('swiper_id', swiperId)
      .eq('target_id', targetId)
      .eq('liked', false);
  } catch {
    // non-fatal if DB delete policy isn't applied yet; rewoundProfileId keeps it visible until next swipe
  }
}

interface DbChatMessageRow {
  id: string;
  match_id?: string;
  sender_id: string;
  content: string;
  created_at: string;
  media_url?: string | null;
  media_expires_at?: string | null;
}

const CHAT_PHOTO_MARKER_PREFIX = '[[KUPIDO_PHOTO_24H|';

function isSafeChatMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

function extractStoragePathFromPublicUrl(url: string): string | null {
  const marker = '/storage/v1/object/public/kupido-photos/';
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const raw = url.slice(idx + marker.length).split('?')[0];
  return raw ? decodeURIComponent(raw) : null;
}

export function isChatPhotoExpired(
  mediaExpiresAt?: string | null,
  createdAtIso?: string,
  nowMs = Date.now()
): boolean {
  if (mediaExpiresAt) {
    const expMs = new Date(mediaExpiresAt).getTime();
    if (Number.isFinite(expMs)) {
      return nowMs >= expMs;
    }
  }
  if (createdAtIso) {
    const createdMs = new Date(createdAtIso).getTime();
    if (Number.isFinite(createdMs)) {
      return nowMs >= createdMs + CHAT_PHOTO_TTL_MS;
    }
  }
  return false;
}

export function formatChatPhotoRemaining(
  mediaExpiresAt?: string | null,
  createdAtIso?: string,
  nowMs = Date.now()
): string {
  const expMs = mediaExpiresAt
    ? new Date(mediaExpiresAt).getTime()
    : createdAtIso
      ? new Date(createdAtIso).getTime() + CHAT_PHOTO_TTL_MS
      : nowMs + CHAT_PHOTO_TTL_MS;

  const remainingMs = Math.max(0, expMs - nowMs);
  if (remainingMs <= 0) return 'Expirada';
  const totalMinutes = Math.floor(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes >= 1) {
    return `${minutes}m`;
  }
  return '< 1 min';
}

export function getChatMessagePreviewText(msg?: ChatMessage | null): string {
  if (!msg) return '';
  const hasPhoto = Boolean(msg.mediaUrl || msg.mediaExpiresAt || msg.mediaExpired);
  if (hasPhoto) {
    const expired = msg.mediaExpired || isChatPhotoExpired(msg.mediaExpiresAt, msg.createdAtIso);
    if (expired) {
      return msg.text ? `📷 Foto expirada · ${msg.text}` : '📷 Foto expirada (24h)';
    }
    return msg.text ? `📷 ${msg.text}` : '📷 Foto temporária (24h)';
  }
  return msg.text;
}

export function parseDbChatMessage(
  row: DbChatMessageRow,
  myUserId: string
): { message: ChatMessage; expiredOwnStoragePath?: string | null } {
  const rawContent = row.content || '';
  let text = rawContent;
  let mediaUrl = isSafeChatMediaUrl(row.media_url);
  let mediaExpiresAt = row.media_expires_at || null;

  if (!mediaUrl && rawContent.startsWith(CHAT_PHOTO_MARKER_PREFIX)) {
    const closeIdx = rawContent.indexOf(']]');
    if (closeIdx > CHAT_PHOTO_MARKER_PREFIX.length) {
      const header = rawContent.slice(CHAT_PHOTO_MARKER_PREFIX.length, closeIdx);
      const parts = header.split('|');
      const parsedExpires = parts[0]?.trim() || null;
      const parsedUrl = isSafeChatMediaUrl(parts.slice(1).join('|'));
      if (parsedUrl) {
        mediaUrl = parsedUrl;
        mediaExpiresAt = mediaExpiresAt || parsedExpires;
        text = rawContent.slice(closeIdx + 2).replace(/^\n/, '');
      }
    }
  }

  const hasPhoto = Boolean(mediaUrl || mediaExpiresAt);
  if (hasPhoto && !mediaExpiresAt && row.created_at) {
    mediaExpiresAt = new Date(new Date(row.created_at).getTime() + CHAT_PHOTO_TTL_MS).toISOString();
  }

  const expired = hasPhoto ? isChatPhotoExpired(mediaExpiresAt, row.created_at) : false;
  let expiredOwnStoragePath: string | null = null;
  if (expired && mediaUrl && row.sender_id === myUserId) {
    const storagePath = extractStoragePathFromPublicUrl(mediaUrl);
    if (storagePath && storagePath.startsWith(`${myUserId}/chat-temp/`)) {
      expiredOwnStoragePath = storagePath;
    }
  }

  return {
    message: {
      id: row.id,
      sender: row.sender_id === myUserId ? 'me' : 'them',
      text: text === '📷 Foto temporária (24h)' && hasPhoto ? '' : text,
      timestamp: new Date(row.created_at).toLocaleTimeString('pt-PT', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      createdAtIso: row.created_at,
      mediaUrl: expired ? null : mediaUrl,
      mediaExpiresAt: hasPhoto ? mediaExpiresAt : null,
      mediaExpired: expired,
    },
    expiredOwnStoragePath,
  };
}

export async function fetchRemoteMatchesAndChats(
  myUserId: string,
  myCity = 'Maputo'
): Promise<{
  matches: DiscoverProfile[];
  chats: Record<string, ChatMessage[]>;
}> {
  if (!isUuid(myUserId)) {
    return { matches: [], chats: {} };
  }

  const [matchRes, blockedSet] = await Promise.all([
    supabase
      .from('matches')
      .select('id, user_a, user_b')
      .or(`user_a.eq.${myUserId},user_b.eq.${myUserId}`)
      .order('created_at', { ascending: false }),
    fetchBlockedUserIds(myUserId),
  ]);

  if (matchRes.error) {
    throw new Error(translateSupabaseError(matchRes.error.message));
  }

  const unmatchedMatchIds = new Set(readLocalStringList(LOCAL_UNMATCHED_KEY(myUserId)));
  const matchRows = (matchRes.data || []).filter((m) => {
    const partnerId = m.user_a === myUserId ? m.user_b : m.user_a;
    return !blockedSet.has(partnerId) && !unmatchedMatchIds.has(m.id);
  });

  if (!matchRows.length) {
    return { matches: [], chats: {} };
  }

  const partnerIds = matchRows.map((m) => (m.user_a === myUserId ? m.user_b : m.user_a));
  const matchIds = matchRows.map((m) => m.id);

  const [profilesRes, messagesResWithMedia] = await Promise.all([
    supabase.from('profiles').select('*').in('id', partnerIds),
    supabase
      .from('messages')
      .select('id, match_id, sender_id, content, created_at, media_url, media_expires_at')
      .in('match_id', matchIds)
      .order('created_at', { ascending: true }),
  ]);

  let messageRows = (messagesResWithMedia.data || []) as DbChatMessageRow[];
  let messagesError = messagesResWithMedia.error;

  if (messagesError && isMissingSchemaError(messagesError.message)) {
    const fallbackMsgs = await supabase
      .from('messages')
      .select('id, match_id, sender_id, content, created_at')
      .in('match_id', matchIds)
      .order('created_at', { ascending: true });
    messageRows = (fallbackMsgs.data || []) as DbChatMessageRow[];
    messagesError = fallbackMsgs.error;
  }

  if (profilesRes.error) {
    throw new Error(translateSupabaseError(profilesRes.error.message));
  }
  if (messagesError) {
    throw new Error(translateSupabaseError(messagesError.message));
  }

  const profileMap = new Map<string, DbProfileRow>();
  ((profilesRes.data || []) as DbProfileRow[]).forEach((p) => {
    profileMap.set(p.id, p);
  });

  const chats: Record<string, ChatMessage[]> = {};
  const matches: DiscoverProfile[] = [];
  const expiredStoragePaths: string[] = [];

  for (const m of matchRows) {
    const partnerId = m.user_a === myUserId ? m.user_b : m.user_a;
    const p = profileMap.get(partnerId);
    if (!p) continue;

    matches.push(mapDbRowToDiscoverProfile(p, myCity, new Set([p.id]), m.id));
    const clearedAt = readClearedTimestamp(myUserId, p.id);

    chats[p.id] = messageRows
      .filter((msg) => {
        if (msg.match_id !== m.id) return false;
        if (clearedAt > 0 && new Date(msg.created_at).getTime() <= clearedAt) {
          return false;
        }
        return true;
      })
      .map((msg) => {
        const parsed = parseDbChatMessage(msg, myUserId);
        if (parsed.expiredOwnStoragePath) {
          expiredStoragePaths.push(parsed.expiredOwnStoragePath);
        }
        return parsed.message;
      });
  }

  if (expiredStoragePaths.length > 0) {
    void supabase.storage
      .from('kupido-photos')
      .remove(Array.from(new Set(expiredStoragePaths)))
      .catch(() => {
        // non-fatal cleanup
      });
  }

  return { matches, chats };
}

export async function sendRemoteChatMessage(
  matchId: string,
  senderId: string,
  content: string
): Promise<ChatMessage> {
  const { data, error } = await supabase
    .from('messages')
    .insert({
      match_id: matchId,
      sender_id: senderId,
      content: content.trim(),
    })
    .select('id, sender_id, content, created_at')
    .single();

  if (error || !data) {
    throw new Error(translateSupabaseError(error?.message || 'Não foi possível enviar a mensagem.'));
  }

  return parseDbChatMessage(data as DbChatMessageRow, senderId).message;
}

export async function sendRemoteChatPhoto(
  matchId: string,
  senderId: string,
  partnerId: string,
  photoDataUrl: string,
  caption = ''
): Promise<ChatMessage> {
  const partnerStatus = await checkPartnerAllowsChatImages(partnerId);
  if (!partnerStatus.allowed) {
    const label = partnerStatus.partnerName?.split(' ')[0] || 'Esta pessoa';
    throw new Error(`${label} não aceita receber imagens nas mensagens.`);
  }

  const uploadedUrl = await uploadDataUrlPhoto(senderId, photoDataUrl, `chat-temp/${matchId}`);
  if (!uploadedUrl) {
    throw new Error('Não foi possível carregar a fotografia para envio.');
  }

  const expiresAtIso = new Date(Date.now() + CHAT_PHOTO_TTL_MS).toISOString();
  const cleanCaption = caption.trim();
  const dbContent = cleanCaption || '📷 Foto temporária (24h)';

  const primary = await supabase
    .from('messages')
    .insert({
      match_id: matchId,
      sender_id: senderId,
      content: dbContent,
      media_url: uploadedUrl,
      media_expires_at: expiresAtIso,
    })
    .select('id, sender_id, content, created_at, media_url, media_expires_at')
    .single();

  if (!primary.error && primary.data) {
    return parseDbChatMessage(primary.data as DbChatMessageRow, senderId).message;
  }

  if (primary.error && isMissingSchemaError(primary.error.message)) {
    const encodedContent = `${CHAT_PHOTO_MARKER_PREFIX}${expiresAtIso}|${uploadedUrl}]]${
      cleanCaption ? `\n${cleanCaption}` : ''
    }`;
    const fallback = await supabase
      .from('messages')
      .insert({
        match_id: matchId,
        sender_id: senderId,
        content: encodedContent,
      })
      .select('id, sender_id, content, created_at')
      .single();

    if (fallback.error || !fallback.data) {
      throw new Error(
        translateSupabaseError(fallback.error?.message || 'Não foi possível enviar a foto.')
      );
    }

    return parseDbChatMessage(fallback.data as DbChatMessageRow, senderId).message;
  }

  throw new Error(
    translateSupabaseError(primary.error?.message || 'Não foi possível enviar a foto.')
  );
}

export async function clearRemoteChatMessages(
  myUserId: string,
  partnerId: string,
  matchId?: string
): Promise<void> {
  writeClearedTimestamp(myUserId, partnerId, Date.now());
  try {
    window.localStorage.removeItem(`kupido_seen_msg_${myUserId}_${partnerId}`);
  } catch {
    // ignore
  }

  if (!matchId || !isUuid(matchId)) return;

  const { error } = await supabase.from('messages').delete().eq('match_id', matchId);
  if (error && !isMissingSchemaError(error.message)) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function unmatchRemoteUser(
  myUserId: string,
  partnerId: string,
  matchId?: string
): Promise<void> {
  if (matchId) {
    appendLocalStringList(LOCAL_UNMATCHED_KEY(myUserId), matchId);
  }
  writeClearedTimestamp(myUserId, partnerId, Date.now());
  try {
    window.localStorage.removeItem(`kupido_seen_msg_${myUserId}_${partnerId}`);
  } catch {
    // ignore
  }

  if (!isUuid(myUserId) || !isUuid(partnerId)) return;

  const [u1, u2] = myUserId < partnerId ? [myUserId, partnerId] : [partnerId, myUserId];

  const swipeUpdate = await supabase.from('swipes').upsert(
    {
      swiper_id: myUserId,
      target_id: partnerId,
      liked: false,
      is_super: false,
    },
    { onConflict: 'swiper_id,target_id' }
  );

  if (swipeUpdate.error && !swipeUpdate.error.message.toLowerCase().includes('is_super')) {
    if (!isMissingSchemaError(swipeUpdate.error.message)) {
      throw new Error(translateSupabaseError(swipeUpdate.error.message));
    }
  }

  const deleteQuery = matchId
    ? supabase.from('matches').delete().eq('id', matchId)
    : supabase.from('matches').delete().eq('user_a', u1).eq('user_b', u2);

  const { error } = await deleteQuery;
  if (error && !isMissingSchemaError(error.message)) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function blockRemoteUser(
  myUserId: string,
  partnerId: string,
  matchId?: string
): Promise<void> {
  appendLocalStringList(LOCAL_BLOCKS_KEY(myUserId), partnerId);

  if (isUuid(myUserId) && isUuid(partnerId)) {
    const { error } = await supabase
      .from('blocks')
      .upsert(
        {
          blocker_id: myUserId,
          blocked_id: partnerId,
        },
        { onConflict: 'blocker_id,blocked_id' }
      );

    if (error && !isMissingSchemaError(error.message)) {
      throw new Error(translateSupabaseError(error.message));
    }
  }

  await unmatchRemoteUser(myUserId, partnerId, matchId);
}

export async function reportRemoteUser(
  reporterId: string,
  reportedId: string,
  reason: string,
  details: string
): Promise<void> {
  if (!isUuid(reporterId) || !isUuid(reportedId)) return;

  const { error } = await supabase.from('reports').insert({
    reporter_id: reporterId,
    reported_id: reportedId,
    reason: reason.trim(),
    details: details.trim(),
  });

  if (error && !isMissingSchemaError(error.message)) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export interface BlockedProfileSummary {
  id: string;
  name: string;
  city: string;
  photoUrl: string | null;
}

export async function fetchBlockedProfilesList(
  myUserId: string
): Promise<BlockedProfileSummary[]> {
  if (!isUuid(myUserId)) return [];

  const localBlocked = readLocalStringList(LOCAL_BLOCKS_KEY(myUserId));
  const blockedIds = new Set<string>(localBlocked);

  const { data: rows, error } = await supabase
    .from('blocks')
    .select('blocked_id')
    .eq('blocker_id', myUserId);

  if (!error && rows) {
    rows.forEach((r: { blocked_id: string }) => {
      if (r.blocked_id) blockedIds.add(r.blocked_id);
    });
  }

  const ids = Array.from(blockedIds).filter(isUuid);
  if (ids.length === 0) return [];

  const { data: profilesData } = await supabase
    .from('profiles')
    .select('id, display_name, full_name, city, profile_photo_url')
    .in('id', ids);

  const profileById = new Map<
    string,
    {
      id: string;
      display_name: string;
      full_name: string;
      city: string;
      profile_photo_url: string | null;
    }
  >();
  (profilesData || []).forEach((p) => {
    profileById.set(p.id, p);
  });

  return ids.map((id) => {
    const p = profileById.get(id);
    return {
      id,
      name: p?.display_name || p?.full_name || 'Utilizador Kupido',
      city: p?.city || 'Moçambique',
      photoUrl: p?.profile_photo_url || null,
    };
  });
}

export async function unblockRemoteUser(
  myUserId: string,
  blockedId: string
): Promise<void> {
  try {
    const existing = readLocalStringList(LOCAL_BLOCKS_KEY(myUserId));
    window.localStorage.setItem(
      LOCAL_BLOCKS_KEY(myUserId),
      JSON.stringify(existing.filter((id) => id !== blockedId))
    );
  } catch {
    // ignore storage errors
  }

  if (!isUuid(myUserId) || !isUuid(blockedId)) return;

  const { error } = await supabase
    .from('blocks')
    .delete()
    .eq('blocker_id', myUserId)
    .eq('blocked_id', blockedId);

  if (error && !isMissingSchemaError(error.message)) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function changePasswordDirectly(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('A sua conta precisa de um e-mail associado para validar a palavra-passe.');
  }
  if (!currentPassword) {
    throw new Error('Introduza a sua palavra-passe atual.');
  }
  if (newPassword.length < 6) {
    throw new Error('A nova palavra-passe deve ter pelo menos 6 caracteres.');
  }
  if (currentPassword === newPassword) {
    throw new Error('A nova palavra-passe deve ser diferente da atual.');
  }

  const verify = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password: currentPassword,
  });

  if (verify.error) {
    throw new Error('A palavra-passe atual está incorreta.');
  }

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function deleteMyAccount(
  userId: string,
  email: string,
  currentPassword: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail) {
    if (!currentPassword) {
      throw new Error('Introduza a sua palavra-passe para confirmar a eliminação da conta.');
    }
    const verify = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: currentPassword,
    });
    if (verify.error) {
      throw new Error('Palavra-passe incorreta. Não foi possível apagar a conta.');
    }
  }

  // Remove user photos from Storage bucket first while session is valid
  if (isUuid(userId)) {
    try {
      const { data: files } = await supabase.storage.from('kupido-photos').list(userId);
      if (files && files.length > 0) {
        const paths = files.map((f) => `${userId}/${f.name}`);
        await supabase.storage.from('kupido-photos').remove(paths);
      }
    } catch {
      // continue deletion even if storage cleanup fails
    }

    const { error: rpcError } = await supabase.rpc('delete_my_account');
    if (rpcError) {
      // Fallback if delete_my_account RPC has not been installed yet in Supabase SQL Editor
      if (isMissingSchemaError(rpcError.message)) {
        const { error: profileDeleteError } = await supabase
          .from('profiles')
          .delete()
          .eq('id', userId);
        if (profileDeleteError && !isMissingSchemaError(profileDeleteError.message)) {
          throw new Error(translateSupabaseError(profileDeleteError.message));
        }
      } else {
        throw new Error(translateSupabaseError(rpcError.message));
      }
    }
  }

  // Clear local caches for this user
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.includes(userId)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }

  await supabase.auth.signOut();
}

const LOCAL_GAME_ANSWERS_KEY = (userId: string) => `kupido_game_answers_${userId}`;

export interface GameSessionRecord {
  userId: string;
  answers: Record<string, string>;
  playedAt: string;
}

export interface GameMatchResolution {
  activePlayersCount: number;
  bestPercentage: number;
  matchedPartner: DiscoverProfile | null;
  matchId?: string;
  score?: GameCompatibilityScore;
  schemaMissing?: boolean;
}

function readLocalGameAnswers(userId: string): Record<string, string> | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_GAME_ANSWERS_KEY(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalGameAnswers(userId: string, answers: Record<string, string>): void {
  try {
    window.localStorage.setItem(LOCAL_GAME_ANSWERS_KEY(userId), JSON.stringify(answers));
  } catch {
    // ignore storage errors
  }
}

function isMutuallyCompatibleGender(
  myGender: GenderOption,
  myInterestedIn: InterestedInOption,
  partnerGender: GenderOption,
  partnerInterestedIn: InterestedInOption
): boolean {
  const iWantPartner =
    myInterestedIn === 'Ambos' ||
    (myInterestedIn === 'Homens' && partnerGender === 'Masculino') ||
    (myInterestedIn === 'Mulheres' && partnerGender === 'Feminino');

  const partnerWantsMe =
    partnerInterestedIn === 'Ambos' ||
    (partnerInterestedIn === 'Homens' && myGender === 'Masculino') ||
    (partnerInterestedIn === 'Mulheres' && myGender === 'Feminino');

  return iWantPartner && partnerWantsMe;
}

export async function fetchMyGameSession(
  userId: string
): Promise<{ answers: Record<string, string> | null; schemaMissing?: boolean }> {
  if (!isUuid(userId)) {
    return { answers: readLocalGameAnswers(userId) };
  }

  const { data, error } = await supabase
    .from('game_sessions')
    .select('answers')
    .eq('user_id', userId)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error.message)) {
      return { answers: readLocalGameAnswers(userId), schemaMissing: true };
    }
    throw new Error(translateSupabaseError(error.message));
  }

  if (data?.answers && typeof data.answers === 'object') {
    const remoteAnswers = data.answers as Record<string, string>;
    writeLocalGameAnswers(userId, remoteAnswers);
    return { answers: remoteAnswers };
  }

  return { answers: readLocalGameAnswers(userId) };
}

export async function fetchActiveGamePlayersCount(
  myUserId: string,
  myUser: RegistrationData,
  matchedIds: Set<string>
): Promise<{ count: number; schemaMissing?: boolean }> {
  if (!isUuid(myUserId)) return { count: 0 };

  const [sessionsRes, blockedSet] = await Promise.all([
    supabase
      .from('game_sessions')
      .select('user_id')
      .eq('is_active', true)
      .neq('user_id', myUserId)
      .limit(80),
    fetchBlockedUserIds(myUserId),
  ]);

  if (sessionsRes.error) {
    if (isMissingSchemaError(sessionsRes.error.message)) {
      return { count: 0, schemaMissing: true };
    }
    return { count: 0 };
  }

  const candidateIds = (sessionsRes.data || [])
    .map((r: { user_id: string }) => r.user_id)
    .filter((id) => !blockedSet.has(id) && !matchedIds.has(id));

  if (candidateIds.length === 0) return { count: 0 };

  const { data: profilesData } = await supabase
    .from('profiles')
    .select('id, gender, interested_in')
    .in('id', candidateIds);

  const compatibleCount = ((profilesData || []) as Pick<DbProfileRow, 'id' | 'gender' | 'interested_in'>[]).filter(
    (p) => isMutuallyCompatibleGender(myUser.gender, myUser.interestedIn, p.gender, p.interested_in)
  ).length;

  return { count: compatibleCount };
}

export async function saveMyGameSession(
  userId: string,
  answers: Record<string, string>
): Promise<{ schemaMissing?: boolean }> {
  writeLocalGameAnswers(userId, answers);
  if (!isUuid(userId)) return {};

  const { error } = await supabase.from('game_sessions').upsert(
    {
      user_id: userId,
      answers,
      is_active: true,
      played_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    if (isMissingSchemaError(error.message)) {
      return { schemaMissing: true };
    }
    throw new Error(translateSupabaseError(error.message));
  }

  return {};
}

export async function createAutomaticGameMatch(
  partnerId: string
): Promise<{ matchId?: string; schemaMissing?: boolean }> {
  if (!isUuid(partnerId)) {
    throw new Error('Identificador de jogador inválido.');
  }

  const { data, error } = await supabase.rpc('create_game_match', {
    partner_id: partnerId,
  });

  if (error) {
    if (isMissingSchemaError(error.message) || error.message.toLowerCase().includes('function')) {
      return { schemaMissing: true };
    }
    throw new Error(translateSupabaseError(error.message));
  }

  return { matchId: typeof data === 'string' ? data : undefined };
}

export async function findAndMatchGamePartner(
  myUserId: string,
  myAnswers: Record<string, string>,
  myUser: RegistrationData,
  matchedIds: Set<string>
): Promise<GameMatchResolution> {
  if (!isUuid(myUserId)) {
    return { activePlayersCount: 0, bestPercentage: 0, matchedPartner: null };
  }

  const [sessionsRes, blockedSet] = await Promise.all([
    supabase
      .from('game_sessions')
      .select('user_id, answers, played_at')
      .eq('is_active', true)
      .neq('user_id', myUserId)
      .order('played_at', { ascending: false })
      .limit(80),
    fetchBlockedUserIds(myUserId),
  ]);

  if (sessionsRes.error) {
    if (isMissingSchemaError(sessionsRes.error.message)) {
      return {
        activePlayersCount: 0,
        bestPercentage: 0,
        matchedPartner: null,
        schemaMissing: true,
      };
    }
    throw new Error(translateSupabaseError(sessionsRes.error.message));
  }

  const eligibleSessions = (
    (sessionsRes.data || []) as { user_id: string; answers: Record<string, string>; played_at: string }[]
  ).filter((s) => !blockedSet.has(s.user_id) && !matchedIds.has(s.user_id));

  if (eligibleSessions.length === 0) {
    return { activePlayersCount: 0, bestPercentage: 0, matchedPartner: null };
  }

  const partnerIds = eligibleSessions.map((s) => s.user_id);
  const { data: profilesData, error: profilesError } = await supabase
    .from('profiles')
    .select('*')
    .in('id', partnerIds);

  if (profilesError) {
    throw new Error(translateSupabaseError(profilesError.message));
  }

  const profileMap = new Map<string, DbProfileRow>();
  ((profilesData || []) as DbProfileRow[]).forEach((row) => {
    profileMap.set(row.id, row);
  });

  const ranked: {
    row: DbProfileRow;
    discoverProfile: DiscoverProfile;
    score: GameCompatibilityScore;
  }[] = [];

  for (const session of eligibleSessions) {
    const row = profileMap.get(session.user_id);
    if (!row) continue;

    if (
      !isMutuallyCompatibleGender(
        myUser.gender,
        myUser.interestedIn,
        row.gender,
        row.interested_in
      )
    ) {
      continue;
    }

    const discoverProfile = mapDbRowToDiscoverProfile(
      row,
      myUser.city || 'Maputo',
      new Set()
    );
    const score = computeGameCompatibility(
      myAnswers,
      session.answers || {},
      myUser,
      discoverProfile
    );

    ranked.push({ row, discoverProfile, score });
  }

  if (ranked.length === 0) {
    return { activePlayersCount: 0, bestPercentage: 0, matchedPartner: null };
  }

  ranked.sort((a, b) => b.score.percentage - a.score.percentage);
  const best = ranked[0];

  if (best.score.percentage < GAME_MATCH_THRESHOLD) {
    return {
      activePlayersCount: ranked.length,
      bestPercentage: best.score.percentage,
      matchedPartner: null,
    };
  }

  const matchResult = await createAutomaticGameMatch(best.discoverProfile.id);
  if (matchResult.schemaMissing) {
    return {
      activePlayersCount: ranked.length,
      bestPercentage: best.score.percentage,
      matchedPartner: null,
      score: best.score,
      schemaMissing: true,
    };
  }

  const matchedPartner: DiscoverProfile = {
    ...best.discoverProfile,
    matchId: matchResult.matchId,
  };

  return {
    activePlayersCount: ranked.length,
    bestPercentage: best.score.percentage,
    matchedPartner,
    matchId: matchResult.matchId,
    score: best.score,
  };
}

export async function fetchPartnerGameScore(
  myAnswers: Record<string, string>,
  myUser: RegistrationData,
  partner: DiscoverProfile
): Promise<GameCompatibilityScore | null> {
  if (!isUuid(partner.id)) return null;
  const { data, error } = await supabase
    .from('game_sessions')
    .select('answers')
    .eq('user_id', partner.id)
    .maybeSingle();

  if (error || !data?.answers) return null;
  return computeGameCompatibility(
    myAnswers,
    data.answers as Record<string, string>,
    myUser,
    partner
  );
}

export type ZodiacMatchPreference = 'any_compatible' | 'same_sign';

export interface ZodiacGameMatchResolution {
  matchedPartner: DiscoverProfile | null;
  partnerSign?: ZodiacSignDef;
  percentage?: number;
  matchReason?: string;
  isSameSign?: boolean;
  checkedProfilesCount: number;
  schemaMissing?: boolean;
}

export async function findAndMatchZodiacPartner(
  myUserId: string,
  targetSign: ZodiacSignDef,
  myUser: RegistrationData,
  matchedIds: Set<string>,
  preference: ZodiacMatchPreference = 'any_compatible'
): Promise<ZodiacGameMatchResolution> {
  if (!isUuid(myUserId)) {
    return { matchedPartner: null, checkedProfilesCount: 0 };
  }

  const [profilesRes, blockedSet] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .neq('id', myUserId)
      .order('updated_at', { ascending: false })
      .limit(120),
    fetchBlockedUserIds(myUserId),
  ]);

  if (profilesRes.error) {
    throw new Error(translateSupabaseError(profilesRes.error.message));
  }

  const compatibleSignSet = new Set<ZodiacSignId>(
    preference === 'same_sign' ? [targetSign.id] : [targetSign.id, ...targetSign.compatibleWith]
  );

  const candidates = ((profilesRes.data || []) as DbProfileRow[])
    .filter((row) => !blockedSet.has(row.id) && !matchedIds.has(row.id))
    .filter((row) =>
      isMutuallyCompatibleGender(myUser.gender, myUser.interestedIn, row.gender, row.interested_in)
    );

  const scored = candidates
    .map((row) => {
      const partnerSign = getZodiacSignFromDob(row.dob);
      const isAllowed = compatibleSignSet.has(partnerSign.id);
      const pair = computeZodiacPairScore(targetSign, partnerSign);
      const hasPhotoBoost = row.profile_photo_url ? 2 : 0;
      return {
        row,
        partnerSign,
        isAllowed,
        pair,
        sortScore: pair.percentage + (pair.isSameSign ? 2 : 0) + hasPhotoBoost,
      };
    })
    .filter((entry) => entry.isAllowed)
    .sort((a, b) => b.sortScore - a.sortScore);

  if (scored.length === 0) {
    return {
      matchedPartner: null,
      checkedProfilesCount: candidates.length,
    };
  }

  const best = scored[0];
  const matchResult = await createAutomaticGameMatch(best.row.id);
  if (matchResult.schemaMissing) {
    return {
      matchedPartner: null,
      checkedProfilesCount: candidates.length,
      schemaMissing: true,
    };
  }

  const mappedPartner = mapDbRowToDiscoverProfile(
    best.row,
    myUser.city || 'Maputo',
    new Set(),
    matchResult.matchId
  );

  return {
    matchedPartner: mappedPartner,
    partnerSign: best.partnerSign,
    percentage: best.pair.percentage,
    matchReason: best.pair.matchReason,
    isSameSign: best.pair.isSameSign,
    checkedProfilesCount: candidates.length,
  };
}


