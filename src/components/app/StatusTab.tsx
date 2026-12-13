import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getTodayDateKey } from '../../data/momentsData';
import {
  STATUS_AVAILABILITIES,
  STATUS_MOODS,
  STATUS_REACTIONS,
  StatusChallengeItem,
  StatusReactionType,
  getDailyStatusChallenges,
  getMoodById,
  getReplySuggestionsForStatus,
} from '../../data/statusData';
import { supabase } from '../../lib/supabase';
import { awardKupidoPoints } from '../../services/roomsService';
import {
  KupidoStatusPost,
  MAX_STATUS_VOICE_SECONDS,
  StatusVisibility,
  computeStatusCompatibility,
  createUserStatus,
  deleteUserStatus,
  fetchActiveStatuses,
  revealStatusReplyIdentity,
  sendStatusReply,
  toggleStatusReaction,
} from '../../services/statusService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { ChatEmojiPanel } from './ChatEmojiPicker';
import { ProfileAvatar } from './ProfileAvatar';

type StatusFeedFilter = 'all' | 'match' | 'interests' | 'voice' | 'secret';

interface StatusTabProps {
  userId: string;
  user: RegistrationData;
  knownProfiles: DiscoverProfile[];
  matchedIds: Set<string>;
  focusedStatusId?: string | null;
  onClearFocusedStatus?: () => void;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onStartConversation: (
    author: DiscoverProfile,
    status: KupidoStatusPost,
    messageText: string,
    isAnonymous: boolean
  ) => Promise<{ ok: boolean; openedMessages?: boolean; message?: string }>;
  onOpenMessages: (partnerId?: string) => void;
  onPointsEarned?: () => void;
  onStatusesLoaded?: (statuses: KupidoStatusPost[]) => void;
}

function formatRelativeTimePt(iso: string, nowMs: number): string {
  const diffMin = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Agora mesmo';
  if (diffMin === 1) return 'Há 1 minuto';
  if (diffMin < 60) return `Há ${diffMin} minutos`;
  const hours = Math.floor(diffMin / 60);
  return hours === 1 ? 'Há 1 hora' : `Há ${hours} horas`;
}

