import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import {
  BLIND_DATE_MIN_INTERACTIONS,
  BLIND_DATE_QUESTIONS,
  BlindDateMessage,
  BlindDatePreference,
  BlindDateSessionView,
  fetchBlindDateMessages,
  fetchBlindDateSessionView,
  fetchBlindDateWaitingCount,
  fetchLatestActiveBlindDateSession,
  joinBlindDateQueue,
  leaveBlindDate,
  sendBlindDateMessage,
  submitBlindDateReveal,
} from '../../services/blindDateService';
import { awardKupidoPoints } from '../../services/roomsService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { ChatEmojiPanel } from './ChatEmojiPicker';
import { ProfileAvatar } from './ProfileAvatar';

type BlindDatePhase = 'LOBBY' | 'SEARCHING' | 'CHATTING' | 'REVEALED' | 'ENDED';

interface BlindDateTabProps {
  userId: string;
  user: RegistrationData;
  soundEnabled: boolean;
  onBlindMatched: (partner: DiscoverProfile) => void;
  onOpenMessages: (partnerId: string) => void;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onPointsEarned?: () => void;
}

const PREFERENCE_OPTIONS: { id: BlindDatePreference; label: string; icon: string }[] = [
  { id: 'Mulheres', label: 'Mulheres', icon: 'female' },
  { id: 'Homens', label: 'Homens', icon: 'male' },
  { id: 'Ambos', label: 'Ambos', icon: 'diversity_1' },
];

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function playBlindCue(kind: 'found' | 'revealed', enabled: boolean): void {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = kind === 'revealed' ? [523.25, 659.25, 783.99] : [587.33, 740];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = now + idx * 0.09;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.06, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.38);
      if (idx === notes.length - 1) {
        osc.onended = () => {
          void ctx.close();
        };
      }
    });
  } catch {
    // ignore Web Audio restrictions
  }
}

