import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  TOD_REACTIONS,
  TOD_ROOM_CATEGORIES,
  TOTAL_DARE_COUNT,
  TOTAL_TRUTH_COUNT,
  TRUTH_OR_DARE_PROMPTS,
  TruthOrDareRoomCategory,
  TruthOrDareType,
} from '../../data/truthOrDareQuestions';
import { supabase } from '../../lib/supabase';
import {
  TodEventItem,
  TodRoomState,
  TodRoomSummary,
  chooseTodPrompt,
  createTodRoom,
  fetchOpenTodRooms,
  fetchTodRoomState,
  finishTodTurn,
  joinTodRoom,
  joinTodRoomByCode,
  leaveTodRoom,
  sendTodEventMessage,
} from '../../services/truthOrDareService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { awardKupidoPoints } from '../../services/roomsService';
import { ProfileAvatar } from './ProfileAvatar';

interface TruthOrDareGameProps {
  userId: string;
  user: RegistrationData;
  soundEnabled: boolean;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onActiveTableChange?: (active: boolean) => void;
  onPointsEarned?: () => void;
}

function playTodCue(type: 'draw' | 'complete' | 'turn', enabled: boolean): void {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (type === 'draw') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.14);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (type === 'complete') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // ignore Web Audio autoplay restrictions
  }
}

function formatEventTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function TruthOrDareGame({
  userId,
  user,
  soundEnabled,
  onInspectProfile,
  onActiveTableChange,
  onPointsEarned,
}: TruthOrDareGameProps) {
  const [openRooms, setOpenRooms] = useState<TodRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TruthOrDareRoomCategory>('Misto');
  const [newIsPrivate, setNewIsPrivate] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<TodRoomState | null>(null);

  const [answerDraft, setAnswerDraft] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [showDeckModal, setShowDeckModal] = useState(false);
  const [deckFilterType, setDeckFilterType] = useState<'all' | TruthOrDareType>('all');
  const [deckFilterCat, setDeckFilterCat] = useState<TruthOrDareRoomCategory>('Misto');

  const eventsEndRef = useRef<HTMLDivElement | null>(null);
  const prevTurnMineRef = useRef<boolean>(false);
  const prevPromptIdRef = useRef<string | null>(null);

  useEffect(() => {
    onActiveTableChange?.(Boolean(activeRoomId && roomState));
  }, [activeRoomId, roomState, onActiveTableChange]);

  const loadLobbyRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const res = await fetchOpenTodRooms(userId);
      setOpenRooms(res.rooms);
      if (res.schemaMissing) setSchemaMissing(true);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Erro ao carregar mesas.');
    } finally {
      setLoadingRooms(false);
    }
  }, [userId]);

  const refreshActiveRoom = useCallback(
    async (roomId: string) => {
      try {
        const next = await fetchTodRoomState(userId, roomId, user);
        if (!next) {
          setActiveRoomId(null);
          setRoomState(null);
          return;
        }
        setRoomState(next);
      } catch {
        // keep current state during brief network glitches
      }
    },
    [userId, user]
  );

  // Lobby loading & live updates
  useEffect(() => {
    if (activeRoomId) return;
    void loadLobbyRooms();

    const channel = supabase
      .channel(`kupido-tod-lobby-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tod_rooms' },
        () => {
          void loadLobbyRooms();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tod_participants' },
        () => {
          void loadLobbyRooms();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [activeRoomId, userId, loadLobbyRooms]);

  // Active room realtime subscription
  useEffect(() => {
    if (!activeRoomId) return;
    void refreshActiveRoom(activeRoomId);

    const channel = supabase
      .channel(`kupido-tod-room-${activeRoomId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tod_rooms', filter: `id=eq.${activeRoomId}` },
        () => {
          void refreshActiveRoom(activeRoomId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tod_participants',
          filter: `room_id=eq.${activeRoomId}`,
        },
        () => {
          void refreshActiveRoom(activeRoomId);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tod_events', filter: `room_id=eq.${activeRoomId}` },
        () => {
          void refreshActiveRoom(activeRoomId);
        }
      )
      .subscribe();

    const fallbackInterval = window.setInterval(() => {
      void refreshActiveRoom(activeRoomId);
    }, 6000);

    return () => {
      window.clearInterval(fallbackInterval);
      void supabase.removeChannel(channel);
    };
  }, [activeRoomId, refreshActiveRoom]);

  // Audio cues & autoscroll inside active room
  useEffect(() => {
    if (!roomState) {
      prevTurnMineRef.current = false;
      prevPromptIdRef.current = null;
      return;
    }

    const isMine = roomState.currentPlayerId === userId && roomState.participants.length >= 2;
    if (isMine && !prevTurnMineRef.current && !roomState.currentPromptText) {
      playTodCue('turn', soundEnabled);
    }
    prevTurnMineRef.current = isMine;

    if (roomState.currentPromptId && roomState.currentPromptId !== prevPromptIdRef.current) {
      playTodCue('draw', soundEnabled);
    }
    prevPromptIdRef.current = roomState.currentPromptId;

    eventsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [roomState, userId, soundEnabled]);

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setErrorText(null);
    setBusyAction('create');
    try {
      const created = await createTodRoom(
        userId,
        newTitle.trim() || `Mesa de ${user.displayName || user.fullName || 'Amigos'}`,
        newCategory,
        newIsPrivate
      );
      setNewTitle('');
      setActiveRoomId(created.roomId);
      await refreshActiveRoom(created.roomId);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Não foi possível criar a mesa.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinRoom = async (roomId: string) => {
    if (busyAction) return;
    setErrorText(null);
    setBusyAction(`join:${roomId}`);
    try {
      await joinTodRoom(userId, roomId);
      setActiveRoomId(roomId);
      await refreshActiveRoom(roomId);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Não foi possível entrar na mesa.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinByCode = async (e: FormEvent) => {
    e.preventDefault();
    if (busyAction || !joinCode.trim()) return;
    setErrorText(null);
    setBusyAction('joinCode');
    try {
      const res = await joinTodRoomByCode(userId, joinCode);
      setJoinCode('');
      setActiveRoomId(res.roomId);
      await refreshActiveRoom(res.roomId);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Código inválido ou mesa encerrada.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveRoom = async () => {
    if (!activeRoomId || busyAction) return;
    setBusyAction('leave');
    try {
      await leaveTodRoom(userId, activeRoomId);
    } finally {
      setActiveRoomId(null);
      setRoomState(null);
      setAnswerDraft('');
      setChatDraft('');
      setBusyAction(null);
      void loadLobbyRooms();
    }
  };

  const handleChoosePrompt = async (choice: TruthOrDareType) => {
    if (!roomState || busyAction) return;
    setErrorText(null);
    setBusyAction(`choose:${choice}`);
    try {
      await chooseTodPrompt(
        userId,
        roomState.id,
        choice,
        roomState.category,
        roomState.usedPromptIds
      );
      await refreshActiveRoom(roomState.id);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Não foi possível tirar a carta.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinishTurn = async (outcome: 'complete' | 'skip') => {
    if (!roomState || busyAction) return;
    setErrorText(null);
    setBusyAction(`finish:${outcome}`);
    try {
      await finishTodTurn(userId, roomState.id, outcome, answerDraft);
      setAnswerDraft('');
      if (outcome === 'complete') {
        playTodCue('complete', soundEnabled);
        void awardKupidoPoints(
          userId,
          'tod_round',
          `tod_round:${roomState.id}:${roomState.roundNumber}`
        ).then((ptsRes) => {
          if (ptsRes.awardedPoints > 0) {
            onPointsEarned?.();
          }
        });
      }
      await refreshActiveRoom(roomState.id);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Erro ao terminar a vez.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!roomState || !chatDraft.trim() || busyAction) return;
    setErrorText(null);
    const content = chatDraft.trim();
    setChatDraft('');
    try {
      await sendTodEventMessage(userId, roomState.id, 'chat', content);
      await refreshActiveRoom(roomState.id);
    } catch (err) {
      setChatDraft(content);
      setErrorText(err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.');
    }
  };

  const handleSendReaction = async (emoji: string) => {
    if (!roomState || busyAction) return;
    setErrorText(null);
    try {
      await sendTodEventMessage(userId, roomState.id, 'cheer', emoji);
      await refreshActiveRoom(roomState.id);
    } catch {
      // ignore transient error
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const filteredDeck = useMemo(() => {
    return TRUTH_OR_DARE_PROMPTS.filter((prompt) => {
      if (deckFilterType !== 'all' && prompt.type !== deckFilterType) return false;
      if (deckFilterCat !== 'Misto' && prompt.category !== deckFilterCat) return false;
      return true;
    });
  }, [deckFilterType, deckFilterCat]);

  const currentPlayer = useMemo(() => {
    if (!roomState || !roomState.currentPlayerId) return null;
    return (
      roomState.participants.find((p) => p.userId === roomState.currentPlayerId) || null
    );
  }, [roomState]);

  const isMyTurn = Boolean(
    roomState &&
      roomState.currentPlayerId === userId &&
      roomState.participants.length >= 2
  );

  // =========================================================================
  // MESA ATIVA (MULTIPLAYER EM TEMPO REAL)
  // =========================================================================
  if (activeRoomId && roomState) {
    const currentPlayerFirstName =
      currentPlayer?.profile.name.trim().split(' ')[0] || 'Jogador';
    const enoughPlayers = roomState.participants.length >= 2;

    return (
      <div className="flex flex-col gap-4">
        {/* Top HUD */}
        <section className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-[19px] sm:text-[21px] font-bold text-light-on-surface dark:text-dark-on-surface truncate">
              {roomState.title}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {roomState.category}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-kupido-pink/12 text-kupido-pink font-label text-[11px] tabular-nums">
              Ronda {roomState.roundNumber}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyCode(roomState.code)}
              className="px-3.5 py-2 min-h-[40px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm inline-flex items-center gap-1.5 hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
              title="Copiar código da mesa"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {copiedCode ? 'check' : 'content_copy'}
              </span>
              <span className="tracking-wider font-bold tabular-nums">{roomState.code}</span>
            </button>

            <button
              type="button"
              disabled={busyAction === 'leave'}
              onClick={() => void handleLeaveRoom()}
              className="px-3.5 py-2 min-h-[40px] rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-sm inline-flex items-center gap-1.5 hover:brightness-95 transition-all cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                logout
              </span>
              <span>Sair</span>
            </button>
          </div>
        </section>

        {errorText && (
          <div
            role="alert"
            className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container p-3.5 font-body text-body-sm"
          >
            {errorText}
          </div>
        )}

        {/* Participants Strip */}
        <section
          aria-label="Jogadores na mesa"
          className="surface-card rounded-[22px] p-3.5 flex items-center gap-2.5 overflow-x-auto"
        >
          {roomState.participants.map((participant) => {
            const isTurn =
              enoughPlayers && roomState.currentPlayerId === participant.userId;
            const first = participant.profile.name.trim().split(' ')[0] || 'Jogador';
            const isMe = participant.userId === userId;

            return (
              <button
                key={participant.userId}
                type="button"
                onClick={() => onInspectProfile(participant.profile)}
                className={`shrink-0 rounded-2xl px-3 py-2 flex items-center gap-2.5 transition-all text-left cursor-pointer border ${
                  isTurn
                    ? 'bg-kupido-pink/12 border-kupido-pink/50 shadow-xs'
                    : 'bg-light-surface-container-low dark:bg-white/[0.05] border-transparent hover:bg-light-surface-container dark:hover:bg-white/[0.1]'
                }`}
              >
                <ProfileAvatar
                  name={participant.profile.name}
                  src={participant.profile.photoUrl}
                  className={`w-10 h-10 rounded-xl ${
                    isTurn ? 'ring-2 ring-kupido-pink' : ''
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate max-w-[96px]">
                      {first}
                      {isMe ? ' (Tu)' : ''}
                    </span>
                    {isTurn && (
                      <span
                        className="material-symbols-outlined text-[15px] text-kupido-pink"
                        aria-hidden="true"
                      >
                        play_arrow
                      </span>
                    )}
                  </div>
                  <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {isTurn ? 'A jogar agora' : `${participant.completedCount} feitas`}
                  </div>
                </div>
              </button>
            );
          })}
        </section>

        {/* Main Game Stage + Live Table Chat */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Stage */}
          <section
            aria-label="Palco do jogo"
            className="lg:col-span-7 surface-card-lg rounded-[28px] p-5 sm:p-7 flex flex-col gap-5"
          >
            {!enoughPlayers ? (
              <div className="flex flex-col items-center text-center gap-4 py-4">
                <div className="w-16 h-16 rounded-2xl bg-kupido-pink/12 text-kupido-pink flex items-center justify-center">
                  <span className="material-symbols-outlined text-[32px]" aria-hidden="true">
                    group_add
                  </span>
                </div>
                <h3 className="font-headline text-[21px] font-bold text-light-on-surface dark:text-dark-on-surface max-w-md">
                  À espera de outro jogador
                </h3>

                <div className="rounded-2xl bg-light-surface-container-low dark:bg-white/[0.06] px-6 py-4 flex flex-col items-center gap-1.5">
                  <span className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Código de convite da mesa
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(roomState.code)}
                    className="font-headline text-[26px] font-bold tracking-[0.18em] text-kupido-pink hover:opacity-85 transition-opacity cursor-pointer"
                  >
                    {roomState.code}
                  </button>
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {copiedCode ? 'Código copiado!' : 'Toca no código para copiar'}
                  </span>
                </div>
              </div>
            ) : !roomState.currentPromptText ? (
              isMyTurn ? (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-1.5">
                    <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-kupido-pink">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        casino
                      </span>
                      <span>É a tua vez!</span>
                    </span>
                    <h3 className="font-headline text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface">
                      Escolhe: Verdade ou Consequência?
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleChoosePrompt('truth')}
                      className="min-h-[132px] rounded-[24px] p-5 bg-gradient-to-br from-[#5B4BFF] to-[#7C68FF] text-white text-left flex flex-col justify-between gap-3 shadow-md hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                    >
                      <span className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                          psychology
                        </span>
                      </span>
                      <div className="font-headline text-[21px] font-bold">Verdade</div>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleChoosePrompt('dare')}
                      className="min-h-[132px] rounded-[24px] p-5 bg-gradient-to-br from-[#EE2B5B] to-[#FF6A3D] text-white text-left flex flex-col justify-between gap-3 shadow-md hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                    >
                      <span className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center">
                        <span
                          className="material-symbols-outlined material-symbols-filled text-[24px]"
                          aria-hidden="true"
                        >
                          local_fire_department
                        </span>
                      </span>
                      <div className="font-headline text-[21px] font-bold">Consequência</div>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center text-center gap-4 py-6">
                  <ProfileAvatar
                    name={currentPlayer?.profile.name || 'Jogador'}
                    src={currentPlayer?.profile.photoUrl || null}
                    className="w-20 h-20 rounded-3xl ring-4 ring-kupido-pink/25 shadow-md"
                  />
                  <div className="flex flex-col gap-1 max-w-sm">
                    <span className="font-label text-label-sm text-kupido-pink">
                      Aguardando jogada
                    </span>
                    <h3 className="font-headline text-[22px] font-bold text-light-on-surface dark:text-dark-on-surface">
                      É a vez de {currentPlayerFirstName}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {TOD_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void handleSendReaction(emoji)}
                        className="w-11 h-11 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] hover:scale-110 active:scale-95 transition-transform text-[20px] flex items-center justify-center cursor-pointer"
                        aria-label={`Enviar reação ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              )
            ) : (
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-sm text-white ${
                      roomState.currentChoice === 'truth'
                        ? 'bg-[#5B4BFF]'
                        : 'bg-kupido-pink'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      {roomState.currentChoice === 'truth'
                        ? 'psychology'
                        : 'local_fire_department'}
                    </span>
                    <span>
                      {roomState.currentChoice === 'truth' ? 'VERDADE' : 'CONSEQUÊNCIA'}
                    </span>
                  </span>

                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {roomState.currentPromptCategory || roomState.category} · Vez de{' '}
                    <strong className="text-light-on-surface dark:text-dark-on-surface">
                      {isMyTurn ? 'Ti' : currentPlayerFirstName}
                    </strong>
                  </span>
                </div>

                <div className="rounded-[24px] bg-light-surface-container-low dark:bg-white/[0.05] p-5 sm:p-6 border border-black/[0.05] dark:border-white/[0.08]">
                  <p className="font-headline text-[21px] sm:text-[24px] font-bold leading-snug text-light-on-surface dark:text-dark-on-surface text-pretty">
                    “{roomState.currentPromptText}”
                  </p>
                </div>

                {isMyTurn ? (
                  <div className="flex flex-col gap-3">
                    <textarea
                      value={answerDraft}
                      onChange={(e) => setAnswerDraft(e.target.value)}
                      rows={2}
                      maxLength={500}
                      placeholder="Escreve a tua resposta ou conta à mesa como cumpriste (opcional)..."
                      className="w-full rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.1] px-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-kupido-pink resize-none"
                    />

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => void handleFinishTurn('complete')}
                        className="flex-1 min-h-[48px] px-5 py-3 rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                          check_circle
                        </span>
                        <span>
                          {roomState.currentChoice === 'truth'
                            ? 'Responder e passar a vez'
                            : 'Desafio cumprido!'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => void handleFinishTurn('skip')}
                        className="min-h-[48px] px-5 py-3 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          skip_next
                        </span>
                        <span>Saltar vez</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      À espera de {currentPlayerFirstName} responder ou concluir...
                    </span>
                    <div className="flex items-center gap-1.5">
                      {TOD_REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => void handleSendReaction(emoji)}
                          className="w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] hover:scale-110 active:scale-95 transition-transform text-[18px] flex items-center justify-center cursor-pointer"
                          aria-label={`Reagir com ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Live Feed & Table Chat */}
          <section
            aria-label="Chat e jogadas da mesa"
            className="lg:col-span-5 surface-card rounded-[28px] p-4 sm:p-5 flex flex-col gap-3 h-[380px] sm:h-[420px]"
          >
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-black/[0.06] dark:border-white/[0.08]">
              <h3 className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-kupido-pink" aria-hidden="true">
                  forum
                </span>
                <span>Conversa e rondas da mesa</span>
              </h3>
              <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {roomState.participants.length} {roomState.participants.length === 1 ? 'jogador' : 'jogadores'}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
              {roomState.events.map((ev: TodEventItem) => {
                const isSystem =
                  ev.eventType === 'join' ||
                  ev.eventType === 'leave' ||
                  ev.eventType === 'complete' ||
                  ev.eventType === 'skip';
                const first = ev.actorName.trim().split(' ')[0];

                if (isSystem) {
                  return (
                    <div
                      key={ev.id}
                      className="rounded-xl bg-light-surface-container-low/80 dark:bg-white/[0.04] px-3 py-2 font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          {first}
                        </strong>{' '}
                        {ev.content}
                      </span>
                      <span className="text-[10.5px] opacity-70 shrink-0 tabular-nums">
                        {formatEventTime(ev.createdAt)}
                      </span>
                    </div>
                  );
                }

                if (ev.eventType === 'choose') {
                  return (
                    <div
                      key={ev.id}
                      className="rounded-2xl bg-kupido-pink/10 border border-kupido-pink/20 px-3.5 py-2.5 flex flex-col gap-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-[11.5px] text-kupido-pink">
                          {first} tirou {ev.choice === 'truth' ? 'VERDADE' : 'CONSEQUÊNCIA'}
                        </span>
                        <span className="text-[10.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {formatEventTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="font-body text-[13px] text-light-on-surface dark:text-dark-on-surface">
                        “{ev.content}”
                      </p>
                    </div>
                  );
                }

                if (ev.eventType === 'answer') {
                  return (
                    <div
                      key={ev.id}
                      className="rounded-2xl bg-[#5B4BFF]/10 border border-[#5B4BFF]/20 px-3.5 py-2.5 flex flex-col gap-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-[11.5px] text-[#5B4BFF] dark:text-[#9D94FF]">
                          Resposta de {first}
                        </span>
                        <span className="text-[10.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {formatEventTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="font-body text-[13.5px] text-light-on-surface dark:text-dark-on-surface">
                        {ev.content}
                      </p>
                    </div>
                  );
                }

                return (
                  <div key={ev.id} className="flex items-start gap-2">
                    <ProfileAvatar
                      name={ev.actorName}
                      src={ev.actorPhotoUrl}
                      className="w-7 h-7 rounded-lg shrink-0 mt-0.5"
                    />
                    <div className="min-w-0 flex-1 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.06] px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-[11.5px] text-light-on-surface dark:text-dark-on-surface">
                          {first}
                        </span>
                        <span className="text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {formatEventTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="font-body text-[13.5px] text-light-on-surface dark:text-dark-on-surface break-words">
                        {ev.content}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={eventsEndRef} />
            </div>

            <form onSubmit={(e) => void handleSendChat(e)} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                maxLength={300}
                placeholder="Comentar na mesa..."
                className="flex-1 min-h-[42px] rounded-full bg-light-surface-container-low dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.1] px-4 py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-kupido-pink"
              />
              <button
                type="submit"
                disabled={!chatDraft.trim()}
                aria-label="Enviar comentário"
                className="w-10 h-10 rounded-full bg-kupido-pink text-white flex items-center justify-center shrink-0 hover:brightness-95 active:scale-95 transition-all cursor-pointer disabled:opacity-45"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  send
                </span>
              </button>
            </form>
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // LOBBY DE MESAS — VERDADE OU CONSEQUÊNCIA
  // =========================================================================
  return (
    <div className="flex flex-col gap-5">
      {/* Intro Hero */}
      <section className="surface-card-lg rounded-[28px] p-5 sm:p-7 flex flex-col gap-4 relative overflow-hidden">
        <div
          className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-kupido-pink/12 blur-2xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="flex flex-wrap items-start justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#EE2B5B] to-[#5B4BFF] text-white flex items-center justify-center shadow-md shrink-0">
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                casino
              </span>
            </div>
            <h2 className="font-headline text-[22px] sm:text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface leading-tight">
              Verdade ou Consequência
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowDeckModal(true)}
            className="px-3.5 py-2 min-h-[38px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm inline-flex items-center gap-1.5 hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px] text-kupido-pink" aria-hidden="true">
              style
            </span>
            <span>
              {TRUTH_OR_DARE_PROMPTS.length} cartas ({TOTAL_TRUTH_COUNT}V · {TOTAL_DARE_COUNT}C)
            </span>
          </button>
        </div>
      </section>

      {schemaMissing && (
        <div
          role="alert"
          className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container p-4 font-body text-body-sm"
        >
          Para ativar as mesas multiplayer de Verdade ou Consequência, execute o script SQL atualizado (`supabase/schema.sql`) no Supabase SQL Editor.
        </div>
      )}

      {errorText && (
        <div
          role="alert"
          className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container p-3.5 font-body text-body-sm"
        >
          {errorText}
        </div>
      )}

      {/* Create & Join by Code */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <form
          onSubmit={(e) => void handleCreateRoom(e)}
          className="md:col-span-7 surface-card rounded-[24px] p-5 flex flex-col gap-3.5"
        >
          <h3 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-kupido-pink" aria-hidden="true">
              add_circle
            </span>
            <span>Abrir nova mesa</span>
          </h3>

          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={60}
            placeholder="Nome da mesa (ex: Roda da Noite, Só Risos...)"
            className="w-full min-h-[44px] rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.1] px-4 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-kupido-pink"
          />

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Categoria da mesa">
            {TOD_ROOM_CATEGORIES.map((cat) => {
              const selected = newCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors cursor-pointer ${
                    selected
                      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                      : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <input
                type="checkbox"
                checked={newIsPrivate}
                onChange={(e) => setNewIsPrivate(e.target.checked)}
                className="w-4 h-4 accent-kupido-pink rounded cursor-pointer"
              />
              <span>Mesa privada (entrar apenas por código)</span>
            </label>

            <button
              type="submit"
              disabled={busyAction === 'create'}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-kupido-pink text-white font-label text-label-md shadow-sm hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                play_arrow
              </span>
              <span>{busyAction === 'create' ? 'A abrir...' : 'Criar mesa'}</span>
            </button>
          </div>
        </form>

        <form
          onSubmit={(e) => void handleJoinByCode(e)}
          className="md:col-span-5 surface-card rounded-[24px] p-5 flex flex-col justify-between gap-3.5"
        >
          <h3 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#5B4BFF]" aria-hidden="true">
              vpn_key
            </span>
            <span>Entrar por código</span>
          </h3>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={8}
              placeholder="EX: A1B2C3"
              className="flex-1 min-h-[44px] rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.1] px-4 py-2.5 font-headline text-[15px] tracking-widest uppercase text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-kupido-pink"
            />
            <button
              type="submit"
              disabled={!joinCode.trim() || busyAction === 'joinCode'}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
            >
              {busyAction === 'joinCode' ? '...' : 'Entrar'}
            </button>
          </div>
        </form>
      </div>

      {/* Open Tables List */}
      <section className="surface-card rounded-[24px] p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Mesas abertas ao vivo
          </h3>
          <button
            type="button"
            onClick={() => void loadLobbyRooms()}
            className="px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              refresh
            </span>
            <span>Atualizar</span>
          </button>
        </div>

        {loadingRooms ? (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-4 text-center">
            A procurar mesas ativas...
          </p>
        ) : openRooms.length === 0 ? (
          <div className="rounded-2xl bg-light-surface-container-low/70 dark:bg-white/[0.04] p-6 text-center flex flex-col items-center gap-1.5">
            <span className="material-symbols-outlined text-[28px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              table_restaurant
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ainda não há mesas públicas abertas neste momento. Crie uma acima e convide alguém para começar!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {openRooms.map((room) => (
              <div
                key={room.id}
                className="rounded-2xl bg-light-surface-container-low dark:bg-white/[0.05] p-4 flex flex-col justify-between gap-3 border border-black/[0.04] dark:border-white/[0.06]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                      {room.title}
                    </h4>
                    <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {room.category} · Anfitrião: {room.hostName.split(' ')[0]}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-white/[0.1] font-label text-[11px] text-light-on-surface dark:text-dark-on-surface tabular-nums shrink-0">
                    {room.participantsCount}{' '}
                    {room.participantsCount === 1 ? 'jogador' : 'jogadores'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center -space-x-2">
                    {room.participantPreviews.map((p) => (
                      <ProfileAvatar
                        key={p.id}
                        name={p.name}
                        src={p.photoUrl}
                        className="w-8 h-8 rounded-full ring-2 ring-white dark:ring-[#231F2B]"
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={busyAction === `join:${room.id}`}
                    onClick={() => void handleJoinRoom(room.id)}
                    className="min-h-[40px] px-4 py-2 rounded-full bg-kupido-pink text-white font-label text-label-sm hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === `join:${room.id}` ? 'A entrar...' : 'Entrar na mesa'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Deck Explorer Modal (120 Prompts) */}
      {showDeckModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tod-deck-title"
          onClick={() => setShowDeckModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85dvh] surface-card-lg rounded-[28px] p-5 sm:p-6 flex flex-col gap-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3
                  id="tod-deck-title"
                  className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface"
                >
                  Baralho completo ({TRUTH_OR_DARE_PROMPTS.length} cartas)
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {TOTAL_TRUTH_COUNT} Verdades e {TOTAL_DARE_COUNT} Consequências disponíveis nas mesas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDeckModal(false)}
                aria-label="Fechar baralho"
                className="w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface dark:text-dark-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Todas (${TRUTH_OR_DARE_PROMPTS.length})` },
                  { id: 'truth', label: `Verdades (${TOTAL_TRUTH_COUNT})` },
                  { id: 'dare', label: `Consequências (${TOTAL_DARE_COUNT})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDeckFilterType(tab.id)}
                  className={`px-3 py-1.5 rounded-full font-label text-label-sm cursor-pointer transition-colors ${
                    deckFilterType === tab.id
                      ? 'bg-kupido-pink text-white'
                      : 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {TOD_ROOM_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDeckFilterCat(cat)}
                  className={`px-3 py-1 rounded-full font-body text-[12px] cursor-pointer transition-colors ${
                    deckFilterCat === cat
                      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                      : 'bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
              {filteredDeck.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-light-surface-container-low/80 dark:bg-white/[0.05] px-4 py-3 flex items-start gap-3"
                >
                  <span
                    className={`mt-0.5 px-2.5 py-0.5 rounded-full font-label text-[10.5px] text-white shrink-0 ${
                      item.type === 'truth' ? 'bg-[#5B4BFF]' : 'bg-kupido-pink'
                    }`}
                  >
                    {item.type === 'truth' ? 'Verdade' : 'Consequência'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      <span className="opacity-55 mr-1.5 tabular-nums">#{idx + 1}</span>
                      {item.text}
                    </p>
                    <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.category}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
