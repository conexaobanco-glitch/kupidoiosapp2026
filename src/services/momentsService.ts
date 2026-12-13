import {
  DailyChallengeId,
  MomentKind,
  MomentReactionType,
  getTodayDateKey,
} from '../data/momentsData';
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

export interface MomentReactionSummary {
  counts: Record<MomentReactionType, number>;
  total: number;
  myReaction: MomentReactionType | null;
}

export interface MomentCommentItem {
  id: string;
  momentId: string;
  authorId: string;
  authorName: string;
  authorPhotoUrl: string | null;
  authorProfile: DiscoverProfile | null;
  parentCommentId: string | null;
  content: string;
  createdAt: string;
}

export const MOMENT_TTL_MS = 24 * 60 * 60 * 1000;

export interface MomentPost {
  id: string;
  authorId: string;
  authorProfile: DiscoverProfile;
  kind: MomentKind;
  content: string;
  mediaUrl: string | null;
  mediaType: 'image' | 'video' | null;
  mood: string;
  questionKey: string | null;
  questionPrompt: string | null;
  createdAt: string;
  expiresAt: string;
  reactions: MomentReactionSummary;
  comments: MomentCommentItem[];
}

export interface DailyChallengeStatus {
  completedIds: DailyChallengeId[];
  streakDays: number;
}

interface DbMomentRow {
  id: string;
  author_id: string;
  kind: MomentKind;
  content: string;
  media_url: string | null;
  media_type: 'image' | 'video' | null;
  mood: string;
  question_key: string | null;
  question_prompt: string | null;
  created_at: string;
  expires_at?: string | null;
}

interface DbReactionRow {
  id: string;
  moment_id: string;
  user_id: string;
  reaction: MomentReactionType;
  created_at: string;
}

interface DbCommentRow {
  id: string;
  moment_id: string;
  author_id: string;
  parent_comment_id: string | null;
  content: string;
  created_at: string;
}

const LOCAL_CHALLENGES_KEY = (userId: string, dateKey: string) =>
  `kupido_challenges_${userId}_${dateKey}`;

export function isSafeMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/')
  );
}

function extractOwnMomentStoragePath(
  mediaUrl: string | null | undefined,
  userId: string
): string | null {
  if (!mediaUrl || !isUuid(userId)) return null;
  const marker = '/storage/v1/object/public/kupido-photos/';
  const idx = mediaUrl.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = decodeURIComponent(mediaUrl.slice(idx + marker.length).split('?')[0]);
  if (!rawPath.startsWith(`${userId}/moments/`)) return null;
  return rawPath;
}

async function cleanupExpiredMomentsAndOwnMedia(
  myUserId: string,
  cutoffIso: string
): Promise<void> {
  if (!isUuid(myUserId)) return;

  try {
    const { data: ownExpired } = await supabase
      .from('moments')
      .select('id, media_url')
      .eq('author_id', myUserId)
      .lte('created_at', cutoffIso)
      .limit(50);

    const storagePaths = ((ownExpired || []) as { id: string; media_url: string | null }[])
      .map((row) => extractOwnMomentStoragePath(row.media_url, myUserId))
      .filter((p): p is string => Boolean(p));

    if (storagePaths.length > 0) {
      await supabase.storage.from('kupido-photos').remove(storagePaths).catch(() => undefined);
    }

    if ((ownExpired || []).length > 0) {
      await supabase
        .from('moments')
        .delete()
        .eq('author_id', myUserId)
        .lte('created_at', cutoffIso);
    }
  } catch {
    // ignore storage/fallback cleanup errors
  }

  try {
    await supabase.rpc('purge_expired_moments');
  } catch {
    // ignore if SQL migration hasn't added purge_expired_moments yet
  }
}

function readLocalChallengeClaims(userId: string, dateKey: string): DailyChallengeId[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_CHALLENGES_KEY(userId, dateKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DailyChallengeId[]) : [];
  } catch {
    return [];
  }
}

function saveLocalChallengeClaim(
  userId: string,
  dateKey: string,
  challengeId: DailyChallengeId
): void {
  try {
    const existing = readLocalChallengeClaims(userId, dateKey);
    if (!existing.includes(challengeId)) {
      window.localStorage.setItem(
        LOCAL_CHALLENGES_KEY(userId, dateKey),
        JSON.stringify([...existing, challengeId])
      );
    }
  } catch {
    // ignore storage errors
  }
}