export function BlindDateTab({
  userId,
  user,
  soundEnabled,
  onBlindMatched,
  onOpenMessages,
  onInspectProfile,
  onPointsEarned,
}: BlindDateTabProps) {
  const [phase, setPhase] = useState<BlindDatePhase>('LOBBY');
  const [preference, setPreference] = useState<BlindDatePreference>(
    user.interestedIn || 'Ambos'
  );
  const [waitingCount, setWaitingCount] = useState(0);
  const [loadingCount, setLoadingCount] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const [session, setSession] = useState<BlindDateSessionView | null>(null);
  const [messages, setMessages] = useState<BlindDateMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [submittingReveal, setSubmittingReveal] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(() =>
    Math.floor(Math.random() * BLIND_DATE_QUESTIONS.length)
  );

  const phaseRef = useRef<BlindDatePhase>(phase);
  phaseRef.current = phase;
  const sessionRef = useRef<BlindDateSessionView | null>(session);
  sessionRef.current = session;
  const revealedNotifiedRef = useRef<Set<string>>(new Set());
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const myCity = user.city || 'Maputo';

  const refreshWaitingCount = useCallback(async (pref: BlindDatePreference) => {
    setLoadingCount(true);
    try {
      const res = await fetchBlindDateWaitingCount(pref);
      setWaitingCount(res.count);
      if (res.schemaMissing) setSchemaMissing(true);
    } finally {
      setLoadingCount(false);
    }
  }, []);

  const openSessionRoom = useCallback(
    async (sessionId: string) => {
      const res = await fetchBlindDateSessionView(sessionId, myCity);
      if (res.schemaMissing) {
        setSchemaMissing(true);
        return;
      }
      if (!res.session) return;

      const s = res.session;
      setSession(s);

      if (s.status === 'revealed' && s.partnerProfile) {
        if (!revealedNotifiedRef.current.has(s.id)) {
          revealedNotifiedRef.current.add(s.id);
          onBlindMatched(s.partnerProfile);
          playBlindCue('revealed', soundEnabled);
          void awardKupidoPoints(userId, 'speed_date', `blind_reveal:${s.id}`)
            .then((pts) => {
              if (pts.awardedPoints > 0) onPointsEarned?.();
            })
            .catch(() => undefined);
        }
        setPhase('REVEALED');
        return;
      }

      if (s.status === 'ended') {
        setPhase('ENDED');
        return;
      }

      const msgs = await fetchBlindDateMessages(s.id);
      setMessages(msgs);

      if (phaseRef.current === 'SEARCHING' || phaseRef.current === 'LOBBY') {
        playBlindCue('found', soundEnabled);
      }
      setPhase('CHATTING');
    },
    [myCity, onBlindMatched, onPointsEarned, soundEnabled, userId]
  );

  // Resume active blind chat if already paired, and watch queue count in Lobby
  useEffect(() => {
    let active = true;
    const init = async () => {
      const latest = await fetchLatestActiveBlindDateSession(userId, myCity);
      if (!active) return;
      if (latest.schemaMissing) {
        setSchemaMissing(true);
        return;
      }
      if (latest.session) {
        await openSessionRoom(latest.session.id);
        return;
      }
      await refreshWaitingCount(preference);
    };
    void init();
    return () => {
      active = false;
    };
  }, [userId, myCity, preference, openSessionRoom, refreshWaitingCount]);

  useEffect(() => {
    if (phase !== 'LOBBY') return;
    const timer = window.setInterval(() => {
      void refreshWaitingCount(preference);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [phase, preference, refreshWaitingCount]);

  // Queue pairing heartbeat & Realtime while SEARCHING
  useEffect(() => {
    if (phase !== 'SEARCHING') return;
    let active = true;

    const pollQueue = async () => {
      try {
        const res = await joinBlindDateQueue(userId, preference);
        if (!active) return;
        if (res.schemaMissing) {
          setSchemaMissing(true);
          setPhase('LOBBY');
          return;
        }
        if (res.status === 'matched' && res.sessionId) {
          await openSessionRoom(res.sessionId);
        }
      } catch (err) {
        if (active) {
          setErrorText(err instanceof Error ? err.message : 'Erro na fila às cegas.');
          setPhase('LOBBY');
        }
      }
    };

    const interval = window.setInterval(() => {
      void pollQueue();
    }, 3500);

    const channel = supabase
      .channel(`kupido-blind-queue-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'blind_date_queue',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void pollQueue();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'blind_date_sessions' },
        () => {
          void pollQueue();
        }
      )
      .subscribe();

    return () => {
      active = false;
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [phase, userId, preference, openSessionRoom]);

  // Live session messages + reveal status updates while CHATTING
  useEffect(() => {
    if (!session?.id || (phase !== 'CHATTING' && phase !== 'REVEALED')) return;
    const sessionId = session.id;

    const channel = supabase
      .channel(`kupido-blind-session-${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'blind_date_messages',
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            session_id: string;
            sender_id: string;
            content: string;
            created_at: string;
          };
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            return [
              ...prev,
              {
                id: row.id,
                sessionId: row.session_id,
                senderId: row.sender_id,
                content: row.content,
                createdAt: row.created_at,
              },
            ];
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'blind_date_sessions',
          filter: `id=eq.${sessionId}`,
        },
        () => {
          void openSessionRoom(sessionId);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [session?.id, phase, openSessionRoom]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleEnterArea = async () => {
    setErrorText(null);
    setPhase('SEARCHING');
    try {
      const res = await joinBlindDateQueue(userId, preference);
      if (res.schemaMissing) {
        setSchemaMissing(true);
        setPhase('LOBBY');
        return;
      }
      if (res.status === 'matched' && res.sessionId) {
        await openSessionRoom(res.sessionId);
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível entrar na área às cegas.'
      );
      setPhase('LOBBY');
    }
  };

  const handleLeaveOrCancel = async () => {
    const sid = sessionRef.current?.id || null;
    try {
      await leaveBlindDate(sid);
    } catch {
      // non-blocking cleanup
    }
    setSession(null);
    setMessages([]);
    setDraft('');
    setPhase('LOBBY');
    void refreshWaitingCount(preference);
  };

  const handleSendText = async (textToSend: string) => {
    if (!session || sendingMsg) return;
    const clean = textToSend.trim();
    if (!clean) return;

    setSendingMsg(true);
    setErrorText(null);
    try {
      const msg = await sendBlindDateMessage(session.id, userId, clean);
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setDraft('');
      setShowEmojis(false);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitForm = (e: FormEvent) => {
    e.preventDefault();
    void handleSendText(draft);
  };

  const handleSendQuestion = () => {
    const q = BLIND_DATE_QUESTIONS[questionIndex];
    void handleSendText(`Pergunta às cegas: ${q}`);
    setQuestionIndex((idx) => (idx + 1) % BLIND_DATE_QUESTIONS.length);
  };

  const handleClickReveal = async () => {
    if (!session || submittingReveal) return;
    setSubmittingReveal(true);
    setErrorText(null);
    try {
      const res = await submitBlindDateReveal(session.id);
      if (res.status === 'revealed') {
        await openSessionRoom(session.id);
      } else {
        setSession((prev) => (prev ? { ...prev, myRevealed: true } : prev));
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível registar o teu pedido de revelação.'
      );
    } finally {
      setSubmittingReveal(false);
    }
  };

  const interactionsCount = Math.max(messages.length, session?.totalMessages || 0);
  const canReveal = interactionsCount >= BLIND_DATE_MIN_INTERACTIONS;
  const remainingInteractions = Math.max(0, BLIND_DATE_MIN_INTERACTIONS - interactionsCount);
  const progressPct = Math.min(
    100,
    Math.round((interactionsCount / BLIND_DATE_MIN_INTERACTIONS) * 100)
  );

  return (
    <div className="flex-1 w-full max-w-3xl mx-auto flex flex-col gap-4">
      {schemaMissing && (
        <div
          role="status"
          className="rounded-2xl bg-amber-500/10 dark:bg-amber-400/12 ring-1 ring-amber-500/25 px-4 py-3 text-body-sm text-amber-900 dark:text-amber-100 flex items-start gap-2.5"
        >
          <span className="material-symbols-outlined text-[19px] text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" aria-hidden="true">
            info
          </span>
          <span>
            Para ativar o modo multi-utilizador <strong>Conhecer às cegas</strong>, execute a <strong>secção 19</strong> de <code>supabase/schema.sql</code> no Supabase SQL Editor.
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

      {/* 1. LOBBY */}
      {phase === 'LOBBY' && (
        <section className="surface-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="inline-flex items-center gap-1.5 font-label text-[12px] uppercase tracking-wider text-kupido-pink">
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  visibility_off
                </span>
                <span>Sem foto no início</span>
              </div>
              <h1 className="font-headline text-[24px] sm:text-[28px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
                Conhecer às cegas
              </h1>
            </div>
          </div>

          {/* Preference selection */}
          <div className="flex flex-col gap-2">
            <span className="font-label text-[12px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Quem gostarias de conhecer às cegas?
            </span>
            <div className="grid grid-cols-3 gap-2">
              {PREFERENCE_OPTIONS.map((opt) => {
                const active = preference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPreference(opt.id);
                      void refreshWaitingCount(opt.id);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-2xl font-label text-[13px] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                        : 'bg-black/[0.04] dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface hover:bg-black/[0.08]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {opt.icon}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <div className="font-body text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {loadingCount
                ? 'A verificar pessoas na área às cegas...'
                : waitingCount === 0
                  ? 'Sê o primeiro a entrar na fila agora'
                  : waitingCount === 1
                    ? '1 pessoa compatível à espera agora'
                    : `${waitingCount} pessoas compatíveis à espera agora`}
            </div>

            <button
              type="button"
              onClick={() => void handleEnterArea()}
              className="min-h-[48px] px-6 py-3 rounded-full bg-kupido-pink text-white font-label text-label-md shadow-sm hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                visibility_off
              </span>
              <span>Entrar na área às cegas</span>
            </button>
          </div>
        </section>
      )}

      {/* 2. SEARCHING */}
      {phase === 'SEARCHING' && (
        <section className="surface-card rounded-[28px] p-8 flex flex-col items-center text-center gap-5">
          <div className="w-20 h-20 rounded-full bg-kupido-pink/12 dark:bg-kupido-pink/20 flex items-center justify-center">
            <span className="material-symbols-outlined text-[36px] text-kupido-pink animate-spin" aria-hidden="true">
              autorenew
            </span>
          </div>
          <h2 className="font-headline text-[21px] font-bold text-light-on-surface dark:text-dark-on-surface max-w-md">
            A sortear uma conexão às cegas...
          </h2>
          <button
            type="button"
            onClick={() => void handleLeaveOrCancel()}
            className="min-h-[44px] px-5 py-2 rounded-full bg-black/[0.06] dark:bg-white/[0.1] text-light-on-surface dark:text-dark-on-surface font-label text-label-md cursor-pointer"
          >
            Cancelar espera
          </button>
        </section>
      )}

      {/* 3. CHATTING (Blind Chat — no photo yet) */}
      {phase === 'CHATTING' && session && (
        <section className="surface-card rounded-[28px] overflow-hidden flex flex-col">
          {/* Blind Identity Header */}
          <div className="p-4 sm:p-5 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  aria-hidden="true"
                  className="w-12 h-12 rounded-full bg-gradient-to-br from-[#2E1065] via-[#831843] to-[#E11D48] text-white flex items-center justify-center shrink-0 shadow-xs"
                >
                  <span className="material-symbols-outlined text-[22px]">visibility_off</span>
                </div>
                <div className="min-w-0">
                  <div className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                    {session.blindClue.alias} · {session.blindClue.age} anos
                  </div>
                  <div className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {session.blindClue.city} · {session.blindClue.personality} · {session.blindClue.lookingFor}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleLeaveOrCancel()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[12px] hover:text-rose-600 shrink-0 cursor-pointer"
              >
                Passar e sair
              </button>
            </div>

            {session.blindClue.interests.length > 0 && (
              <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Pistas de interesses: {session.blindClue.interests.join(' · ')}
              </div>
            )}

            {/* Progress bar towards mutual reveal */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 text-[12px] font-label">
                <span className="text-light-on-surface dark:text-dark-on-surface">
                  {canReveal
                    ? 'Sintonia desbloqueada · Já podem revelar os perfis'
                    : 'Progresso para desbloquear revelação'}
                </span>
                <span className="text-kupido-pink tabular-nums">
                  {Math.min(BLIND_DATE_MIN_INTERACTIONS, interactionsCount)}/{BLIND_DATE_MIN_INTERACTIONS} interações
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
                <div
                  className="h-full rounded-full bg-kupido-pink transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Partner wants to reveal alert */}
          {session.partnerRevealed && !session.myRevealed && (
            <div className="bg-kupido-pink/12 dark:bg-kupido-pink/20 px-4 py-3 flex items-center justify-between gap-3">
              <span className="font-label text-[13px] text-kupido-pink">
                O teu par já quer revelar o perfil! Clica em Revelar quando estiveres pronto(a).
              </span>
            </div>
          )}

          {/* Blind Icebreaker Question Card */}
          <div className="px-4 py-3 bg-black/[0.025] dark:bg-white/[0.04] border-b border-black/[0.05] dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="font-label text-[11px] uppercase tracking-wider text-kupido-pink">
                Pergunta às cegas
              </div>
              <p className="font-body text-[13px] text-light-on-surface dark:text-dark-on-surface">
                {BLIND_DATE_QUESTIONS[questionIndex]}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setQuestionIndex((idx) => (idx + 1) % BLIND_DATE_QUESTIONS.length)
                }
                className="min-h-[36px] px-3 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] font-label text-[12px] text-light-on-surface dark:text-dark-on-surface cursor-pointer"
              >
                Outra
              </button>
              <button
                type="button"
                disabled={sendingMsg}
                onClick={handleSendQuestion}
                className="min-h-[36px] px-3.5 py-1 rounded-full bg-kupido-pink text-white font-label text-[12px] cursor-pointer disabled:opacity-50"
              >
                Enviar pergunta
              </button>
            </div>
          </div>

          {/* Messages List */}
          <div className="h-[310px] sm:h-[340px] overflow-y-auto p-4 flex flex-col gap-2.5">
            {messages.length === 0 ? (
              <div className="m-auto text-center max-w-xs flex flex-col items-center gap-2 py-8">
                <span className="material-symbols-outlined text-[30px] text-kupido-pink" aria-hidden="true">
                  forum
                </span>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Sem mensagens ainda
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = msg.senderId === userId;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col max-w-[82%] ${
                      isMine ? 'self-end items-end' : 'self-start items-start'
                    }`}
                  >
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl font-body text-[14px] leading-snug ${
                        isMine
                          ? 'bg-kupido-pink text-white rounded-br-md'
                          : 'bg-black/[0.05] dark:bg-white/[0.09] text-light-on-surface dark:text-dark-on-surface rounded-bl-md'
                      }`}
                    >
                      {msg.content}
                    </div>
                    <span className="mt-1 px-1 text-[10.5px] font-body text-light-outline dark:text-dark-outline tabular-nums">
                      {formatMessageTime(msg.createdAt)}
                    </span>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Emoji Picker + Composer + Reveal Bar */}
          <div className="p-3 sm:p-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-3">
            <ChatEmojiPanel
              open={showEmojis}
              onSelectEmoji={(emoji) => setDraft((prev) => `${prev}${emoji}`)}
              onClose={() => setShowEmojis(false)}
            />

            <form onSubmit={handleSubmitForm} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEmojis((prev) => !prev)}
                aria-label="Inserir emoji"
                className="w-11 h-11 rounded-2xl bg-black/[0.045] dark:bg-white/[0.07] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  mood
                </span>
              </button>

              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Escreve a tua mensagem às cegas..."
                className="flex-1 min-w-0 min-h-[44px] rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] px-4 py-2 font-body text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-kupido-pink/50"
              />

              <button
                type="submit"
                disabled={sendingMsg || !draft.trim()}
                aria-label="Enviar mensagem"
                className="w-11 h-11 rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  send
                </span>
              </button>
            </form>

            {/* Reveal Action Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
              <span className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {session.myRevealed
                  ? 'A aguardar par'
                  : canReveal
                    ? 'Pronto para revelar'
                    : `Faltam ${remainingInteractions} ${
                        remainingInteractions === 1 ? 'interação' : 'interações'
                      }`}
              </span>

              <button
                type="button"
                disabled={!canReveal || session.myRevealed || submittingReveal}
                onClick={() => void handleClickReveal()}
                className={`min-h-[44px] px-5 py-2 rounded-full font-label text-[13.5px] inline-flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer ${
                  session.myRevealed
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-default'
                    : canReveal
                      ? 'bg-kupido-pink text-white shadow-sm hover:brightness-95 active:scale-[0.98]'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-light-outline dark:text-dark-outline cursor-not-allowed'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {session.myRevealed ? 'hourglass_top' : 'visibility'}
                </span>
                <span>
                  {session.myRevealed
                    ? 'A aguardar par...'
                    : submittingReveal
                      ? 'A revelar...'
                      : 'Revelar meu perfil'}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 4. REVEALED */}
      {phase === 'REVEALED' && session?.partnerProfile && (
        <section className="surface-card rounded-[28px] p-6 sm:p-8 text-center flex flex-col items-center gap-5">
          <div className="flex items-center justify-center -space-x-4">
            <ProfileAvatar
              src={user.profilePhoto || null}
              name={user.displayName || user.fullName || 'Tu'}
              className="w-20 h-20 rounded-full ring-4 ring-white dark:ring-[#1E1A26] shadow-md"
            />
            <ProfileAvatar
              src={session.partnerProfile.photoUrl}
              name={session.partnerProfile.name}
              className="w-20 h-20 rounded-full ring-4 ring-kupido-pink shadow-md"
            />
          </div>

          <div className="flex flex-col gap-1.5 max-w-md">
            <span className="font-label text-[12px] uppercase tracking-wider text-kupido-pink">
              Perfis Revelados · Match Confirmado
            </span>
            <h2 className="font-headline text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Conheceste {session.partnerProfile.name}, {session.partnerProfile.age}!
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {session.partnerProfile.city} · A conversa às cegas já foi movida para o vosso chat em Mensagens.
            </p>
            {session.partnerProfile.bio && (
              <p className="font-body text-[13.5px] text-light-on-surface dark:text-dark-on-surface mt-1">
                “{session.partnerProfile.bio}”
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              onClick={() => onInspectProfile(session.partnerProfile!)}
              className="min-h-[44px] px-5 py-2 rounded-full bg-black/[0.06] dark:bg-white/[0.1] text-light-on-surface dark:text-dark-on-surface font-label text-label-md cursor-pointer"
            >
              Ver perfil completo
            </button>
            <button
              type="button"
              onClick={() => onOpenMessages(session.partnerProfile!.id)}
              className="min-h-[44px] px-5 py-2 rounded-full bg-kupido-pink text-white font-label text-label-md shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                chat
              </span>
              <span>Continuar em Mensagens</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setMessages([]);
                setPhase('LOBBY');
                void refreshWaitingCount(preference);
              }}
              className="min-h-[44px] px-5 py-2 rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md cursor-pointer"
            >
              Nova conversa às cegas
            </button>
          </div>
        </section>
      )}

      {/* 5. ENDED */}
      {phase === 'ENDED' && (
        <section className="surface-card rounded-[28px] p-8 text-center flex flex-col items-center gap-4">
          <span className="material-symbols-outlined text-[36px] text-light-outline dark:text-dark-outline" aria-hidden="true">
            visibility_off
          </span>
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Conversa às cegas encerrada
          </h2>
          <button
            type="button"
            onClick={() => {
              setSession(null);
              setMessages([]);
              setPhase('LOBBY');
              void refreshWaitingCount(preference);
            }}
            className="min-h-[44px] px-5 py-2 rounded-full bg-kupido-pink text-white font-label text-label-md cursor-pointer"
          >
            Voltar à área às cegas
          </button>
        </section>
      )}
    </div>
  );
}
