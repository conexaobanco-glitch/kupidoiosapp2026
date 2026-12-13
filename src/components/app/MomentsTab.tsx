import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DAILY_CHALLENGES,
  DailyChallengeId,
  MOMENT_MOODS,
  MOMENT_REACTIONS,
  MomentKind,
  MomentReactionType,
  getDailyQuestionForDate,
} from '../../data/momentsData';
import { supabase } from '../../lib/supabase';
import {
  DailyChallengeStatus,
  MomentCommentItem,
  MomentPost,
  addMomentComment,
  createMomentPost,
  deleteMomentComment,
  deleteMomentPost,
  fetchMomentsFeed,
  recordDailyChallengeClaim,
  toggleMomentReaction,
  uploadMomentMediaFile,
} from '../../services/momentsService';
import { awardKupidoPoints } from '../../services/roomsService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { ProfileAvatar } from './ProfileAvatar';

interface MomentsTabProps {
  userId: string;
  user: RegistrationData;
  matchedIds: Set<string>;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onLikeProfile: (profile: DiscoverProfile) => void;
  onOpenMessages: (partnerId: string) => void;
  onGoToDiscover: () => void;
  onPointsEarned?: () => void;
}

type FeedFilter = 'all' | 'question' | 'media' | 'thoughts';
type AudienceFilter = 'everyone' | 'preferred';

function formatRelativeTime(isoDate: string, nowMs = Date.now()): string {
  const diffMs = nowMs - new Date(isoDate).getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ontem';
  if (days < 7) return `há ${days} dias`;
  return new Date(isoDate).toLocaleDateString('pt-PT', {
    day: '2-digit',
    month: 'short',
  });
}

function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const remainingMs = Math.max(0, new Date(expiresAtIso).getTime() - nowMs);
  const totalMinutes = Math.ceil(remainingMs / 60000);
  if (totalMinutes <= 1) return '< 1 min';
  if (totalMinutes < 60) return `${totalMinutes} min restantes`;
  const hours = Math.ceil(totalMinutes / 60);
  return `${hours} h restantes`;
}

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    video.src = url;
  });
}

