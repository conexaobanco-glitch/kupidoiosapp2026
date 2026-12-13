import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import {
  SPEED_DATING_DURATION_SECONDS,
  SPEED_DATING_EMOJIS,
  SPEED_DATING_ICEBREAKERS,
  SpeedDatingMessage,
  SpeedDatingPreference,
  SpeedDatingSession,
  fetchLatestActiveSpeedDatingSession,
  fetchSpeedDatingMessages,
  fetchSpeedDatingSessionById,
  fetchSpeedDatingWaitingCount,
  joinSpeedDatingQueue,
  leaveSpeedDating,
  sendSpeedDatingMessage,
  submitSpeedDatingDecision,
} from '../../services/speedDatingService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { awardKupidoPoints } from '../../services/roomsService';
import { ProfileAvatar } from './ProfileAvatar';

type SpeedDatingPhase =
  | 'LOBBY'
  | 'SEARCHING'
  | 'CHATTING'
  | 'DECIDING'
  | 'MATCHED'
  | 'ENDED';

interface SpeedDatingTabProps {
  userId: string;
  user: RegistrationData;
  soundEnabled: boolean;
  onSpeedMatched: (partner: DiscoverProfile) => void;
  onOpenMessages: (partnerId: string) => void;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onPointsEarned?: () => void;
}

const PREFERENCE_OPTIONS: { id: SpeedDatingPreference; label: string; icon: string }[] = [
  { id: 'Mulheres', label: 'Mulheres', icon: 'female' },
  { id: 'Homens', label: 'Homens', icon: 'male' },
  { id: 'Ambos', label: 'Ambos', icon: 'diversity_1' },
];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function playSpeedCue(kind: 'found' | 'timeup' | 'matched', enabled: boolean): void {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      kind === 'matched'
        ? [523.25, 659.25, 783.99]
        : kind === 'found'
          ? [587.33, 783.99]
          : [440, 392];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = now + idx * 0.08;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.06, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.36);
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