function buildSelfDiscoverProfile(userId: string, user: RegistrationData): DiscoverProfile {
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

function computeStreakDays(datesWithClaims: string[], todayKey: string): number {
  const uniqueDates = new Set(datesWithClaims);
  if (uniqueDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date(`${todayKey}T12:00:00`);
  if (!uniqueDates.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (uniqueDates.has(getTodayDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export async function recordDailyChallengeClaim(
  userId: string,
  dateKey: string,
  challengeId: DailyChallengeId
): Promise<void> {
  saveLocalChallengeClaim(userId, dateKey, challengeId);
  if (!isUuid(userId)) return;

  const { error } = await supabase.from('daily_challenge_claims').upsert(
    {
      user_id: userId,
      challenge_date: dateKey,
      challenge_id: challengeId,
    },
    { onConflict: 'user_id,challenge_date,challenge_id' }
  );

  if (error && !isMissingSchemaError(error.message)) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function fetchMomentsFeed(
  myUserId: string,
  myUser: RegistrationData,
  todayKey: string
): Promise<{
  moments: MomentPost[];
  challengeStatus: DailyChallengeStatus;
  schemaMissing?: boolean;
}> {
  const localClaims = readLocalChallengeClaims(myUserId, todayKey);
  if (!isUuid(myUserId)) {
    return {
      moments: [],
      challengeStatus: { completedIds: localClaims, streakDays: localClaims.length > 0 ? 1 : 0 },
    };
  }

  const nowMs = Date.now();
  const cutoffIso = new Date(nowMs - MOMENT_TTL_MS).toISOString();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  // Best-effort cleanup of expired (>24h) moments before reading the active feed
  await cleanupExpiredMomentsAndOwnMedia(myUserId, cutoffIso);

  const [momentsRes, blockedSet, claimsRes, todaySwipesRes] = await Promise.all([
    supabase
      .from('moments')
      .select('*')
      .gt('created_at', cutoffIso)
      .order('created_at', { ascending: false })
      .limit(60),
    fetchBlockedUserIds(myUserId),
    supabase
      .from('daily_challenge_claims')
      .select('challenge_date, challenge_id')
      .eq('user_id', myUserId)
      .order('challenge_date', { ascending: false })
      .limit(120),
    supabase
      .from('swipes')
      .select('id')
      .eq('swiper_id', myUserId)
      .eq('liked', true)
      .gte('created_at', startOfToday.toISOString())
      .limit(1),
  ]);

  if (momentsRes.error) {
    if (isMissingSchemaError(momentsRes.error.message)) {
      return {
        moments: [],
        challengeStatus: { completedIds: localClaims, streakDays: localClaims.length > 0 ? 1 : 0 },
        schemaMissing: true,
      };
    }
    throw new Error(translateSupabaseError(momentsRes.error.message));
  }

  const rawMoments = ((momentsRes.data || []) as DbMomentRow[]).filter((m) => {
    if (blockedSet.has(m.author_id)) return false;
    const createdMs = new Date(m.created_at).getTime();
    const expiresMs = m.expires_at ? new Date(m.expires_at).getTime() : createdMs + MOMENT_TTL_MS;
    return expiresMs > nowMs && nowMs - createdMs < MOMENT_TTL_MS;
  });

  const momentIds = rawMoments.map((m) => m.id);
  const [reactionsRes, commentsRes] =
    momentIds.length > 0
      ? await Promise.all([
          supabase
            .from('moment_reactions')
            .select('*')
            .in('moment_id', momentIds),
          supabase
            .from('moment_comments')
            .select('*')
            .in('moment_id', momentIds)
            .order('created_at', { ascending: true }),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];

  const rawReactions = (reactionsRes.data || []) as DbReactionRow[];
  const rawComments = ((commentsRes.data || []) as DbCommentRow[]).filter(
    (c) => !blockedSet.has(c.author_id)
  );

  const profileIds = Array.from(
    new Set([
      ...rawMoments.map((m) => m.author_id),
      ...rawComments.map((c) => c.author_id),
    ])
  ).filter((id) => isUuid(id) && id !== myUserId);

  const profileMap = new Map<string, DiscoverProfile>();
  profileMap.set(myUserId, buildSelfDiscoverProfile(myUserId, myUser));

  if (profileIds.length > 0) {
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('*')
      .in('id', profileIds);

    ((profilesData || []) as DbProfileRow[]).forEach((row) => {
      profileMap.set(
        row.id,
        mapDbRowToDiscoverProfile(row, myUser.city || 'Maputo', new Set())
      );
    });
  }

  const reactionsByMoment = new Map<string, DbReactionRow[]>();
  rawReactions.forEach((r) => {
    const list = reactionsByMoment.get(r.moment_id) || [];
    list.push(r);
    reactionsByMoment.set(r.moment_id, list);
  });

  const commentsByMoment = new Map<string, MomentCommentItem[]>();
  rawComments.forEach((c) => {
    const authorProfile = profileMap.get(c.author_id) || null;
    const item: MomentCommentItem = {
      id: c.id,
      momentId: c.moment_id,
      authorId: c.author_id,
      authorName: authorProfile?.name || 'Membro Kupido',
      authorPhotoUrl: authorProfile?.photoUrl || null,
      authorProfile,
      parentCommentId: c.parent_comment_id,
      content: c.content,
      createdAt: c.created_at,
    };
    const list = commentsByMoment.get(c.moment_id) || [];
    list.push(item);
    commentsByMoment.set(c.moment_id, list);
  });

  const moments: MomentPost[] = rawMoments.map((m) => {
    const authorProfile =
      profileMap.get(m.author_id) ||
      ({
        ...buildSelfDiscoverProfile(m.author_id, myUser),
        id: m.author_id,
        name: 'Membro Kupido',
        photoUrl: null,
        photos: [],
      } satisfies DiscoverProfile);

    const reactionRows = reactionsByMoment.get(m.id) || [];
    const counts: Record<MomentReactionType, number> = {
      heart: 0,
      fire: 0,
      laugh: 0,
      spark: 0,
    };
    let myReaction: MomentReactionType | null = null;
    reactionRows.forEach((r) => {
      if (r.reaction in counts) {
        counts[r.reaction] += 1;
      }
      if (r.user_id === myUserId) {
        myReaction = r.reaction;
      }
    });

    const total = counts.heart + counts.fire + counts.laugh + counts.spark;
    const safeMedia = isSafeMediaUrl(m.media_url) ? m.media_url : null;
    const expiresAt =
      m.expires_at ||
      new Date(new Date(m.created_at).getTime() + MOMENT_TTL_MS).toISOString();

    return {
      id: m.id,
      authorId: m.author_id,
      authorProfile,
      kind: m.kind,
      content: m.content,
      mediaUrl: safeMedia,
      mediaType: safeMedia ? m.media_type : null,
      mood: m.mood || '',
      questionKey: m.question_key,
      questionPrompt: m.question_prompt,
      createdAt: m.created_at,
      expiresAt,
      reactions: {
        counts,
        total,
        myReaction,
      },
      comments: commentsByMoment.get(m.id) || [],
    };
  });

  // Compute today's completed challenges from DB claims + real actions today
  const claimRows = (claimsRes.data || []) as { challenge_date: string; challenge_id: string }[];
  const completedSet = new Set<DailyChallengeId>(localClaims);
  const datesWithAnyClaim: string[] = [];

  claimRows.forEach((row) => {
    datesWithAnyClaim.push(row.challenge_date);
    if (row.challenge_date === todayKey) {
      completedSet.add(row.challenge_id as DailyChallengeId);
    }
  });

  const startMs = startOfToday.getTime();
  const answeredToday = moments.some(
    (m) => m.authorId === myUserId && m.questionKey === todayKey
  );
  const postedMediaToday = moments.some(
    (m) =>
      m.authorId === myUserId &&
      Boolean(m.mediaUrl) &&
      new Date(m.createdAt).getTime() >= startMs
  );
  const reactedOrCommentedToday =
    rawReactions.some(
      (r) =>
        r.user_id === myUserId &&
        new Date(r.created_at).getTime() >= startMs
    ) ||
    rawComments.some(
      (c) =>
        c.author_id === myUserId &&
        new Date(c.created_at).getTime() >= startMs
    );
  const likedToday = (todaySwipesRes.data || []).length > 0;

  if (answeredToday) completedSet.add('answer_daily_question');
  if (postedMediaToday) completedSet.add('post_media');
  if (reactedOrCommentedToday) completedSet.add('engage_moment');
  if (likedToday) completedSet.add('discover_or_like');

  const completedIds = Array.from(completedSet);
  if (completedIds.length > 0) {
    datesWithAnyClaim.push(todayKey);
    completedIds.forEach((cid) => saveLocalChallengeClaim(myUserId, todayKey, cid));
  }

  return {
    moments,
    challengeStatus: {
      completedIds,
      streakDays: computeStreakDays(datesWithAnyClaim, todayKey),
    },
  };
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export async function uploadMomentMediaFile(
  userId: string,
  file: File
): Promise<{ mediaUrl: string; mediaType: 'image' | 'video' }> {
  if (!isUuid(userId)) {
    throw new Error('Sessão inválida para carregar ficheiro.');
  }

  const isImage = ALLOWED_IMAGE_TYPES.has(file.type) || file.type.startsWith('image/');
  const isVideo = ALLOWED_VIDEO_TYPES.has(file.type) || file.type.startsWith('video/');

  if (!isImage && !isVideo) {
    throw new Error('Formato não suportado. Escolha uma fotografia ou um vídeo curto (MP4/WebM).');
  }

  if (isImage && file.size > MAX_IMAGE_BYTES) {
    throw new Error('A fotografia deve ter no máximo 8 MB.');
  }

  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    throw new Error('O vídeo curto deve ter no máximo 25 MB.');
  }

  const extFromName = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || '';
  const ext = extFromName || (isVideo ? 'mp4' : 'jpg');
  const folderPrefix = isVideo ? 'video' : 'photo';
  const path = `${userId}/moments/${folderPrefix}-${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from('kupido-photos')
    .upload(path, file, {
      upsert: false,
      contentType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
    });

  if (error) {
    throw new Error(`Erro ao enviar média: ${translateSupabaseError(error.message)}`);
  }

  const { data } = supabase.storage.from('kupido-photos').getPublicUrl(path);
  if (!data.publicUrl) {
    throw new Error('Não foi possível obter o endereço da publicação.');
  }

  return {
    mediaUrl: data.publicUrl,
    mediaType: isVideo ? 'video' : 'image',
  };
}

export interface CreateMomentInput {
  userId: string;
  kind: MomentKind;
  content: string;
  mood?: string;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | null;
  questionKey?: string | null;
  questionPrompt?: string | null;
  todayKey: string;
}

export async function createMomentPost(input: CreateMomentInput): Promise<void> {
  if (!isUuid(input.userId)) {
    throw new Error('Inicie sessão para publicar um momento.');
  }

  const trimmed = input.content.trim();
  const hasMedia = Boolean(input.mediaUrl && isSafeMediaUrl(input.mediaUrl));
  if (!trimmed && !hasMedia) {
    throw new Error('Escreva um pensamento ou adicione uma foto ou vídeo antes de publicar.');
  }

  const { error } = await supabase.from('moments').insert({
    author_id: input.userId,
    kind: input.kind,
    content: trimmed,
    media_url: hasMedia ? input.mediaUrl : null,
    media_type: hasMedia ? input.mediaType || 'image' : null,
    mood: input.mood?.trim() || '',
    question_key: input.questionKey || null,
    question_prompt: input.questionPrompt || null,
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  if (input.questionKey === input.todayKey) {
    await recordDailyChallengeClaim(input.userId, input.todayKey, 'answer_daily_question').catch(
      () => undefined
    );
  }
  if (hasMedia) {
    await recordDailyChallengeClaim(input.userId, input.todayKey, 'post_media').catch(
      () => undefined
    );
  }
}

export async function deleteMomentPost(userId: string, momentId: string): Promise<void> {
  if (!isUuid(userId) || !isUuid(momentId)) return;

  const { data: targetRow } = await supabase
    .from('moments')
    .select('media_url')
    .eq('id', momentId)
    .eq('author_id', userId)
    .maybeSingle();

  const storagePath = extractOwnMomentStoragePath(
    (targetRow as { media_url?: string | null } | null)?.media_url,
    userId
  );
  if (storagePath) {
    await supabase.storage.from('kupido-photos').remove([storagePath]).catch(() => undefined);
  }

  const { error } = await supabase
    .from('moments')
    .delete()
    .eq('id', momentId)
    .eq('author_id', userId);

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}

export async function toggleMomentReaction(
  userId: string,
  momentId: string,
  reaction: MomentReactionType,
  currentReaction: MomentReactionType | null,
  isOtherAuthorsPost: boolean,
  todayKey: string
): Promise<void> {
  if (!isUuid(userId) || !isUuid(momentId)) return;

  if (currentReaction === reaction) {
    const { error } = await supabase
      .from('moment_reactions')
      .delete()
      .eq('moment_id', momentId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(translateSupabaseError(error.message));
    }
    return;
  }

  const { error } = await supabase.from('moment_reactions').upsert(
    {
      moment_id: momentId,
      user_id: userId,
      reaction,
    },
    { onConflict: 'moment_id,user_id' }
  );

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  if (isOtherAuthorsPost) {
    await recordDailyChallengeClaim(userId, todayKey, 'engage_moment').catch(() => undefined);
  }
}

export async function addMomentComment(
  userId: string,
  momentId: string,
  content: string,
  parentCommentId: string | null,
  isOtherAuthorsPost: boolean,
  todayKey: string
): Promise<void> {
  if (!isUuid(userId) || !isUuid(momentId)) return;
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Escreva um comentário antes de enviar.');
  }

  const { error } = await supabase.from('moment_comments').insert({
    moment_id: momentId,
    author_id: userId,
    parent_comment_id: parentCommentId,
    content: trimmed.slice(0, 500),
  });

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }

  if (isOtherAuthorsPost) {
    await recordDailyChallengeClaim(userId, todayKey, 'engage_moment').catch(() => undefined);
  }
}

export async function deleteMomentComment(userId: string, commentId: string): Promise<void> {
  if (!isUuid(userId) || !isUuid(commentId)) return;
  const { error } = await supabase
    .from('moment_comments')
    .delete()
    .eq('id', commentId)
    .eq('author_id', userId);

  if (error) {
    throw new Error(translateSupabaseError(error.message));
  }
}