function formatRemaining24h(expiresIso: string, nowMs: number): string {
  const remainingMs = Math.max(0, new Date(expiresIso).getTime() - nowMs);
  const totalMin = Math.floor(remainingMs / 60000);
  if (totalMin < 60) return `${Math.max(1, totalMin)}m restantes`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h}h ${m}m restantes` : `${h}h restantes`;
}

function formatAudioSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function detectSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return 'audio/webm';
}

function VoiceNotePlayer({
  src,
  durationSec,
}: {
  src: string;
  durationSec: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState(Math.max(1, durationSec));

  useEffect(() => {
    setTotalSec(Math.max(1, durationSec));
  }, [durationSec]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentSec(audio.currentTime || 0);
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalSec(Math.round(audio.duration));
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentSec(0);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      void audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const progressPct = totalSec > 0 ? Math.min(100, Math.round((currentSec / totalSec) * 100)) : 0;

  return (
    <div className="rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2.5 flex items-center gap-3">
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pausar status de voz' : 'Ouvir status de voz'}
        className="w-10 h-10 rounded-full bg-kupido-pink text-white flex items-center justify-center shrink-0 hover:brightness-95 active:scale-95 transition-all cursor-pointer"
      >
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          {isPlaying ? 'pause' : 'play_arrow'}
        </span>
      </button>

      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 text-[11.5px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span className="inline-flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px] text-kupido-pink" aria-hidden="true">
              graphic_eq
            </span>
            Status de voz
          </span>
          <span className="tabular-nums">
            {formatAudioSeconds(isPlaying ? currentSec : 0)} / {formatAudioSeconds(totalSec)}
          </span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
          <div
            className="h-full rounded-full bg-kupido-pink transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function StatusTab({
  userId,
  user,
  knownProfiles,
  matchedIds,
  focusedStatusId,
  onClearFocusedStatus,
  onInspectProfile,
  onStartConversation,
  onOpenMessages,
  onPointsEarned,
  onStatusesLoaded,
}: StatusTabProps) {
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const dailyChallenges = useMemo(() => getDailyStatusChallenges(todayKey), [todayKey]);

  const [statuses, setStatuses] = useState<KupidoStatusPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFeedFilter>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedMoodId, setSelectedMoodId] = useState<string>('feliz');
  const [selectedAvailability, setSelectedAvailability] = useState<string>(
    STATUS_AVAILABILITIES[1].label
  );
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<StatusVisibility>('public');
  const [secretViewerIds, setSecretViewerIds] = useState<string[]>([]);
  const [secretSearch, setSecretSearch] = useState('');
  const [activeChallenge, setActiveChallenge] = useState<StatusChallengeItem | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  // Voice recording state (up to 30s)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceMimeType, setVoiceMimeType] = useState<string>('audio/webm');
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [voiceDurationSec, setVoiceDurationSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingSecRef = useRef(0);

  // Per-card interaction state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [anonymousReplyByStatus, setAnonymousReplyByStatus] = useState<Record<string, boolean>>({});
  const [emojiPickerStatusId, setEmojiPickerStatusId] = useState<string | null>(null);
  const [sendingReplyFor, setSendingReplyFor] = useState<string | null>(null);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const knownProfilesById = useMemo(() => {
    const map: Record<string, DiscoverProfile> = {};
    knownProfiles.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [knownProfiles]);

  const userRef = useRef(user);
  userRef.current = user;
  const knownProfilesByIdRef = useRef(knownProfilesById);
  knownProfilesByIdRef.current = knownProfilesById;
  const onStatusesLoadedRef = useRef(onStatusesLoaded);
  onStatusesLoadedRef.current = onStatusesLoaded;
  const hasLoadedOnceRef = useRef(false);
  const fetchSeqRef = useRef(0);

  const loadStatuses = useCallback(
    async (silent = false) => {
      const seq = ++fetchSeqRef.current;
      if (!silent && !hasLoadedOnceRef.current) {
        setIsLoading(true);
      }
      try {
        const res = await fetchActiveStatuses(
          userId,
          userRef.current,
          knownProfilesByIdRef.current
        );
        if (seq !== fetchSeqRef.current) return;
        hasLoadedOnceRef.current = true;
        setStatuses(res.statuses);
        setSchemaMissing(Boolean(res.schemaMissing));
        setErrorText(null);
        onStatusesLoadedRef.current?.(res.statuses);
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        if (!silent) {
          setErrorText(
            err instanceof Error ? err.message : 'Não foi possível carregar os Status.'
          );
        }
      } finally {
        if (seq === fetchSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [userId]
  );

  useEffect(() => {
    hasLoadedOnceRef.current = false;
    void loadStatuses(false);

    const channel = supabase
      .channel(`kupido-status-feed-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_statuses' }, () => {
        void loadStatuses(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'status_reactions' }, () => {
        void loadStatuses(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'status_replies' }, () => {
        void loadStatuses(true);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, loadStatuses]);

  // 24h expiry clock tick
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = Date.now();
      setNowMs(next);
      setStatuses((prev) => prev.filter((s) => new Date(s.expiresAt).getTime() > next));
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Scroll to focused status when coming from Discover Status Strip
  useEffect(() => {
    if (!focusedStatusId) return;
    const el = document.getElementById(`status-card-${focusedStatusId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onClearFocusedStatus?.();
    }
  }, [focusedStatusId, statuses.length, onClearFocusedStatus]);

  const stopRecordingResources = useCallback(() => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopRecordingResources();
      if (voicePreviewUrl) URL.revokeObjectURL(voicePreviewUrl);
    };
  }, [stopRecordingResources, voicePreviewUrl]);

  const clearRecordedVoice = () => {
    if (voicePreviewUrl) URL.revokeObjectURL(voicePreviewUrl);
    setVoiceBlob(null);
    setVoicePreviewUrl(null);
    setVoiceDurationSec(0);
    setVoiceError(null);
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    stopRecordingResources();
  };

  const startVoiceRecording = async () => {
    setVoiceError(null);
    clearRecordedVoice();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVoiceError('O teu navegador não suporta gravação de áudio.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setVoiceError('Gravação de áudio não disponível neste dispositivo.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = detectSupportedAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      voiceChunksRef.current = [];
      recordingSecRef.current = 0;
      setRecordingSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType;
        const blob = new Blob(voiceChunksRef.current, { type: finalMime });
        const dur = Math.max(1, Math.min(MAX_STATUS_VOICE_SECONDS, recordingSecRef.current));
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          setVoiceBlob(blob);
          setVoiceMimeType(finalMime);
          setVoicePreviewUrl(url);
          setVoiceDurationSec(dur);
        }
        stopRecordingResources();
        setIsRecording(false);
      };

      recorder.start(250);
      setIsRecording(true);

      recordingTimerRef.current = window.setInterval(() => {
        recordingSecRef.current += 1;
        setRecordingSec(recordingSecRef.current);
        if (recordingSecRef.current >= MAX_STATUS_VOICE_SECONDS) {
          stopVoiceRecording();
        }
      }, 1000);
    } catch {
      stopRecordingResources();
      setIsRecording(false);
      setVoiceError(
        'Não foi possível aceder ao microfone. Verifica a permissão de áudio no navegador.'
      );
    }
  };

  const myLatestStatus = useMemo(
    () => statuses.find((s) => s.authorId === userId) || null,
    [statuses, userId]
  );

  const compatByStatusId = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeStatusCompatibility>> = {};
    statuses.forEach((s) => {
      if (s.authorId !== userId) {
        map[s.id] = computeStatusCompatibility(
          user,
          s,
          myLatestStatus?.availability || null,
          myLatestStatus?.moodId || null
        );
      }
    });
    return map;
  }, [statuses, user, userId, myLatestStatus]);

  const myInterestSet = useMemo(
    () => new Set(user.interests.map((i) => i.toLowerCase())),
    [user.interests]
  );

  const filteredStatuses = useMemo(() => {
    let list = statuses.filter((s) => new Date(s.expiresAt).getTime() > nowMs);

    if (filter === 'voice') {
      list = list.filter((s) => Boolean(s.voiceUrl));
    } else if (filter === 'secret') {
      list = list.filter((s) => s.visibility === 'secret');
    } else if (filter === 'interests') {
      list = list.filter(
        (s) =>
          s.authorId !== userId &&
          s.authorProfile.interests.some((i) => myInterestSet.has(i.toLowerCase()))
      );
    } else if (filter === 'match') {
      list = list
        .filter((s) => s.authorId !== userId)
        .sort(
          (a, b) => (compatByStatusId[b.id]?.score || 0) - (compatByStatusId[a.id]?.score || 0)
        );
    }

    return list;
  }, [statuses, nowMs, filter, userId, myInterestSet, compatByStatusId]);

  const topCompatStatuses = useMemo(() => {
    return statuses
      .filter((s) => s.authorId !== userId && new Date(s.expiresAt).getTime() > nowMs)
      .map((s) => ({ status: s, compat: compatByStatusId[s.id] }))
      .filter((item) => item.compat && item.compat.score >= 72)
      .sort((a, b) => (b.compat?.score || 0) - (a.compat?.score || 0))
      .slice(0, 4);
  }, [statuses, userId, nowMs, compatByStatusId]);

  const filteredSecretCandidates = useMemo(() => {
    const q = secretSearch.trim().toLowerCase();
    return knownProfiles
      .filter((p) => p.id !== userId)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q))
      .slice(0, 14);
  }, [knownProfiles, userId, secretSearch]);

  const handleAcceptChallenge = (challenge: StatusChallengeItem) => {
    setActiveChallenge(challenge);
    setSelectedMoodId(challenge.suggestedMoodId);
    setSelectedAvailability(challenge.suggestedAvailability);
    setComposerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePublishStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPublishing || isRecording) return;

    if (visibility === 'secret' && secretViewerIds.length === 0) {
      setErrorText('Seleciona pelo menos uma pessoa para o teu Status Secreto.');
      return;
    }

    setIsPublishing(true);
    setErrorText(null);
    try {
      await createUserStatus(userId, {
        moodId: selectedMoodId,
        availability: selectedAvailability,
        content,
        voiceBlob,
        voiceMimeType,
        voiceDurationSec,
        visibility,
        allowedViewerIds: secretViewerIds,
        challengeId: activeChallenge?.id || null,
        challengePrompt: activeChallenge?.prompt || null,
      });

      if (activeChallenge) {
        await awardKupidoPoints(
          userId,
          'moment_post',
          `status-challenge:${todayKey}:${activeChallenge.id}`
        ).catch(() => undefined);
        onPointsEarned?.();
      } else {
        await awardKupidoPoints(userId, 'moment_post', `status-daily:${todayKey}`).catch(
          () => undefined
        );
        onPointsEarned?.();
      }

      setContent('');
      clearRecordedVoice();
      setActiveChallenge(null);
      setVisibility('public');
      setSecretViewerIds([]);
      setComposerOpen(false);
      setFeedback('Status publicado! Ficará ativo durante 24 horas.');
      await loadStatuses(true);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível publicar o teu Status.'
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDeleteStatus = async (status: KupidoStatusPost) => {
    setBusyActionId(status.id);
    try {
      await deleteUserStatus(userId, status, schemaMissing);
      setStatuses((prev) => prev.filter((s) => s.id !== status.id));
      setFeedback('Status removido.');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Não foi possível remover o Status.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleReaction = async (status: KupidoStatusPost, reaction: StatusReactionType) => {
    try {
      await toggleStatusReaction(userId, status.id, reaction, status.myReaction, schemaMissing);
      await loadStatuses(true);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Erro ao reagir ao Status.');
    }
  };

  const handleReplySubmit = async (status: KupidoStatusPost, startChat: boolean) => {
    const draft = (replyDrafts[status.id] || '').trim();
    if (!draft) {
      setErrorText('Escreve ou escolhe uma resposta primeiro.');
      return;
    }

    const isAnonymous = Boolean(anonymousReplyByStatus[status.id]);
    setSendingReplyFor(status.id);
    setErrorText(null);
    try {
      if (startChat) {
        const res = await onStartConversation(status.authorProfile, status, draft, isAnonymous);
        if (!res.ok) {
          setErrorText(res.message || 'Não foi possível iniciar a conversa.');
          return;
        }
        setReplyDrafts((prev) => ({ ...prev, [status.id]: '' }));
        setExpandedReplies((prev) => ({ ...prev, [status.id]: true }));
        if (res.message) setFeedback(res.message);
        await loadStatuses(true);
      } else {
        await sendStatusReply(
          userId,
          status,
          draft,
          { isAnonymous, startedConversation: false },
          schemaMissing
        );
        setReplyDrafts((prev) => ({ ...prev, [status.id]: '' }));
        setExpandedReplies((prev) => ({ ...prev, [status.id]: true }));
        setFeedback(
          isAnonymous
            ? 'Resposta anónima enviada ao Status.'
            : 'Resposta enviada ao Status!'
        );
        await loadStatuses(true);
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Erro ao enviar resposta.');
    } finally {
      setSendingReplyFor(null);
    }
  };

  const handleRevealReply = async (replyId: string) => {
    try {
      await revealStatusReplyIdentity(userId, replyId, schemaMissing);
      setFeedback('Identidade revelada nesta conversa de Status.');
      await loadStatuses(true);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Não foi possível revelar identidade.');
    }
  };

  const activeMoodMeta = getMoodById(selectedMoodId);

  return (
    <div className="flex-1 w-full max-w-5xl mx-auto flex flex-col gap-5">
      {/* Header / Quick CTA */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-headline text-[22px] sm:text-[26px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
          Status Kupido · 24h
        </h1>

        <button
          type="button"
          onClick={() => setComposerOpen((prev) => !prev)}
          className="min-h-[44px] px-4 py-2 rounded-full bg-kupido-pink text-white font-label text-label-md shadow-xs hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
            {composerOpen ? 'close' : 'add_circle'}
          </span>
          <span>{composerOpen ? 'Fechar criador' : 'Publicar Status 24h'}</span>
        </button>
      </section>

      {schemaMissing && (
        <div
          role="status"
          className="rounded-2xl bg-amber-500/10 dark:bg-amber-400/12 ring-1 ring-amber-500/25 px-4 py-3 text-body-sm text-amber-900 dark:text-amber-100 flex items-start gap-2.5"
        >
          <span className="material-symbols-outlined text-[19px] text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" aria-hidden="true">
            info
          </span>
          <span>
            Modo de pré-visualização local ativo: executa a secção 18 de <code>supabase/schema.sql</code> no Supabase para sincronizar Status 24h e notas de voz entre todos os utilizadores.
          </span>
        </div>
      )}

      {errorText && (
        <div
          role="alert"
          className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-2.5 flex items-center justify-between gap-3"
        >
          <span className="font-body text-body-sm">{errorText}</span>
          <button
            type="button"
            onClick={() => setErrorText(null)}
            aria-label="Fechar erro"
            className="p-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink px-4 py-2.5 flex items-center justify-between gap-3 shadow-xs"
        >
          <span className="font-body text-body-sm">{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="p-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Feed & Composer Column */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* Status Composer */}
          {composerOpen && (
            <form
              onSubmit={handlePublishStatus}
              className="surface-card rounded-[24px] p-5 flex flex-col gap-4 ring-1 ring-black/[0.06] dark:ring-white/[0.1]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ProfileAvatar
                    src={user.profilePhoto || null}
                    name={user.displayName || user.fullName || 'Tu'}
                    className="w-10 h-10 rounded-full"
                  />
                  <div>
                    <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      Novo Status · Expira em 24h
                    </div>
                    <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {activeMoodMeta.emoji} {activeMoodMeta.label} · {selectedAvailability}
                    </div>
                  </div>
                </div>

                {activeChallenge && (
                  <button
                    type="button"
                    onClick={() => setActiveChallenge(null)}
                    className="text-[12px] font-label text-kupido-pink hover:underline cursor-pointer shrink-0"
                  >
                    Limpar desafio
                  </button>
                )}
              </div>

              {activeChallenge && (
                <div className="rounded-2xl bg-kupido-pink/8 dark:bg-kupido-pink/15 px-3.5 py-2.5 text-[12.5px] font-body text-light-on-surface dark:text-dark-on-surface">
                  <span className="font-label text-kupido-pink">Desafio de Status: </span>
                  {activeChallenge.prompt}
                </div>
              )}

              {/* 1. Estado de espírito */}
              <div>
                <div className="font-label text-[12px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
                  Estado de espírito
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STATUS_MOODS.map((m) => {
                    const active = selectedMoodId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMoodId(m.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-2xl text-left font-label text-[13px] flex items-center gap-2 transition-all cursor-pointer ${
                          active
                            ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                            : 'bg-black/[0.035] dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'
                        }`}
                      >
                        <span aria-hidden="true">{m.emoji}</span>
                        <span className="truncate">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Disponível para conhecer */}
              <div>
                <div className="font-label text-[12px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-2">
                  Disponível para conhecer
                </div>
                <div className="flex flex-wrap gap-2">
                  {STATUS_AVAILABILITIES.map((av) => {
                    const active = selectedAvailability === av.label;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setSelectedAvailability(av.label)}
                        className={`min-h-[40px] px-3.5 py-1.5 rounded-2xl font-label text-[12.5px] inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? 'bg-kupido-pink text-white shadow-xs'
                            : 'bg-black/[0.035] dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface hover:bg-black/[0.06] dark:hover:bg-white/[0.1]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          {av.icon}
                        </span>
                        <span>{av.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Mensagem do Status */}
              <div>
                <label
                  htmlFor="status-content-input"
                  className="block font-label text-[12px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1.5"
                >
                  O que queres partilhar? (inicia uma conversa)
                </label>
                <textarea
                  id="status-content-input"
                  rows={3}
                  maxLength={320}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder='Ex: "Quero conhecer alguém que goste de conversas profundas. ❤️"'
                  className="w-full rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] px-4 py-3 font-body text-[14.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-kupido-pink/50 resize-none"
                />
                <div className="mt-1 flex justify-end text-[11px] text-light-outline dark:text-dark-outline tabular-nums">
                  {content.length}/320
                </div>
              </div>

              {/* 4. Status de voz (até 30s) */}
              <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[19px] text-kupido-pink" aria-hidden="true">
                      mic
                    </span>
                    <span className="font-label text-[13px] text-light-on-surface dark:text-dark-on-surface">
                      Status de voz (até 30s)
                    </span>
                  </div>
                  <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {formatAudioSeconds(isRecording ? recordingSec : voiceDurationSec)} / 0:30
                  </span>
                </div>

                {voiceError && (
                  <p className="font-body text-[12.5px] text-rose-600 dark:text-rose-400">
                    {voiceError}
                  </p>
                )}

                {!voicePreviewUrl ? (
                  <div className="flex items-center gap-2.5">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={() => void startVoiceRecording()}
                        className="min-h-[42px] px-4 py-2 rounded-full bg-white dark:bg-[#2A2535] text-light-on-surface dark:text-dark-on-surface ring-1 ring-black/[0.08] dark:ring-white/[0.12] font-label text-[13px] inline-flex items-center gap-2 hover:bg-black/[0.03] cursor-pointer"
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-kupido-pink" aria-hidden="true" />
                        <span>Gravar áudio</span>
                      </button>
                    ) : (
                      <>
                        <div className="flex-1 h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-kupido-pink transition-all duration-300"
                            style={{
                              width: `${Math.min(100, Math.round((recordingSec / MAX_STATUS_VOICE_SECONDS) * 100))}%`,
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={stopVoiceRecording}
                          className="min-h-[42px] px-4 py-2 rounded-full bg-kupido-pink text-white font-label text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            stop
                          </span>
                          <span>Parar</span>
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <VoiceNotePlayer src={voicePreviewUrl} durationSec={voiceDurationSec} />
                    </div>
                    <button
                      type="button"
                      onClick={clearRecordedVoice}
                      aria-label="Remover áudio gravado"
                      className="w-10 h-10 rounded-full bg-black/[0.06] dark:bg-white/[0.1] text-light-on-surface dark:text-dark-on-surface flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* 5. Público 24h vs Status Secreto */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-label text-[12px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Quem pode ver este Status?
                  </span>
                  <div className="inline-flex p-1 rounded-full bg-black/[0.045] dark:bg-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setVisibility('public')}
                      className={`px-3.5 py-1.5 rounded-full font-label text-[12.5px] transition-all cursor-pointer ${
                        visibility === 'public'
                          ? 'bg-white dark:bg-[#2D2837] text-light-on-surface dark:text-white shadow-xs'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      Público (24h)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility('secret')}
                      className={`px-3.5 py-1.5 rounded-full font-label text-[12.5px] inline-flex items-center gap-1 transition-all cursor-pointer ${
                        visibility === 'secret'
                          ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        lock
                      </span>
                      <span>Status Secreto</span>
                    </button>
                  </div>
                </div>

                {visibility === 'secret' && (
                  <div className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] p-3.5 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Visível apenas para as pessoas selecionadas ({secretViewerIds.length})
                      </span>
                    </div>
                    <input
                      type="text"
                      value={secretSearch}
                      onChange={(e) => setSecretSearch(e.target.value)}
                      placeholder="Procurar pessoa pelo nome ou cidade..."
                      className="w-full rounded-xl bg-white dark:bg-[#231F2B] px-3 py-2 text-[13px] font-body text-light-on-surface dark:text-dark-on-surface ring-1 ring-black/[0.06] dark:ring-white/[0.08] focus:outline-none focus:ring-kupido-pink/50"
                    />
                    {filteredSecretCandidates.length === 0 ? (
                      <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant py-1">
                        Sem perfis encontrados para selecionar.
                      </p>
                    ) : (
                      <div className="max-h-44 overflow-y-auto flex flex-col gap-1.5 pr-1">
                        {filteredSecretCandidates.map((person) => {
                          const selected = secretViewerIds.includes(person.id);
                          return (
                            <button
                              key={person.id}
                              type="button"
                              onClick={() =>
                                setSecretViewerIds((prev) =>
                                  selected
                                    ? prev.filter((id) => id !== person.id)
                                    : [...prev, person.id]
                                )
                              }
                              className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-kupido-pink/12 dark:bg-kupido-pink/20 ring-1 ring-kupido-pink/40'
                                  : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <ProfileAvatar
                                  src={person.photoUrl}
                                  name={person.name}
                                  className="w-8 h-8 rounded-full shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="font-label text-[13px] text-light-on-surface dark:text-dark-on-surface truncate">
                                    {person.name}
                                    {person.age > 0 ? `, ${person.age}` : ''}
                                  </div>
                                  <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                                    {person.city}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`material-symbols-outlined text-[20px] ${
                                  selected ? 'text-kupido-pink' : 'text-light-outline dark:text-dark-outline'
                                }`}
                                aria-hidden="true"
                              >
                                {selected ? 'check_circle' : 'radio_button_unchecked'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-black/[0.05] dark:bg-white/[0.08] font-label text-[13px] text-light-on-surface dark:text-dark-on-surface cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPublishing || isRecording}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-kupido-pink text-white font-label text-[13.5px] shadow-xs hover:brightness-95 disabled:opacity-60 cursor-pointer"
                >
                  {isPublishing ? 'A publicar...' : 'Publicar por 24h'}
                </button>
              </div>
            </form>
          )}

          {/* Feed Filter Bar */}
          <div
            role="tablist"
            aria-label="Filtrar Status por intenção ou interesse"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
          >
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'match', label: 'Combinação de Status' },
                { id: 'interests', label: 'Meus interesses' },
                { id: 'voice', label: 'Com voz' },
                { id: 'secret', label: 'Secretos' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[40px] px-4 py-2 rounded-full font-label text-[13px] whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                      : 'bg-black/[0.045] dark:bg-white/[0.06] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Feed List */}
          {isLoading ? (
            <div className="surface-card rounded-[24px] p-8 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-8 h-8 rounded-full border-2 border-kupido-pink border-t-transparent animate-spin" />
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                A carregar Status das últimas 24 horas...
              </p>
            </div>
          ) : filteredStatuses.length === 0 ? (
            <div className="surface-card rounded-[24px] p-8 text-center flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[36px] text-kupido-pink" aria-hidden="true">
                auto_awesome
              </span>
              <h2 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface">
                {filter === 'all'
                  ? 'Ainda não há Status ativos nas últimas 24 horas'
                  : 'Nenhum Status encontrado neste filtro'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setComposerOpen(true);
                }}
                className="min-h-[44px] px-5 py-2 rounded-full bg-kupido-pink text-white font-label text-label-md cursor-pointer"
              >
                Publicar o meu Status agora
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredStatuses.map((status) => {
                const isOwn = status.authorId === userId;
                const isMatched = matchedIds.has(status.authorId);
                const compat = compatByStatusId[status.id];
                const suggestions = getReplySuggestionsForStatus(
                  status.availability,
                  status.moodId,
                  status.content,
                  Boolean(status.voiceUrl)
                );
                const draft = replyDrafts[status.id] ?? '';
                const isAnonymous = Boolean(anonymousReplyByStatus[status.id]);
                const showReplies = Boolean(expandedReplies[status.id]) || status.replies.length > 0;
                const firstName = status.authorProfile.name.split(' ')[0];

                return (
                  <article
                    key={status.id}
                    id={`status-card-${status.id}`}
                    className="surface-card rounded-[24px] p-5 flex flex-col gap-4 transition-all"
                  >
                    {/* Author + clean unboxed metadata */}
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isOwn) onInspectProfile(status.authorProfile);
                        }}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <ProfileAvatar
                          src={status.authorProfile.photoUrl}
                          name={status.authorProfile.name}
                          className="w-12 h-12 rounded-full shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                            {status.authorProfile.name}
                            {status.authorProfile.age > 0 ? `, ${status.authorProfile.age}` : ''}
                          </div>
                          <div className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-wrap items-center gap-x-1.5 tabular-nums">
                            <span>{formatRelativeTimePt(status.createdAt, nowMs)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRemaining24h(status.expiresAt, nowMs)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-kupido-pink font-medium">{status.availability}</span>
                            {status.visibility === 'secret' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-0.5 text-light-on-surface dark:text-dark-on-surface font-medium">
                                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                    lock
                                  </span>
                                  Status secreto
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[13px] font-label text-light-on-surface dark:text-dark-on-surface">
                          {status.moodEmoji} {status.moodLabel}
                        </span>
                        {isOwn && (
                          <button
                            type="button"
                            disabled={busyActionId === status.id}
                            onClick={() => void handleDeleteStatus(status)}
                            aria-label="Apagar este Status"
                            className="w-9 h-9 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Challenge prompt reference if part of Desafio de Status */}
                    {status.challengePrompt && (
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Desafio de Status · {status.challengePrompt}
                      </p>
                    )}

                    {/* Status Quote */}
                    {status.content && (
                      <p className="font-body text-[16px] leading-relaxed text-light-on-surface dark:text-dark-on-surface">
                        “{status.content}”
                      </p>
                    )}

                    {/* Status de voz */}
                    {status.voiceUrl && (
                      <VoiceNotePlayer
                        src={status.voiceUrl}
                        durationSec={status.voiceDurationSec}
                      />
                    )}

                    {/* Compatibility & shared interests (unboxed clean text) */}
                    {!isOwn && compat && compat.reasons.length > 0 && (
                      <div className="text-[12.5px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-wrap items-center gap-x-1.5">
                        <span className="font-label text-kupido-pink tabular-nums">
                          {compat.score}% compatibilidade no Status
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{compat.reasons.join(' · ')}</span>
                      </div>
                    )}

                    {/* Personalized Reactions */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {STATUS_REACTIONS.map((rx) => {
                        const active = status.myReaction === rx.id;
                        const count = status.reactionCounts[rx.id] || 0;
                        return (
                          <button
                            key={rx.id}
                            type="button"
                            onClick={() => void handleReaction(status, rx.id)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-full font-label text-[12.5px] inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                              active
                                ? 'bg-kupido-pink text-white shadow-xs'
                                : 'bg-black/[0.04] dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface hover:bg-black/[0.07] dark:hover:bg-white/[0.11]'
                            }`}
                          >
                            <span aria-hidden="true">{rx.emoji}</span>
                            <span>{rx.label}</span>
                            {count > 0 && <span className="tabular-nums opacity-85">{count}</span>}
                          </button>
                        );
                      })}
                    </div>

                    {/* Conversation starter block on other people's statuses */}
                    {!isOwn && (
                      <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-label text-[13px] text-light-on-surface dark:text-dark-on-surface">
                            Como gostarias de responder?
                          </span>

                          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={isAnonymous}
                              onChange={(e) =>
                                setAnonymousReplyByStatus((prev) => ({
                                  ...prev,
                                  [status.id]: e.target.checked,
                                }))
                              }
                              className="w-4 h-4 accent-kupido-pink rounded cursor-pointer"
                            />
                            <span className="font-label text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Responder anonimamente
                            </span>
                          </label>
                        </div>

                        {/* Quick reply starter suggestions */}
                        <div className="flex flex-col gap-1.5">
                          {suggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() =>
                                setReplyDrafts((prev) => ({ ...prev, [status.id]: suggestion }))
                              }
                              className={`text-left px-3.5 py-2.5 rounded-2xl font-body text-[13px] transition-colors cursor-pointer ${
                                draft === suggestion
                                  ? 'bg-kupido-pink/12 dark:bg-kupido-pink/20 text-light-on-surface dark:text-white ring-1 ring-kupido-pink/40'
                                  : 'bg-black/[0.03] dark:bg-white/[0.05] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-black/[0.06] dark:hover:bg-white/[0.09]'
                              }`}
                            >
                              “{suggestion}”
                            </button>
                          ))}
                        </div>

                        {/* Custom reply input + emoji panel */}
                        <div className="relative flex flex-col gap-2">
                          <ChatEmojiPanel
                            open={emojiPickerStatusId === status.id}
                            onSelectEmoji={(emoji) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [status.id]: `${prev[status.id] || ''}${emoji}`,
                              }))
                            }
                            onClose={() => setEmojiPickerStatusId(null)}
                          />

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setEmojiPickerStatusId((curr) =>
                                  curr === status.id ? null : status.id
                                )
                              }
                              aria-label="Inserir emoji na resposta"
                              className="w-11 h-11 rounded-2xl bg-black/[0.045] dark:bg-white/[0.07] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center shrink-0 hover:bg-black/[0.08] cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                                mood
                              </span>
                            </button>

                            <input
                              type="text"
                              value={draft}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [status.id]: e.target.value,
                                }))
                              }
                              placeholder={
                                isAnonymous
                                  ? `Escreve anonimamente para ${firstName}...`
                                  : `Escreve a tua resposta para ${firstName}...`
                              }
                              className="flex-1 min-w-0 min-h-[44px] rounded-2xl bg-black/[0.035] dark:bg-white/[0.06] px-4 py-2 font-body text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-kupido-pink/50"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={sendingReplyFor === status.id}
                              onClick={() => void handleReplySubmit(status, false)}
                              className="min-h-[44px] px-4 py-2 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-[13px] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] cursor-pointer disabled:opacity-50"
                            >
                              Responder ao Status
                            </button>

                            <button
                              type="button"
                              disabled={sendingReplyFor === status.id}
                              onClick={() => void handleReplySubmit(status, true)}
                              className="min-h-[44px] px-4 py-2 rounded-full bg-kupido-pink text-white font-label text-[13px] shadow-xs hover:brightness-95 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                                chat
                              </span>
                              <span>
                                {isAnonymous
                                  ? 'Iniciar conversa anónima'
                                  : isMatched
                                    ? 'Iniciar conversa no Chat'
                                    : 'Iniciar conversa'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Replies thread (supports anonymous replies & reveal identity) */}
                    {showReplies && status.replies.length > 0 && (
                      <div className="pt-3 border-t border-black/[0.05] dark:border-white/[0.07] flex flex-col gap-2.5">
                        <div className="font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {status.replies.length}{' '}
                          {status.replies.length === 1 ? 'resposta' : 'respostas'}
                        </div>

                        {status.replies.map((rep) => {
                          const isMyReply = rep.responderId === userId;
                          const replyMatched = matchedIds.has(rep.responderId);
                          return (
                            <div
                              key={rep.id}
                              className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] px-3.5 py-2.5 flex flex-col gap-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {rep.canViewIdentity ? (
                                    <ProfileAvatar
                                      src={rep.responderPhoto}
                                      name={rep.responderName}
                                      className="w-7 h-7 rounded-full shrink-0"
                                    />
                                  ) : (
                                    <div className="w-7 h-7 rounded-full bg-kupido-ink/10 dark:bg-white/15 flex items-center justify-center shrink-0">
                                      <span className="material-symbols-outlined text-[15px] text-kupido-pink" aria-hidden="true">
                                        visibility_off
                                      </span>
                                    </div>
                                  )}
                                  <span className="font-label text-[13px] text-light-on-surface dark:text-dark-on-surface truncate">
                                    {rep.responderName}
                                    {rep.canViewIdentity && rep.responderAge > 0
                                      ? `, ${rep.responderAge}`
                                      : ''}
                                  </span>
                                  <span className="font-body text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                                    · {formatRelativeTimePt(rep.createdAt, nowMs)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {isMyReply && rep.isAnonymous && (
                                    <button
                                      type="button"
                                      onClick={() => void handleRevealReply(rep.id)}
                                      className="text-[12px] font-label text-kupido-pink hover:underline cursor-pointer"
                                    >
                                      Revelar identidade
                                    </button>
                                  )}

                                  {isOwn && !isMyReply && rep.canViewIdentity && replyMatched && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenMessages(rep.responderId)}
                                      className="text-[12px] font-label text-kupido-pink hover:underline cursor-pointer"
                                    >
                                      Abrir Chat
                                    </button>
                                  )}
                                </div>
                              </div>

                              <p className="font-body text-[13.5px] text-light-on-surface dark:text-dark-on-surface">
                                {rep.content}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Sidebar: Combinação de Status & Desafio de Status */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          {/* Desafio de Status */}
          <section className="surface-card rounded-[24px] p-5 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Desafio de Status
              </h2>
              <span className="material-symbols-outlined text-[22px] text-kupido-pink shrink-0" aria-hidden="true">
                bolt
              </span>
            </div>

            <div className="flex flex-col divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {dailyChallenges.map((ch) => (
                <div key={ch.id} className="py-3 first:pt-1 last:pb-1 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-kupido-pink" aria-hidden="true">
                      {ch.icon}
                    </span>
                    <span className="font-label text-[13.5px] text-light-on-surface dark:text-dark-on-surface">
                      {ch.title}
                    </span>
                  </div>
                  <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug">
                    {ch.prompt}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleAcceptChallenge(ch)}
                    className="self-start min-h-[38px] px-3.5 py-1.5 rounded-full bg-kupido-pink/12 dark:bg-kupido-pink/20 text-kupido-pink font-label text-[12px] hover:bg-kupido-pink/20 transition-colors cursor-pointer"
                  >
                    Aceitar desafio
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Combinação de Status */}
          <section className="surface-card rounded-[24px] p-5 flex flex-col gap-3">
            <h2 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Combinação de Status
            </h2>

            {topCompatStatuses.length === 0 ? (
              <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant py-2">
                Sem combinações disponíveis agora.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.08]">
                {topCompatStatuses.map(({ status, compat }) => (
                  <button
                    key={status.id}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(`status-card-${status.id}`);
                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="py-3 first:pt-1 last:pb-1 flex items-center gap-3 text-left hover:opacity-85 cursor-pointer"
                  >
                    <ProfileAvatar
                      src={status.authorProfile.photoUrl}
                      name={status.authorProfile.name}
                      className="w-10 h-10 rounded-full shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-[13.5px] text-light-on-surface dark:text-dark-on-surface truncate">
                          {status.authorProfile.name.split(' ')[0]} · {status.moodEmoji}
                        </span>
                        <span className="font-mono text-[12px] text-kupido-pink tabular-nums shrink-0">
                          {compat?.score}%
                        </span>
                      </div>
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {compat?.reasons[0] || status.availability}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