export function SpeedDatingTab({
  userId,
  user,
  soundEnabled,
  onSpeedMatched,
  onOpenMessages,
  onInspectProfile,
  onPointsEarned,
}: SpeedDatingTabProps) {
  const [phase, setPhase] = useState<SpeedDatingPhase>('LOBBY');
  const [preference, setPreference] = useState<SpeedDatingPreference>(
    user.interestedIn || 'Ambos'
  );
  const [waitingCount, setWaitingCount] = useState<number>(0);
  const [loadingCount, setLoadingCount] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const [session, setSession] = useState<SpeedDatingSession | null>(null);
  const [messages, setMessages] = useState<SpeedDatingMessage[]>([]);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    SPEED_DATING_DURATION_SECONDS
  );
  const [draft, setDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const phaseRef = useRef<SpeedDatingPhase>(phase);
  const sessionRef = useRef<SpeedDatingSession | null>(session);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const matchedNotifiedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const myCity = user.city || 'Maputo';

  const refreshWaitingCount = useCallback(
    async (pref: SpeedDatingPreference) => {
      setLoadingCount(true);
      try {
        const res = await fetchSpeedDatingWaitingCount(pref);
        setWaitingCount(res.count);
        if (res.schemaMissing) setSchemaMissing(true);
      } finally {
        setLoadingCount(false);
      }
    },
    []
  );

  const openSessionRoom = useCallback(
    async (sessionId: string) => {
      const res = await fetchSpeedDatingSessionById(sessionId, userId, myCity);
      if (res.schemaMissing) {
        setSchemaMissing(true);
        return;
      }
      if (!res.session) return;

      const s = res.session;
      setSession(s);

      if (s.status === 'matched') {
        if (!matchedNotifiedRef.current.has(s.id)) {
          matchedNotifiedRef.current.add(s.id);
          onSpeedMatched(s.partnerProfile);
          playSpeedCue('matched', soundEnabled);
        }
        setPhase('MATCHED');
        return;
      }

      if (s.status === 'ended') {
        setPhase('ENDED');
        return;
      }

      const msgs = await fetchSpeedDatingMessages(s.id);
      setMessages(msgs);

      const secsLeft = Math.max(
        0,
        Math.ceil((new Date(s.endsAt).getTime() - Date.now()) / 1000)
      );
      setRemainingSeconds(secsLeft);

      if (s.status === 'deciding' || secsLeft <= 0) {
        setPhase('DECIDING');
      } else {
        if (phaseRef.current === 'SEARCHING' || phaseRef.current === 'LOBBY') {
          playSpeedCue('found', soundEnabled);
        }
        setPhase('CHATTING');
      }
    },
    [userId, myCity, onSpeedMatched, soundEnabled]
  );

  // Initial check: resume an in-progress Speed Dating session if page refreshed, otherwise load queue count
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const activeRes = await fetchLatestActiveSpeedDatingSession(userId, myCity);
      if (cancelled) return;
      if (activeRes.schemaMissing) {
        setSchemaMissing(true);
        return;
      }
      if (activeRes.session) {
        await openSessionRoom(activeRes.session.id);
      } else {
        await refreshWaitingCount(preference);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, myCity]);

  // Refresh waiting count whenever preference changes in LOBBY
  useEffect(() => {
    if (phase !== 'LOBBY') return;
    void refreshWaitingCount(preference);
  }, [phase, preference, refreshWaitingCount]);

  // Remove user from waiting queue only if they leave tab while searching
  useEffect(() => {
    return () => {
      if (phaseRef.current === 'SEARCHING') {
        void leaveSpeedDating(null);
      }
    };
  }, []);

  // Real-time matchmaking while SEARCHING
  useEffect(() => {
    if (phase !== 'SEARCHING') return;

    const channel = supabase
      .channel(`kupido-speed-queue-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'speed_dating_queue',
          filter: `user_id=eq.${userId}`,
        },
        (payload: { new: Record<string, unknown> }) => {
          const row = payload.new as { status?: string; session_id?: string | null };
          if (row?.status === 'matched' && row.session_id) {
            void openSessionRoom(row.session_id);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'speed_dating_sessions',
        },
        (payload: { new: Record<string, unknown> }) => {
          const row = payload.new as { id?: string; user_a?: string; user_b?: string };
          if (row?.id && (row.user_a === userId || row.user_b === userId)) {
            void openSessionRoom(row.id);
          }
        }
      )
      .subscribe();

    // Heartbeat keeps last_seen_at alive and re-checks queue every 4s
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void joinSpeedDatingQueue(userId, preference)
        .then((res) => {
          if (res.status === 'matched' && res.sessionId) {
            void openSessionRoom(res.sessionId);
          }
        })
        .catch(() => undefined);
    }, 4000);

    return () => {
      window.clearInterval(heartbeat);
      void supabase.removeChannel(channel);
    };
  }, [phase, userId, preference, openSessionRoom]);

  // Synchronized 2-minute countdown timer during CHATTING
  useEffect(() => {
    if (phase !== 'CHATTING' || !session) return;

    const tick = () => {
      const left = Math.max(
        0,
        Math.ceil((new Date(session.endsAt).getTime() - Date.now()) / 1000)
      );
      setRemainingSeconds(left);
      if (left <= 0) {
        playSpeedCue('timeup', soundEnabled);
        setPhase('DECIDING');
      }
    };

    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [phase, session, soundEnabled]);

  // Real-time messages and session state updates during CHATTING / DECIDING
  useEffect(() => {
    if (!session || (phase !== 'CHATTING' && phase !== 'DECIDING')) return;

    const activeSessionId = session.id;
    const channel = supabase
      .channel(`kupido-speed-session-${activeSessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'speed_dating_messages',
          filter: `session_id=eq.${activeSessionId}`,
        },
        (payload: { new: Record<string, unknown> }) => {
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
          table: 'speed_dating_sessions',
          filter: `id=eq.${activeSessionId}`,
        },
        (payload: { new: Record<string, unknown> }) => {
          const row = payload.new as {
            status?: 'active' | 'deciding' | 'matched' | 'ended';
            decision_a?: 'like' | 'pass' | null;
            decision_b?: 'like' | 'pass' | null;
            created_match_id?: string | null;
          };
          const current = sessionRef.current;
          if (!current) return;
          const isUserA = current.userA === userId;
          const myDec = isUserA ? row.decision_a ?? null : row.decision_b ?? null;
          const partnerDec = isUserA ? row.decision_b ?? null : row.decision_a ?? null;

          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  status: row.status || prev.status,
                  myDecision: myDec,
                  partnerDecision: partnerDec,
                  createdMatchId: row.created_match_id ?? prev.createdMatchId,
                  partnerProfile: row.created_match_id
                    ? { ...prev.partnerProfile, matchId: row.created_match_id }
                    : prev.partnerProfile,
                }
              : prev
          );

          if (row.status === 'matched') {
            if (!matchedNotifiedRef.current.has(activeSessionId)) {
              matchedNotifiedRef.current.add(activeSessionId);
              onSpeedMatched({
                ...current.partnerProfile,
                matchId: row.created_match_id || current.partnerProfile.matchId,
              });
              playSpeedCue('matched', soundEnabled);
            }
            setPhase('MATCHED');
          } else if (row.status === 'ended') {
            setPhase('ENDED');
          }
        }
      )
      .subscribe();

    // Poll fallback while waiting for partner's final decision
    const decisionPoll =
      phase === 'DECIDING'
        ? window.setInterval(() => {
            void openSessionRoom(activeSessionId);
          }, 3500)
        : null;

    return () => {
      if (decisionPoll !== null) window.clearInterval(decisionPoll);
      void supabase.removeChannel(channel);
    };
  }, [session?.id, phase, userId, onSpeedMatched, soundEnabled, openSessionRoom]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleStartSearch = async (overridePref?: SpeedDatingPreference) => {
    const targetPref = overridePref || preference;
    setErrorText(null);
    setSession(null);
    setMessages([]);
    setDraft('');
    setShowEmojis(false);
    setPhase('SEARCHING');

    try {
      const res = await joinSpeedDatingQueue(userId, targetPref);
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
        err instanceof Error
          ? err.message
          : 'Não foi possível entrar na fila do Speed Dating.'
      );
      setPhase('LOBBY');
    }
  };

  const handleCancelSearch = async () => {
    setPhase('LOBBY');
    try {
      await leaveSpeedDating(null);
    } catch {
      // ignore cleanup errors
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!session || sendingMsg || remainingSeconds <= 0) return;
    const text = draft.trim();
    if (!text) return;

    setSendingMsg(true);
    setErrorText(null);
    try {
      const saved = await sendSpeedDatingMessage(session.id, userId, text);
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      setDraft('');
      setShowEmojis(false);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível enviar a mensagem.'
      );
    } finally {
      setSendingMsg(false);
    }
  };

  const handleDecision = async (decision: 'like' | 'pass', autoRequeueOnPass = false) => {
    if (!session || submittingDecision) return;
    setSubmittingDecision(true);
    setErrorText(null);

    try {
      const res = await submitSpeedDatingDecision(session.id, decision);
      const isUserA = session.userA === userId;
      const updatedSession: SpeedDatingSession = {
        ...session,
        status: res.status,
        myDecision: isUserA ? res.decisionA : res.decisionB,
        partnerDecision: isUserA ? res.decisionB : res.decisionA,
        createdMatchId: res.matchId,
        partnerProfile: res.matchId
          ? { ...session.partnerProfile, matchId: res.matchId }
          : session.partnerProfile,
      };
      setSession(updatedSession);

      void awardKupidoPoints(userId, 'speed_date', `speed_date:${session.id}`).then((ptsRes) => {
        if (ptsRes.awardedPoints > 0) {
          onPointsEarned?.();
        }
      });

      if (res.status === 'matched') {
        if (!matchedNotifiedRef.current.has(session.id)) {
          matchedNotifiedRef.current.add(session.id);
          onSpeedMatched(updatedSession.partnerProfile);
          playSpeedCue('matched', soundEnabled);
        }
        setPhase('MATCHED');
      } else if (decision === 'pass' || res.status === 'ended') {
        if (autoRequeueOnPass) {
          await handleStartSearch();
        } else {
          setPhase('ENDED');
        }
      } else {
        setPhase('DECIDING');
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível registar a sua decisão.'
      );
    } finally {
      setSubmittingDecision(false);
    }
  };

  const timeProgressPct = useMemo(
    () =>
      Math.max(
        0,
        Math.min(100, Math.round((remainingSeconds / SPEED_DATING_DURATION_SECONDS) * 100))
      ),
    [remainingSeconds]
  );

  const isLowTime = remainingSeconds <= 20;

  return (
    <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full gap-4">
      {schemaMissing && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-500/12 border border-amber-500/25 px-4 py-3 text-light-on-surface dark:text-dark-on-surface flex flex-col gap-1"
        >
          <span className="font-label text-label-md text-amber-700 dark:text-amber-300">
            Atualização SQL pendente no Supabase
          </span>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Execute o script atualizado de <code className="font-mono">supabase/schema.sql</code> no
            SQL Editor do Supabase para ativar o Speed Dating em tempo real.
          </p>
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
            className="cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* 1. LOBBY */}
      {phase === 'LOBBY' && (
        <section
          aria-label="Speed Dating"
          className="surface-card-lg rounded-[28px] p-6 sm:p-8 flex flex-col gap-6 relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-kupido-pink/12 blur-3xl"
          />

          <div className="relative z-10 flex flex-col items-center text-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-kupido-pink text-white shadow-lg flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]" aria-hidden="true">
                timer
              </span>
            </div>

            <h1 className="font-headline text-[26px] sm:text-[30px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface text-balance">
              Speed Dating ❤️
            </h1>
          </div>

          {/* Preference selector: Homens / Mulheres / Ambos */}
          <div className="relative z-10 flex flex-col gap-2.5 max-w-md mx-auto w-full">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface text-center">
              Quem queres conhecer agora?
            </span>
            <div
              role="radiogroup"
              aria-label="Preferência de género para Speed Dating"
              className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]"
            >
              {PREFERENCE_OPTIONS.map((opt) => {
                const selected = preference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPreference(opt.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl font-label text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-white dark:bg-[#2A2633] text-kupido-pink shadow-xs'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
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


          {/* Live queue availability bar */}
          <div className="relative z-10 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0 flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-kupido-pink shrink-0" aria-hidden="true">
                group
              </span>
              <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                {waitingCount > 0
                  ? `${waitingCount} ${
                      waitingCount === 1
                        ? 'pessoa compatível à espera na fila neste momento'
                        : 'pessoas compatíveis à espera na fila neste momento'
                    }`
                  : 'Ainda ninguém na fila com este filtro — entra para ser o primeiro a emparelhar.'}
              </span>
            </div>
            <button
              type="button"
              disabled={loadingCount}
              onClick={() => void refreshWaitingCount(preference)}
              aria-label="Atualizar fila de Speed Dating"
              className="w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-white/[0.14] shrink-0 cursor-pointer"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  loadingCount ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              >
                refresh
              </span>
            </button>
          </div>

          <div className="relative z-10 flex justify-center">
            <button
              type="button"
              onClick={() => void handleStartSearch()}
              className="w-full sm:w-auto sm:min-w-[280px] py-3.5 px-8 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-lg shadow-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                bolt
              </span>
              <span>Entrar no Speed Dating</span>
            </button>
          </div>
        </section>
      )}

      {/* 2. SEARCHING */}
      {phase === 'SEARCHING' && (
        <section
          aria-label="A procurar pessoa disponível"
          className="surface-card-lg rounded-[28px] p-8 sm:p-10 flex flex-col items-center text-center gap-6"
        >
          <div className="relative flex items-center justify-center w-32 h-32">
            <span className="absolute inset-0 rounded-full border border-kupido-pink/20 animate-ping" />
            <span className="absolute inset-3 rounded-full border-2 border-kupido-pink/30" />
            <ProfileAvatar
              src={user.profilePhoto}
              name={user.displayName || user.fullName || 'K'}
              className="relative w-20 h-20 rounded-full ring-4 ring-white dark:ring-[#18151D] shadow-md"
            />
          </div>

          <div className="flex flex-col gap-1.5 max-w-md">
            <h2 className="font-headline text-[22px] sm:text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface">
              A procurar alguém disponível...
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Filtro: <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">{preference}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCancelSearch()}
            className="px-6 py-3 min-h-[44px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
          >
            Cancelar procura
          </button>
        </section>
      )}

      {/* 3. CHATTING (2-MINUTE LIVE SESSION) */}
      {phase === 'CHATTING' && session && (
        <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 gap-4 lg:gap-5">
          {/* Partner Info Sidebar (Desktop) & Compact Header (Mobile) */}
          <aside className="lg:col-span-4 flex flex-col gap-3">
            <div className="surface-card rounded-[24px] p-4 sm:p-5 flex lg:flex-col items-center lg:items-stretch gap-3.5">
              <button
                type="button"
                onClick={() => onInspectProfile(session.partnerProfile)}
                className="flex items-center lg:flex-col lg:text-center gap-3 flex-1 min-w-0 text-left cursor-pointer group"
              >
                <ProfileAvatar
                  src={session.partnerProfile.photoUrl}
                  name={session.partnerProfile.name}
                  className="w-14 h-14 lg:w-24 lg:h-24 rounded-full ring-2 ring-kupido-pink/35 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-headline text-[17px] lg:text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface truncate group-hover:text-kupido-pink transition-colors">
                    {session.partnerProfile.name}, {session.partnerProfile.age}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {session.partnerProfile.city} · {session.partnerProfile.profession}
                  </p>
                </div>
              </button>

              {session.partnerProfile.interests.length > 0 && (
                <p className="hidden lg:block font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                  {session.partnerProfile.interests.slice(0, 4).join(' · ')}
                </p>
              )}

              <div className="flex lg:flex-col gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onInspectProfile(session.partnerProfile)}
                  className="px-3.5 py-2 min-h-[40px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Ver perfil
                </button>
                <button
                  type="button"
                  disabled={submittingDecision}
                  onClick={() => void handleDecision('pass', true)}
                  className="px-3.5 py-2 min-h-[40px] rounded-full bg-black/[0.05] dark:bg-white/[0.06] text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm hover:text-light-error dark:hover:text-dark-error transition-colors cursor-pointer whitespace-nowrap"
                >
                  Passar agora
                </button>
              </div>
            </div>
          </aside>

          {/* 2-Minute Live Chat Window */}
          <section
            aria-label="Conversa de Speed Dating"
            className="lg:col-span-8 surface-card rounded-[24px] flex flex-col overflow-hidden min-h-[430px] max-h-[68dvh] lg:max-h-[620px]"
          >
            {/* Synchronized Countdown Header */}
            <div className="px-4 sm:px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-2 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`material-symbols-outlined text-[20px] shrink-0 ${
                      isLowTime ? 'text-light-error dark:text-dark-error' : 'text-kupido-pink'
                    }`}
                    aria-hidden="true"
                  >
                    timer
                  </span>
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {isLowTime ? 'Últimos segundos!' : 'Ronda rápida de 2 minutos'}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`font-mono text-[18px] font-bold tabular-nums ${
                      isLowTime ? 'text-light-error dark:text-dark-error' : 'text-kupido-pink'
                    }`}
                  >
                    {formatCountdown(remainingSeconds)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPhase('DECIDING')}
                    className="px-3 py-1.5 min-h-[34px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-[11.5px] hover:bg-light-surface-container cursor-pointer whitespace-nowrap"
                  >
                    Decidir já
                  </button>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isLowTime ? 'bg-light-error dark:bg-dark-error' : 'bg-kupido-pink'
                  }`}
                  style={{ width: `${timeProgressPct}%` }}
                />
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 flex flex-col gap-2.5">
              {messages.length === 0 ? (
                <div className="my-auto flex flex-col items-center text-center gap-3 py-4">
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm">
                    Sugestões:
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 max-w-md">
                    {SPEED_DATING_ICEBREAKERS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => {
                          setDraft(prompt);
                          inputRef.current?.focus();
                        }}
                        className="px-3.5 py-2 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface font-body text-[12.5px] hover:bg-light-surface-container dark:hover:bg-white/[0.12] transition-colors cursor-pointer text-left"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.senderId === userId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col max-w-[82%] ${
                        isMe ? 'self-end items-end' : 'self-start items-start'
                      }`}
                    >
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl font-body text-body-md break-words ${
                          isMe
                            ? 'bg-kupido-pink text-white rounded-br-sm'
                            : 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface rounded-bl-sm'
                        }`}
                      >
                        {msg.content}
                      </div>
                      <span className="font-body text-[10.5px] text-light-outline dark:text-dark-outline mt-0.5 px-1 tabular-nums">
                        {formatMessageTime(msg.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Emoji Quick Bar */}
            {showEmojis && (
              <div className="px-4 py-2 border-t border-black/[0.05] dark:border-white/[0.08] flex flex-wrap gap-1.5 bg-light-surface-container-low/60 dark:bg-white/[0.03]">
                {SPEED_DATING_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setDraft((prev) => `${prev}${emoji}`);
                      inputRef.current?.focus();
                    }}
                    className="w-9 h-9 rounded-xl hover:bg-white dark:hover:bg-white/[0.1] text-[18px] flex items-center justify-center cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* Input Bar */}
            <form
              onSubmit={(e) => void handleSendMessage(e)}
              className="p-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() => setShowEmojis((v) => !v)}
                aria-label="Inserir emoji"
                className="w-11 h-11 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center hover:bg-light-surface-container shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  sentiment_satisfied
                </span>
              </button>
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={800}
                placeholder={`Escreve para ${session.partnerProfile.name.split(' ')[0]}...`}
                className="flex-1 min-w-0 h-11 px-4 rounded-full bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface font-body text-body-md placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-kupido-pink/35"
              />
              <button
                type="submit"
                disabled={sendingMsg || !draft.trim()}
                aria-label="Enviar mensagem"
                className="w-11 h-11 rounded-full bg-kupido-pink text-white flex items-center justify-center shadow-sm hover:brightness-95 disabled:opacity-45 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  send
                </span>
              </button>
            </form>
          </section>
        </div>
      )}

      {/* 4. DECIDING (TIME UP -> CONTINUE / LIKE OR PASS) */}
      {phase === 'DECIDING' && session && (
        <section
          aria-label="Decisão após Speed Dating"
          className="surface-card-lg rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-5 max-w-lg mx-auto w-full"
        >
          <ProfileAvatar
            src={session.partnerProfile.photoUrl}
            name={session.partnerProfile.name}
            className="w-24 h-24 rounded-full ring-4 ring-kupido-pink/25 shadow-md"
          />

          <div className="flex flex-col gap-1.5">
            <h2 className="font-headline text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface text-balance">
              {session.myDecision === 'like'
                ? `À espera de ${session.partnerProfile.name.split(' ')[0]}...`
                : 'O tempo terminou!'}
            </h2>
            {session.myDecision !== 'like' && (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {session.partnerProfile.name.split(' ')[0]}, {session.partnerProfile.age}
              </p>
            )}
          </div>

          {session.myDecision === 'like' ? (
            <div className="flex flex-col items-center gap-3 w-full">
              <div className="inline-flex items-center gap-2 text-kupido-pink font-label text-label-md">
                <span className="material-symbols-outlined text-[20px] animate-spin" aria-hidden="true">
                  progress_activity
                </span>
                <span>A aguardar decisão mútua</span>
              </div>
              <button
                type="button"
                disabled={submittingDecision}
                onClick={() => void handleDecision('pass', true)}
                className="px-6 py-3 min-h-[44px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container cursor-pointer"
              >
                Passar para outra pessoa
              </button>
            </div>
          ) : (
            <div className="w-full flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                disabled={submittingDecision}
                onClick={() => void handleDecision('pass', true)}
                className="flex-1 py-3.5 px-5 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  skip_next
                </span>
                <span>Passar para outro</span>
              </button>
              <button
                type="button"
                disabled={submittingDecision}
                onClick={() => void handleDecision('like')}
                className="flex-1 py-3.5 px-5 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined material-symbols-filled text-[20px]" aria-hidden="true">
                  favorite
                </span>
                <span>Continuar conversa</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* 5. MATCHED */}
      {phase === 'MATCHED' && session && (
        <section
          aria-label="Match criado no Speed Dating"
          className="surface-card-lg rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-6 max-w-lg mx-auto w-full relative overflow-hidden"
        >
          <div className="flex items-center justify-center -space-x-4 pt-2">
            <ProfileAvatar
              src={user.profilePhoto}
              name={user.displayName || user.fullName || 'Você'}
              className="w-20 h-20 rounded-full ring-4 ring-white dark:ring-[#18151D] shadow-lg"
            />
            <div className="w-10 h-10 rounded-full bg-kupido-pink text-white flex items-center justify-center z-10 shadow-md ring-2 ring-white dark:ring-[#18151D]">
              <span className="material-symbols-outlined material-symbols-filled text-[20px]" aria-hidden="true">
                favorite
              </span>
            </div>
            <ProfileAvatar
              src={session.partnerProfile.photoUrl}
              name={session.partnerProfile.name}
              className="w-20 h-20 rounded-full ring-4 ring-white dark:ring-[#18151D] shadow-lg"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-headline text-[26px] font-bold text-light-on-surface dark:text-dark-on-surface text-balance">
              Match criado! ❤️
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              Tu e <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">{session.partnerProfile.name}</span>{' '}
              escolheram continuar a conversa. A conversa dos 2 minutos já está pronta nas vossas
              Mensagens.
            </p>
          </div>

          <div className="w-full flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onOpenMessages(session.partnerProfile.id)}
              className="flex-1 py-3.5 px-6 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                chat_bubble
              </span>
              <span>Continuar em Mensagens</span>
            </button>
            <button
              type="button"
              onClick={() => void handleStartSearch()}
              className="py-3.5 px-5 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
            >
              Nova ronda
            </button>
          </div>
        </section>
      )}

      {/* 6. ENDED */}
      {phase === 'ENDED' && (
        <section
          aria-label="Ronda encerrada"
          className="surface-card-lg rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-5 max-w-lg mx-auto w-full"
        >
          <div className="w-14 h-14 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface flex items-center justify-center">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
              waving_hand
            </span>
          </div>

          <h2 className="font-headline text-[22px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Ronda encerrada
          </h2>

          <div className="w-full flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => void handleStartSearch()}
              className="flex-1 py-3.5 px-6 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                bolt
              </span>
              <span>Procurar outra pessoa</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setPhase('LOBBY');
              }}
              className="py-3.5 px-5 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
            >
              Alterar preferências
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