export function MomentsTab({
  userId,
  user,
  matchedIds,
  onInspectProfile,
  onLikeProfile,
  onOpenMessages,
  onGoToDiscover,
  onPointsEarned,
}: MomentsTabProps) {
  const { dateKey: todayKey, question: dailyQuestion } = useMemo(
    () => getDailyQuestionForDate(),
    []
  );

  const [moments, setMoments] = useState<MomentPost[]>([]);
  const [challengeStatus, setChallengeStatus] = useState<DailyChallengeStatus>({
    completedIds: [],
    streakDays: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Filters
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [audienceFilter, setAudienceFilter] = useState<AudienceFilter>('everyone');
  const [mobileChallengesExpanded, setMobileChallengesExpanded] = useState(false);

  // Daily question answer composer
  const [questionDraft, setQuestionDraft] = useState('');
  const [showQuestionInput, setShowQuestionInput] = useState(false);
  const [submittingQuestion, setSubmittingQuestion] = useState(false);

  // Moment post composer
  const [postContent, setPostContent] = useState('');
  const [composerFocused, setComposerFocused] = useState(false);
  const [selectedMood, setSelectedMood] = useState<string>(MOMENT_MOODS[0]);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [mediaPreviewType, setMediaPreviewType] = useState<'image' | 'video' | null>(null);
  const [publishingPost, setPublishingPost] = useState(false);

  // Post interactions
  const [openCommentsIds, setOpenCommentsIds] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyTargets, setReplyTargets] = useState<
    Record<string, { commentId: string; authorName: string } | null>
  >({});
  const [sendingCommentFor, setSendingCommentFor] = useState<string | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [brokenMediaIds, setBrokenMediaIds] = useState<Record<string, boolean>>({});

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const postTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const questionTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const feedSectionRef = useRef<HTMLDivElement | null>(null);

  const autoResizeTextarea = useCallback((el: HTMLTextAreaElement | null, maxHeight = 160) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, []);

  useEffect(() => {
    autoResizeTextarea(postTextareaRef.current, 160);
  }, [postContent, autoResizeTextarea]);

  useEffect(() => {
    if (showQuestionInput) {
      autoResizeTextarea(questionTextareaRef.current, 140);
    }
  }, [questionDraft, showQuestionInput, autoResizeTextarea]);

  const loadFeed = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
      }
      try {
        const res = await fetchMomentsFeed(userId, user, todayKey);
        setMoments(res.moments);
        setChallengeStatus(res.challengeStatus);
        setSchemaMissing(Boolean(res.schemaMissing));
        setErrorText(null);
      } catch (err) {
        if (!silent) {
          setErrorText(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os Momentos Kupido.'
          );
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [userId, user, todayKey]
  );

  useEffect(() => {
    void loadFeed(false);

    const channel = supabase
      .channel(`kupido-moments-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'moments' },
        () => {
          void loadFeed(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'moment_reactions' },
        () => {
          void loadFeed(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'moment_comments' },
        () => {
          void loadFeed(true);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, loadFeed]);

  useEffect(() => {
    return () => {
      if (mediaPreviewUrl) {
        URL.revokeObjectURL(mediaPreviewUrl);
      }
    };
  }, [mediaPreviewUrl]);

  useEffect(() => {
    if (!statusFeedback) return;
    const timer = window.setTimeout(() => setStatusFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusFeedback]);

  // Live 24-hour expiration clock + automatic cleanup when any post expires
  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (moments.length === 0) return;

    const currentNow = Date.now();
    const hasExpired = moments.some((m) => new Date(m.expiresAt).getTime() <= currentNow);
    if (hasExpired) {
      setMoments((prev) => prev.filter((m) => new Date(m.expiresAt).getTime() > currentNow));
      void loadFeed(true);
      return;
    }

    const earliestExpiryMs = Math.min(
      ...moments.map((m) => new Date(m.expiresAt).getTime())
    );
    const delayMs = Math.max(1000, Math.min(earliestExpiryMs - currentNow + 500, 60 * 60 * 1000));
    const timer = window.setTimeout(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);
      setMoments((prev) => prev.filter((m) => new Date(m.expiresAt).getTime() > tickNow));
      void loadFeed(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [moments, loadFeed]);

  const activeMoments = useMemo(
    () => moments.filter((m) => new Date(m.expiresAt).getTime() > nowMs),
    [moments, nowMs]
  );

  const myTodayAnswer = useMemo(
    () => activeMoments.find((m) => m.authorId === userId && m.questionKey === todayKey) || null,
    [activeMoments, userId, todayKey]
  );

  const todayQuestionResponsesCount = useMemo(
    () => activeMoments.filter((m) => m.questionKey === todayKey).length,
    [activeMoments, todayKey]
  );

  const matchesGenderPreference = useCallback(
    (profile: DiscoverProfile): boolean => {
      if (profile.id === userId || user.interestedIn === 'Ambos') return true;
      const isMale = profile.rawGender
        ? profile.rawGender === 'Masculino'
        : profile.gender === 'Homem';
      const isFemale = profile.rawGender
        ? profile.rawGender === 'Feminino'
        : profile.gender === 'Mulher';
      if (user.interestedIn === 'Homens') return isMale;
      if (user.interestedIn === 'Mulheres') return isFemale;
      return true;
    },
    [userId, user.interestedIn]
  );

  const filteredMoments = useMemo(() => {
    return activeMoments.filter((m) => {
      if (audienceFilter === 'preferred' && !matchesGenderPreference(m.authorProfile)) {
        return false;
      }
      if (feedFilter === 'question') {
        return m.kind === 'question_answer' || Boolean(m.questionPrompt);
      }
      if (feedFilter === 'media') {
        return Boolean(m.mediaUrl);
      }
      if (feedFilter === 'thoughts') {
        return !m.mediaUrl && m.kind !== 'question_answer';
      }
      return true;
    });
  }, [activeMoments, audienceFilter, feedFilter, matchesGenderPreference]);

  const activeCommunityAuthors = useMemo(() => {
    const seen = new Set<string>();
    const list: DiscoverProfile[] = [];
    for (const m of activeMoments) {
      if (m.authorId === userId || seen.has(m.authorId)) continue;
      if (audienceFilter === 'preferred' && !matchesGenderPreference(m.authorProfile)) continue;
      seen.add(m.authorId);
      list.push(m.authorProfile);
      if (list.length >= 8) break;
    }
    return list;
  }, [activeMoments, userId, audienceFilter, matchesGenderPreference]);

  const clearSelectedMedia = () => {
    if (mediaPreviewUrl) {
      URL.revokeObjectURL(mediaPreviewUrl);
    }
    setMediaFile(null);
    setMediaPreviewUrl(null);
    setMediaPreviewType(null);
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const handleMediaChange = async (
    e: ChangeEvent<HTMLInputElement>,
    expectedType: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorText(null);

    if (expectedType === 'image') {
      if (!file.type.startsWith('image/')) {
        setErrorText('Escolha um ficheiro de imagem válido (JPG, PNG ou WebP).');
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        setErrorText('A fotografia deve ter no máximo 8 MB.');
        return;
      }
    } else {
      if (!file.type.startsWith('video/')) {
        setErrorText('Escolha um vídeo curto válido (MP4, WebM ou MOV).');
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        setErrorText('O vídeo curto deve ter no máximo 25 MB.');
        return;
      }
      const duration = await readVideoDuration(file);
      if (duration > 46) {
        setErrorText('O vídeo deve ser curto (até 45 segundos).');
        return;
      }
    }

    if (mediaPreviewUrl) {
      URL.revokeObjectURL(mediaPreviewUrl);
    }
    setMediaFile(file);
    setMediaPreviewUrl(URL.createObjectURL(file));
    setMediaPreviewType(expectedType);
  };

  const handlePublishDailyQuestion = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = questionDraft.trim();
    if (!trimmed) {
      setErrorText('Escreve a tua resposta à pergunta do dia.');
      return;
    }

    setSubmittingQuestion(true);
    setErrorText(null);
    try {
      await createMomentPost({
        userId,
        kind: 'question_answer',
        content: trimmed,
        mood: 'Pergunta do dia',
        questionKey: todayKey,
        questionPrompt: dailyQuestion.prompt,
        todayKey,
      });
      const ptsRes = await awardKupidoPoints(userId, 'quiz', `daily_q:${todayKey}`);
      if (ptsRes.awardedPoints > 0) {
        onPointsEarned?.();
      }
      setQuestionDraft('');
      setShowQuestionInput(false);
      setStatusFeedback(
        ptsRes.awardedPoints > 0
          ? `Resposta publicada! +${ptsRes.awardedPoints} Kupido Points`
          : 'Resposta à pergunta do dia publicada!'
      );
      await loadFeed(true);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível publicar a tua resposta.'
      );
    } finally {
      setSubmittingQuestion(false);
    }
  };

  const handlePublishMoment = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = postContent.trim();
    if (!trimmed && !mediaFile) {
      setErrorText('Escreve um pensamento ou escolhe uma fotografia/vídeo curto.');
      return;
    }

    setPublishingPost(true);
    setErrorText(null);
    try {
      let mediaUrl: string | null = null;
      let mediaType: 'image' | 'video' | null = null;

      if (mediaFile) {
        const uploaded = await uploadMomentMediaFile(userId, mediaFile);
        mediaUrl = uploaded.mediaUrl;
        mediaType = uploaded.mediaType;
      }

      const kind: MomentKind =
        mediaType === 'video' ? 'video' : mediaType === 'image' ? 'photo' : 'thought';

      await createMomentPost({
        userId,
        kind,
        content: trimmed,
        mood: selectedMood,
        mediaUrl,
        mediaType,
        todayKey,
      });

      const ptsRes = await awardKupidoPoints(userId, 'moment_post', `moment_post:${todayKey}`);
      if (ptsRes.awardedPoints > 0) {
        onPointsEarned?.();
      }

      setPostContent('');
      setComposerFocused(false);
      clearSelectedMedia();
      setStatusFeedback(
        ptsRes.awardedPoints > 0
          ? `Momento partilhado! +${ptsRes.awardedPoints} Kupido Points`
          : 'Momento partilhado com a comunidade!'
      );
      await loadFeed(true);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível publicar o teu momento.'
      );
    } finally {
      setPublishingPost(false);
    }
  };

  const handleReact = async (post: MomentPost, reaction: MomentReactionType) => {
    const isOther = post.authorId !== userId;
    // Optimistic reaction update
    setMoments((prev) =>
      prev.map((item) => {
        if (item.id !== post.id) return item;
        const nextCounts = { ...item.reactions.counts };
        const prevReaction = item.reactions.myReaction;
        if (prevReaction) {
          nextCounts[prevReaction] = Math.max(0, nextCounts[prevReaction] - 1);
        }
        const nextMyReaction = prevReaction === reaction ? null : reaction;
        if (nextMyReaction) {
          nextCounts[nextMyReaction] += 1;
        }
        const total =
          nextCounts.heart + nextCounts.fire + nextCounts.laugh + nextCounts.spark;
        return {
          ...item,
          reactions: { counts: nextCounts, total, myReaction: nextMyReaction },
        };
      })
    );

    try {
      const addingReaction = post.reactions.myReaction !== reaction;
      await toggleMomentReaction(
        userId,
        post.id,
        reaction,
        post.reactions.myReaction,
        isOther,
        todayKey
      );
      if (isOther && addingReaction) {
        void awardKupidoPoints(
          userId,
          'positive_reaction',
          `moment_rx:${post.id}:${userId}`,
          post.authorId
        );
      }
      if (isOther && !challengeStatus.completedIds.includes('engage_moment')) {
        setChallengeStatus((prev) => ({
          ...prev,
          completedIds: [...prev.completedIds, 'engage_moment'],
        }));
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível registar a reação.'
      );
      void loadFeed(true);
    }
  };

  const handleSendComment = async (post: MomentPost, e: FormEvent) => {
    e.preventDefault();
    const draft = (commentDrafts[post.id] || '').trim();
    if (!draft) return;

    const replyTarget = replyTargets[post.id];
    setSendingCommentFor(post.id);
    setErrorText(null);
    try {
      await addMomentComment(
        userId,
        post.id,
        draft,
        replyTarget?.commentId || null,
        post.authorId !== userId,
        todayKey
      );
      setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
      setReplyTargets((prev) => ({ ...prev, [post.id]: null }));
      await loadFeed(true);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível publicar o comentário.'
      );
    } finally {
      setSendingCommentFor(null);
    }
  };

  const handleDeletePost = async (momentId: string) => {
    setConfirmDeletePostId(null);
    try {
      await deleteMomentPost(userId, momentId);
      setMoments((prev) => prev.filter((m) => m.id !== momentId));
      setStatusFeedback('Publicação removida.');
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível apagar a publicação.'
      );
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteMomentComment(userId, commentId);
      await loadFeed(true);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível apagar o comentário.'
      );
    }
  };

  const handleVisitProfileFromMoments = (profile: DiscoverProfile) => {
    if (profile.id !== userId) {
      void recordDailyChallengeClaim(userId, todayKey, 'discover_or_like').catch(
        () => undefined
      );
      if (!challengeStatus.completedIds.includes('discover_or_like')) {
        setChallengeStatus((prev) => ({
          ...prev,
          completedIds: [...prev.completedIds, 'discover_or_like'],
        }));
      }
    }
    onInspectProfile(profile);
  };

  const handleChallengeAction = (challengeId: DailyChallengeId) => {
    if (challengeId === 'answer_daily_question') {
      setShowQuestionInput(true);
      window.setTimeout(() => questionTextareaRef.current?.focus(), 60);
      return;
    }
    if (challengeId === 'post_media') {
      photoInputRef.current?.click();
      return;
    }
    if (challengeId === 'engage_moment') {
      feedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    onGoToDiscover();
  };

  const completedCount = challengeStatus.completedIds.length;
  const totalChallenges = DAILY_CHALLENGES.length;
  const challengeProgressPct = Math.round((completedCount / totalChallenges) * 100);
  const composerExpanded =
    composerFocused || postContent.trim().length > 0 || Boolean(mediaFile);

  const renderChallengesCard = () => (
    <section
      aria-label="Desafios diários"
      className="surface-card rounded-[24px] p-5 flex flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
          Desafios diários
        </h2>
        <div className="text-right shrink-0">
          <span className="font-mono text-mono-md text-kupido-pink tabular-nums">
            {completedCount}/{totalChallenges}
          </span>
          {challengeStatus.streakDays > 0 && (
            <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {challengeStatus.streakDays}{' '}
              {challengeStatus.streakDays === 1 ? 'dia seguido' : 'dias seguidos'}
            </div>
          )}
        </div>
      </div>

      {/* Linear progress bar */}
      <div
        className="w-full h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-kupido-pink transition-all duration-300"
          style={{ width: `${challengeProgressPct}%` }}
        />
      </div>

      <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.08]">
        {DAILY_CHALLENGES.map((challenge) => {
          const done = challengeStatus.completedIds.includes(challenge.id);
          return (
            <div
              key={challenge.id}
              className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    done
                      ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container/30 text-light-tertiary dark:text-dark-tertiary'
                      : 'bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-pink'
                  }`}
                >
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    {done ? 'check_circle' : challenge.icon}
                  </span>
                </div>
                <div className="min-w-0">
                  <div
                    className={`font-label text-label-md truncate ${
                      done
                        ? 'line-through text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {challenge.title}
                  </div>
                </div>
              </div>

              {done ? (
                <span className="font-label text-label-sm text-light-tertiary dark:text-dark-tertiary shrink-0 whitespace-nowrap">
                  Concluído
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleChallengeAction(challenge.id)}
                  className="px-3 py-1.5 min-h-[36px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-kupido-pink hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {challenge.actionLabel}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 gap-4 lg:gap-7 lg:items-start w-full">
      {/* Main Social Feed Column */}
      <div className="flex-1 flex flex-col lg:col-span-7 gap-3 sm:gap-4 max-w-2xl mx-auto lg:max-w-none w-full">
        {schemaMissing && (
          <div
            role="alert"
            className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container p-4 font-body text-body-sm"
          >
            Para guardar publicações, reações, comentários e desafios dos Momentos Kupido, execute o script SQL atualizado no Supabase SQL Editor.
          </div>
        )}

        {errorText && (
          <div
            role="alert"
            className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-3 flex items-center justify-between gap-3 font-body text-body-sm"
          >
            <span>{errorText}</span>
            <button
              type="button"
              onClick={() => setErrorText(null)}
              aria-label="Fechar erro"
              className="shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {statusFeedback && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink px-4 py-2.5 flex items-center justify-between gap-3 shadow-xs font-body text-body-sm"
          >
            <span>{statusFeedback}</span>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              aria-label="Fechar aviso"
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        )}

        {/* 1. Pergunta do Dia Spotlight */}
        <section
          aria-label="Pergunta do dia"
          className="surface-card-lg rounded-[22px] sm:rounded-[26px] p-4 sm:p-5 flex flex-col gap-3 relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-48 h-48 rounded-full bg-kupido-pink/12 blur-3xl"
          />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center gap-2 font-label text-[11.5px] text-kupido-pink">
                <span>Pergunta do dia</span>
                <span aria-hidden="true">·</span>
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {todayQuestionResponsesCount}{' '}
                  {todayQuestionResponsesCount === 1 ? 'resposta' : 'respostas'}
                </span>
              </div>
              <h1 className="font-headline text-[18px] sm:text-[22px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface text-balance leading-snug">
                {dailyQuestion.prompt}
              </h1>
            </div>

            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-kupido-pink/12 text-kupido-pink flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                auto_awesome
              </span>
            </div>
          </div>

          {myTodayAnswer && !showQuestionInput ? (
            <div className="relative z-10 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.06] p-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[11.5px] text-light-tertiary dark:text-dark-tertiary inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    check_circle
                  </span>
                  A tua resposta de hoje
                </span>
                <button
                  type="button"
                  onClick={() => setShowQuestionInput(true)}
                  className="font-label text-[11.5px] text-kupido-pink hover:underline cursor-pointer"
                >
                  Partilhar outra
                </button>
              </div>
              <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap break-words">
                {myTodayAnswer.content}
              </p>
            </div>
          ) : showQuestionInput ? (
            <form
              onSubmit={(e) => void handlePublishDailyQuestion(e)}
              className="relative z-10 flex flex-col gap-2"
            >
              <textarea
                ref={questionTextareaRef}
                rows={2}
                maxLength={600}
                value={questionDraft}
                onChange={(e) => setQuestionDraft(e.target.value)}
                placeholder="Escreve a tua resposta para a comunidade..."
                className="w-full resize-none overflow-hidden no-scrollbar rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 min-h-[64px] font-body text-[14.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none leading-relaxed break-words"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowQuestionInput(false)}
                  className="px-4 py-2 min-h-[38px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingQuestion}
                  className="px-4 py-2 min-h-[38px] rounded-full bg-kupido-pink text-white font-label text-label-sm hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  {submittingQuestion ? 'A publicar...' : 'Publicar'}
                </button>
              </div>
            </form>
          ) : (
            <div className="relative z-10 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowQuestionInput(true);
                  window.setTimeout(() => questionTextareaRef.current?.focus(), 40);
                }}
                className="px-4 py-2 min-h-[40px] rounded-full bg-kupido-pink text-white font-label text-[12.5px] shadow-sm hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  edit_note
                </span>
                <span>Responder</span>
              </button>
              <button
                type="button"
                onClick={() => setFeedFilter('question')}
                className="px-3.5 py-2 min-h-[40px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-[12.5px] hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap cursor-pointer"
              >
                Ver respostas
              </button>
            </div>
          )}
        </section>

        {/* Mobile Compact Daily Challenges Drawer Trigger */}
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setMobileChallengesExpanded((v) => !v)}
            className="w-full surface-card rounded-2xl px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-kupido-pink/12 text-kupido-pink flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  emoji_events
                </span>
              </div>
              <div className="min-w-0 flex items-center gap-2 flex-wrap">
                <span className="font-headline text-[13.5px] font-bold text-light-on-surface dark:text-dark-on-surface">
                  Desafios diários
                </span>
                <span className="font-mono text-[12px] text-kupido-pink tabular-nums">
                  {completedCount}/{totalChallenges}
                </span>
              </div>
            </div>
            <span
              className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              {mobileChallengesExpanded ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {mobileChallengesExpanded && <div className="mt-2">{renderChallengesCard()}</div>}
        </div>

        {/* 2. Moment Composer (Compact idle height, auto-growing input, zero scrollbars) */}
        <form
          onSubmit={(e) => void handlePublishMoment(e)}
          className="surface-card rounded-[22px] sm:rounded-[24px] p-3.5 sm:p-4 flex flex-col gap-2.5"
        >
          <div className="flex items-start gap-2.5">
            <ProfileAvatar
              src={user.profilePhoto}
              name={user.displayName || user.fullName || 'K'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0 mt-0.5"
            />
            <textarea
              ref={postTextareaRef}
              rows={1}
              maxLength={600}
              value={postContent}
              onFocus={() => setComposerFocused(true)}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Partilha um momento, foto ou ideia..."
              className="flex-1 min-w-0 resize-none overflow-hidden no-scrollbar rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 min-h-[42px] font-body text-[14.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none leading-snug break-words"
            />
          </div>

          {/* Mood selector (shown cleanly wrapped when composer is active) */}
          {composerExpanded && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {MOMENT_MOODS.map((mood) => {
                const active = selectedMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => setSelectedMood(mood)}
                    className={`px-3 py-1 min-h-[32px] rounded-full font-label text-[11.5px] whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                        : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                    }`}
                  >
                    {mood}
                  </button>
                );
              })}
            </div>
          )}

          {/* Media Preview */}
          {mediaPreviewUrl && (
            <div className="relative rounded-2xl overflow-hidden bg-black/5 dark:bg-black/30">
              {mediaPreviewType === 'video' ? (
                <video
                  src={mediaPreviewUrl}
                  controls
                  playsInline
                  className="w-full max-h-[320px] rounded-2xl bg-black"
                />
              ) : (
                <img
                  src={mediaPreviewUrl}
                  alt="Pré-visualização da foto selecionada"
                  className="w-full max-h-[320px] object-cover rounded-2xl"
                />
              )}
              <button
                type="button"
                onClick={clearSelectedMedia}
                aria-label="Remover ficheiro selecionado"
                className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-black/60 text-white backdrop-blur-md flex items-center justify-center hover:bg-black/80 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )}

          {/* Hidden File Inputs */}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => void handleMediaChange(e, 'image')}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            onChange={(e) => void handleMediaChange(e, 'video')}
            className="hidden"
          />

          <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                aria-label="Adicionar fotografia"
                className="px-3 py-1.5 min-h-[38px] rounded-full bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface font-label text-[12.5px] inline-flex items-center gap-1.5 hover:bg-light-surface-container dark:hover:bg-white/[0.12] whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-kupido-pink" aria-hidden="true">
                  add_photo_alternate
                </span>
                <span>Foto</span>
              </button>

              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                aria-label="Adicionar vídeo curto"
                className="px-3 py-1.5 min-h-[38px] rounded-full bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface font-label text-[12.5px] inline-flex items-center gap-1.5 hover:bg-light-surface-container dark:hover:bg-white/[0.12] whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-kupido-pink" aria-hidden="true">
                  videocam
                </span>
                <span>Vídeo</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={publishingPost}
              className="px-4 py-1.5 min-h-[38px] rounded-full bg-kupido-pink text-white font-label text-[13px] shadow-xs hover:brightness-95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {publishingPost ? 'A publicar...' : 'Publicar'}
            </button>
          </div>
        </form>

        {/* 3. Feed Filter Toolbar */}
        <div ref={feedSectionRef} className="flex flex-col gap-2">
          <div
            role="tablist"
            aria-label="Filtrar momentos"
            className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]"
          >
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'question', label: 'Pergunta' },
                { id: 'media', label: 'Média' },
                { id: 'thoughts', label: 'Ideias' },
              ] as const
            ).map((tab) => {
              const active = feedFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFeedFilter(tab.id)}
                  className={`py-2 px-1.5 min-h-[36px] rounded-xl font-label text-[12px] font-semibold text-center whitespace-nowrap truncate transition-all cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#2A2633] text-kupido-ink dark:text-white shadow-xs'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {filteredMoments.length}{' '}
              {filteredMoments.length === 1 ? 'momento' : 'momentos'} · duram 24h
            </span>

            <button
              type="button"
              onClick={() =>
                setAudienceFilter((prev) => (prev === 'everyone' ? 'preferred' : 'everyone'))
              }
              className={`px-3 py-1.5 min-h-[32px] rounded-full font-label text-[11.5px] whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                audienceFilter === 'preferred'
                  ? 'bg-kupido-pink/12 text-kupido-pink font-semibold'
                  : 'bg-black/[0.045] dark:bg-white/[0.07] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                group
              </span>
              <span>
                {audienceFilter === 'preferred'
                  ? `Só ${user.interestedIn.toLowerCase()}`
                  : 'Comunidade inteira'}
              </span>
            </button>
          </div>
        </div>

        {/* 4. Social Moments Feed */}
        {isLoading ? (
          <div className="surface-card rounded-[24px] p-10 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[28px] text-kupido-pink animate-spin" aria-hidden="true">
              progress_activity
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              A carregar os momentos de hoje...
            </p>
          </div>
        ) : filteredMoments.length === 0 ? (
          <div className="surface-card rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-pink flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                photo_library
              </span>
            </div>
            <h2 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Ainda sem publicações aqui
            </h2>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filteredMoments.map((post) => {
              const isOwnPost = post.authorId === userId;
              const isMatched = matchedIds.has(post.authorId);
              const commentsOpen = Boolean(openCommentsIds[post.id]);
              const topLevelComments = post.comments.filter((c) => !c.parentCommentId);
              const repliesByParent = new Map<string, MomentCommentItem[]>();
              post.comments.forEach((c) => {
                if (!c.parentCommentId) return;
                const arr = repliesByParent.get(c.parentCommentId) || [];
                arr.push(c);
                repliesByParent.set(c.parentCommentId, arr);
              });
              const activeReply = replyTargets[post.id] || null;
              const authorFirstName = post.authorProfile.name.split(' ')[0];

              return (
                <article
                  key={post.id}
                  className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col gap-3.5"
                >
                  {/* Author Header + Discover Actions */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleVisitProfileFromMoments(post.authorProfile)}
                      className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                    >
                      <ProfileAvatar
                        src={post.authorProfile.photoUrl}
                        name={post.authorProfile.name}
                        className="w-11 h-11 rounded-full shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-headline text-[15.5px] font-bold text-light-on-surface dark:text-dark-on-surface group-hover:text-kupido-pink transition-colors truncate">
                            {post.authorProfile.name}
                            {post.authorProfile.age > 0 ? `, ${post.authorProfile.age}` : ''}
                          </span>
                        </div>
                        <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1.5 flex-wrap">
                          <span>{post.authorProfile.city}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(post.createdAt, nowMs)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatRemainingTime(post.expiresAt, nowMs)}</span>
                          {post.mood && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-kupido-pink font-medium">{post.mood}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isOwnPost ? (
                        confirmDeletePostId === post.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePostId(null)}
                              className="px-3 py-1.5 min-h-[36px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] font-label text-[12px] text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePost(post.id)}
                              className="px-3 py-1.5 min-h-[36px] rounded-full bg-light-error text-white font-label text-[12px] cursor-pointer"
                            >
                              Apagar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePostId(post.id)}
                            aria-label="Apagar publicação"
                            className="w-10 h-10 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                              delete_outline
                            </span>
                          </button>
                        )
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleVisitProfileFromMoments(post.authorProfile)}
                            className="px-3 py-1.5 min-h-[38px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-white/[0.14] whitespace-nowrap cursor-pointer"
                          >
                            Ver perfil
                          </button>
                          {isMatched ? (
                            <button
                              type="button"
                              onClick={() => onOpenMessages(post.authorId)}
                              aria-label={`Conversar com ${authorFirstName}`}
                              className="w-10 h-10 rounded-full bg-kupido-pink text-white flex items-center justify-center hover:brightness-95 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                chat_bubble
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                void recordDailyChallengeClaim(
                                  userId,
                                  todayKey,
                                  'discover_or_like'
                                ).catch(() => undefined);
                                onLikeProfile(post.authorProfile);
                              }}
                              aria-label={`Gostar do perfil de ${authorFirstName}`}
                              className="w-10 h-10 rounded-full bg-kupido-pink/12 text-kupido-pink flex items-center justify-center hover:bg-kupido-pink hover:text-white transition-colors cursor-pointer"
                            >
                              <span
                                className="material-symbols-outlined material-symbols-filled text-[19px]"
                                aria-hidden="true"
                              >
                                favorite
                              </span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Question Context (if answering Pergunta do dia) */}
                  {post.questionPrompt && (
                    <div className="rounded-2xl bg-light-surface-container-low dark:bg-white/[0.05] px-3.5 py-2.5 flex items-center gap-2">
                      <span
                        className="material-symbols-outlined text-[17px] text-kupido-pink shrink-0"
                        aria-hidden="true"
                      >
                        quiz
                      </span>
                      <span className="font-body text-body-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {post.questionPrompt}
                      </span>
                    </div>
                  )}

                  {/* Text Content */}
                  {post.content && (
                    <p className="font-body text-[15px] text-light-on-surface dark:text-dark-on-surface leading-relaxed whitespace-pre-wrap break-words">
                      {post.content}
                    </p>
                  )}

                  {/* Photo or Short Video */}
                  {post.mediaUrl && !brokenMediaIds[post.id] && (
                    <div className="rounded-2xl overflow-hidden bg-light-surface-container-low dark:bg-[#121016]">
                      {post.mediaType === 'video' ? (
                        <video
                          src={post.mediaUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-[440px] bg-black"
                        />
                      ) : (
                        <img
                          src={post.mediaUrl}
                          alt={`Momento partilhado por ${post.authorProfile.name}`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenMediaIds((prev) => ({ ...prev, [post.id]: true }))
                          }
                          className="w-full max-h-[460px] object-cover"
                        />
                      )}
                    </div>
                  )}

                  {/* Reactions & Comment Toggle */}
                  <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.08] flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {MOMENT_REACTIONS.map((meta) => {
                        const count = post.reactions.counts[meta.type] || 0;
                        const active = post.reactions.myReaction === meta.type;
                        return (
                          <button
                            key={meta.type}
                            type="button"
                            aria-pressed={active}
                            aria-label={`${meta.label} (${count})`}
                            onClick={() => void handleReact(post, meta.type)}
                            className={`px-2.5 py-1.5 min-h-[38px] rounded-full inline-flex items-center gap-1.5 font-label text-[12.5px] tabular-nums transition-all active:scale-95 cursor-pointer ${
                              active
                                ? 'bg-kupido-pink/12 text-kupido-pink ring-1 ring-kupido-pink/35 font-bold'
                                : 'bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                            }`}
                          >
                            <span aria-hidden="true">{meta.emoji}</span>
                            {count > 0 && <span>{count}</span>}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsIds((prev) => ({
                          ...prev,
                          [post.id]: !prev[post.id],
                        }))
                      }
                      className="px-3 py-1.5 min-h-[38px] rounded-full bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm inline-flex items-center gap-1.5 hover:bg-light-surface-container dark:hover:bg-white/[0.12] whitespace-nowrap cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        chat_bubble_outline
                      </span>
                      <span className="tabular-nums">
                        {post.comments.length}{' '}
                        {post.comments.length === 1 ? 'comentário' : 'comentários'}
                      </span>
                    </button>
                  </div>

                  {/* Comments & Replies Section */}
                  {commentsOpen && (
                    <div className="pt-3 border-t border-black/[0.05] dark:border-white/[0.08] flex flex-col gap-3">
                      {topLevelComments.length === 0 ? (
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Ainda sem comentários. Deixa a primeira resposta!
                        </p>
                      ) : (
                        <div className="flex flex-col gap-3">
                          {topLevelComments.map((comment) => {
                            const childReplies = repliesByParent.get(comment.id) || [];
                            const commentFirstName = comment.authorName.split(' ')[0];
                            return (
                              <div key={comment.id} className="flex flex-col gap-2">
                                <div className="flex items-start gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (comment.authorProfile) {
                                        handleVisitProfileFromMoments(comment.authorProfile);
                                      }
                                    }}
                                    className="shrink-0 cursor-pointer"
                                    aria-label={`Ver perfil de ${comment.authorName}`}
                                  >
                                    <ProfileAvatar
                                      src={comment.authorPhotoUrl}
                                      name={comment.authorName}
                                      className="w-8 h-8 rounded-full"
                                      textClassName="text-[12px]"
                                    />
                                  </button>
                                  <div className="flex-1 min-w-0 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.06] px-3.5 py-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (comment.authorProfile) {
                                            handleVisitProfileFromMoments(comment.authorProfile);
                                          }
                                        }}
                                        className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:text-kupido-pink truncate cursor-pointer"
                                      >
                                        {comment.authorName}
                                      </button>
                                      <span className="font-body text-[11px] text-light-outline dark:text-dark-outline shrink-0">
                                        {formatRelativeTime(comment.createdAt)}
                                      </span>
                                    </div>
                                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface mt-0.5 whitespace-pre-wrap break-words">
                                      {comment.content}
                                    </p>
                                    <div className="flex items-center gap-3 mt-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setReplyTargets((prev) => ({
                                            ...prev,
                                            [post.id]: {
                                              commentId: comment.id,
                                              authorName: commentFirstName,
                                            },
                                          }))
                                        }
                                        className="font-label text-[11.5px] text-kupido-pink hover:underline cursor-pointer"
                                      >
                                        Responder
                                      </button>
                                      {comment.authorId === userId && (
                                        <button
                                          type="button"
                                          onClick={() => void handleDeleteComment(comment.id)}
                                          className="font-label text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error cursor-pointer"
                                        >
                                          Apagar
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Nested Replies */}
                                {childReplies.length > 0 && (
                                  <div className="pl-8 flex flex-col gap-2">
                                    {childReplies.map((reply) => (
                                      <div key={reply.id} className="flex items-start gap-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (reply.authorProfile) {
                                              handleVisitProfileFromMoments(reply.authorProfile);
                                            }
                                          }}
                                          className="shrink-0 cursor-pointer"
                                        >
                                          <ProfileAvatar
                                            src={reply.authorPhotoUrl}
                                            name={reply.authorName}
                                            className="w-7 h-7 rounded-full"
                                            textClassName="text-[11px]"
                                          />
                                        </button>
                                        <div className="flex-1 min-w-0 rounded-2xl bg-light-surface-container-low/75 dark:bg-white/[0.045] px-3 py-2">
                                          <div className="flex items-center justify-between gap-2">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (reply.authorProfile) {
                                                  handleVisitProfileFromMoments(reply.authorProfile);
                                                }
                                              }}
                                              className="font-label text-[11.5px] text-light-on-surface dark:text-dark-on-surface hover:text-kupido-pink truncate cursor-pointer"
                                            >
                                              {reply.authorName}
                                            </button>
                                            <span className="font-body text-[10.5px] text-light-outline dark:text-dark-outline shrink-0">
                                              {formatRelativeTime(reply.createdAt)}
                                            </span>
                                          </div>
                                          <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface mt-0.5 whitespace-pre-wrap break-words">
                                            {reply.content}
                                          </p>
                                          {reply.authorId === userId && (
                                            <button
                                              type="button"
                                              onClick={() => void handleDeleteComment(reply.id)}
                                              className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error mt-1 cursor-pointer"
                                            >
                                              Apagar
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {activeReply && (
                        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-kupido-pink/10 text-kupido-pink font-label text-label-sm">
                          <span>A responder a {activeReply.authorName}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setReplyTargets((prev) => ({ ...prev, [post.id]: null }))
                            }
                            className="hover:underline cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}

                      <form
                        onSubmit={(e) => void handleSendComment(post, e)}
                        className="flex items-end gap-2"
                      >
                        <textarea
                          rows={1}
                          maxLength={500}
                          value={commentDrafts[post.id] || ''}
                          onChange={(e) => {
                            autoResizeTextarea(e.currentTarget, 120);
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [post.id]: e.target.value,
                            }));
                          }}
                          placeholder={
                            activeReply
                              ? `Responder a ${activeReply.authorName}...`
                              : 'Escrever um comentário...'
                          }
                          className="flex-1 resize-none overflow-hidden no-scrollbar rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] px-3.5 py-2.5 min-h-[42px] font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none break-words"
                        />
                        <button
                          type="submit"
                          disabled={
                            sendingCommentFor === post.id ||
                            !(commentDrafts[post.id] || '').trim()
                          }
                          aria-label="Enviar comentário"
                          className="w-10 h-10 rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink flex items-center justify-center shrink-0 hover:opacity-90 disabled:opacity-45 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            arrow_upward
                          </span>
                        </button>
                      </form>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Right Sidebar: Desafios Diários + Pessoas nos Momentos */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col gap-4 sticky top-22">
        {renderChallengesCard()}

        <section
          aria-label="Pessoas ativas nos momentos"
          className="surface-card rounded-[24px] p-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Pessoas nos Momentos
            </h2>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Toque para visitar
            </span>
          </div>

          {activeCommunityAuthors.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-1">
              Quando outras pessoas publicarem momentos, os perfis vão aparecer aqui para poderes interagir.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.08]">
              {activeCommunityAuthors.slice(0, 5).map((author) => (
                <button
                  key={author.id}
                  type="button"
                  onClick={() => handleVisitProfileFromMoments(author)}
                  className="py-2.5 flex items-center gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-white/[0.05] rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <ProfileAvatar
                    src={author.photoUrl}
                    name={author.name}
                    className="w-10 h-10 rounded-full shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {author.name}
                      {author.age > 0 ? `, ${author.age}` : ''}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {author.city} · {author.profession}
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
