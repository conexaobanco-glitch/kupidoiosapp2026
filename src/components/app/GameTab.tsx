import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COMPAT_GAME_QUESTIONS,
  GAME_MATCH_THRESHOLD,
  GameCompatibilityHighlight,
  GameCompatibilityScore,
} from '../../data/compatGameQuestions';
import { getTodayDateKey } from '../../data/momentsData';
import { supabase } from '../../lib/supabase';
import {
  fetchActiveGamePlayersCount,
  fetchMyGameSession,
  fetchPartnerGameScore,
  findAndMatchGamePartner,
  saveMyGameSession,
} from '../../services/kupidoService';
import { awardKupidoPoints } from '../../services/roomsService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { ProfileAvatar } from './ProfileAvatar';
import { TruthOrDareGame } from './TruthOrDareGame';
import { ZodiacMatchGame } from './ZodiacMatchGame';

type GameHubMode = 'sintonia' | 'zodiac' | 'truth_or_dare';

type GameState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'CALCULATING'
  | 'MATCH_FOUND'
  | 'WAITING_PARTNER'
  | 'LOW_COMPAT';

interface GameTabProps {
  userId: string;
  user: RegistrationData;
  matches: DiscoverProfile[];
  soundEnabled: boolean;
  onGameMatched: (partner: DiscoverProfile) => void;
  onOpenMessages: (matchId: string) => void;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onPointsEarned?: () => void;
}

function playGameCue(type: 'pick' | 'match' | 'finish', enabled: boolean): void {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'pick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.08);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
      osc.onended = () => {
        void ctx.close();
      };
      return;
    }

    if (type === 'finish') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.18);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
      osc.onended = () => {
        void ctx.close();
      };
      return;
    }

    // Celebratory two-note chord on match
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = now + idx * 0.07;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.07, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.44);
      if (idx === freqs.length - 1) {
        osc.onended = () => {
          void ctx.close();
        };
      }
    });
  } catch {
    // ignore Web Audio autoplay restrictions
  }
}

export function GameTab({
  userId,
  user,
  matches,
  soundEnabled,
  onGameMatched,
  onOpenMessages,
  onInspectProfile,
  onPointsEarned,
}: GameTabProps) {
  const [activeGameMode, setActiveGameMode] = useState<GameHubMode>('sintonia');
  const [todInTable, setTodInTable] = useState(false);
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [roundIndex, setRoundIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [savedAnswers, setSavedAnswers] = useState<Record<string, string> | null>(null);
  const [justPickedOption, setJustPickedOption] = useState<string | null>(null);

  const [activePlayersCount, setActivePlayersCount] = useState(0);
  const [matchedPartner, setMatchedPartner] = useState<DiscoverProfile | null>(null);
  const [matchScore, setMatchScore] = useState<GameCompatibilityScore | null>(null);
  const [bestLowPercentage, setBestLowPercentage] = useState(0);
  const [animatedPct, setAnimatedPct] = useState(0);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [checkingLive, setCheckingLive] = useState(false);

  const advanceTimerRef = useRef<number | null>(null);
  const baselineMatchIdsRef = useRef<Set<string>>(new Set(matches.map((m) => m.id)));

  const matchedIds = useMemo(() => new Set(matches.map((m) => m.id)), [matches]);
  const currentQuestion = COMPAT_GAME_QUESTIONS[roundIndex] || COMPAT_GAME_QUESTIONS[0];
  const myFirstName = (user.displayName || user.fullName || 'Você').trim().split(' ')[0];

  const loadLobbyState = useCallback(async () => {
    try {
      const [sessionRes, countRes] = await Promise.all([
        fetchMyGameSession(userId),
        fetchActiveGamePlayersCount(userId, user, matchedIds),
      ]);
      if (sessionRes.answers) {
        setSavedAnswers(sessionRes.answers);
      }
      setActivePlayersCount(countRes.count);
      if (sessionRes.schemaMissing || countRes.schemaMissing) {
        setSchemaMissing(true);
      }
    } catch {
      // keep lobby usable even on transient network hiccup
    }
  }, [userId, user, matchedIds]);

  useEffect(() => {
    void loadLobbyState();
  }, [loadLobbyState]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  // Animate circular percentage gauge smoothly when a match is found
  useEffect(() => {
    if (gameState !== 'MATCH_FOUND' || !matchScore) {
      setAnimatedPct(0);
      return;
    }
    const target = matchScore.percentage;
    let current = 0;
    const step = Math.max(1, Math.ceil(target / 24));
    const interval = window.setInterval(() => {
      current = Math.min(target, current + step);
      setAnimatedPct(current);
      if (current >= target) {
        window.clearInterval(interval);
      }
    }, 22);
    return () => window.clearInterval(interval);
  }, [gameState, matchScore]);

  const evaluateGameRound = useCallback(
    async (completedAnswers: Record<string, string>, showCalculatingDelay: boolean) => {
      setErrorText(null);
      if (showCalculatingDelay) {
        setGameState('CALCULATING');
      } else {
        setCheckingLive(true);
      }

      try {
        const startedAt = Date.now();
        const saveRes = await saveMyGameSession(userId, completedAnswers);
        setSavedAnswers(completedAnswers);

        void awardKupidoPoints(userId, 'quiz', `game_quiz:${getTodayDateKey()}`).then((res) => {
          if (res.awardedPoints > 0) {
            onPointsEarned?.();
          }
        });

        const resolution = await findAndMatchGamePartner(
          userId,
          completedAnswers,
          user,
          matchedIds
        );

        if (showCalculatingDelay) {
          const elapsed = Date.now() - startedAt;
          if (elapsed < 700) {
            await new Promise((resolve) => window.setTimeout(resolve, 700 - elapsed));
          }
        }

        if (saveRes.schemaMissing || resolution.schemaMissing) {
          setSchemaMissing(true);
        } else {
          setSchemaMissing(false);
        }

        setActivePlayersCount(resolution.activePlayersCount);

        if (resolution.matchedPartner && resolution.score) {
          setMatchedPartner(resolution.matchedPartner);
          setMatchScore(resolution.score);
          baselineMatchIdsRef.current = new Set([
            ...Array.from(matchedIds),
            resolution.matchedPartner.id,
          ]);
          onGameMatched(resolution.matchedPartner);
          playGameCue('match', soundEnabled);
          setGameState('MATCH_FOUND');
          return;
        }

        if (resolution.activePlayersCount > 0 && resolution.bestPercentage > 0) {
          setBestLowPercentage(resolution.bestPercentage);
          setGameState('LOW_COMPAT');
        } else {
          setGameState('WAITING_PARTNER');
        }
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : 'Não foi possível procurar jogadores compatíveis neste momento.'
        );
        setGameState('WAITING_PARTNER');
      } finally {
        setCheckingLive(false);
      }
    },
    [userId, user, matchedIds, onGameMatched, soundEnabled, onPointsEarned]
  );

  // Realtime listener while waiting for another player to finish playing
  useEffect(() => {
    if (gameState !== 'WAITING_PARTNER' && gameState !== 'LOW_COMPAT') return;
    const activeAnswers = Object.keys(answers).length > 0 ? answers : savedAnswers;
    if (!activeAnswers || Object.keys(activeAnswers).length === 0) return;

    const channel = supabase
      .channel(`kupido-game-wait-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_sessions' },
        (payload: { new: Record<string, unknown> }) => {
          const row = payload.new as { user_id?: string };
          if (row?.user_id && row.user_id !== userId) {
            void evaluateGameRound(activeAnswers, false);
          }
        }
      )
      .subscribe();

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void evaluateGameRound(activeAnswers, false);
      }
    }, 6000);

    return () => {
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [gameState, answers, savedAnswers, userId, evaluateGameRound]);

  // Also detect if another player matched with us directly via `matches` while waiting
  useEffect(() => {
    if (gameState !== 'WAITING_PARTNER' && gameState !== 'LOW_COMPAT') return;
    const newlyAddedPartner = matches.find((m) => !baselineMatchIdsRef.current.has(m.id));
    if (!newlyAddedPartner) return;

    const activeAnswers = Object.keys(answers).length > 0 ? answers : savedAnswers;
    if (!activeAnswers) return;

    baselineMatchIdsRef.current.add(newlyAddedPartner.id);
    let cancelled = false;

    void fetchPartnerGameScore(activeAnswers, user, newlyAddedPartner).then((score) => {
      if (cancelled || !score) return;
      if (score.percentage >= GAME_MATCH_THRESHOLD) {
        setMatchedPartner(newlyAddedPartner);
        setMatchScore(score);
        playGameCue('match', soundEnabled);
        setGameState('MATCH_FOUND');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [matches, gameState, answers, savedAnswers, user, soundEnabled]);

  const startNewGame = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    baselineMatchIdsRef.current = new Set(matches.map((m) => m.id));
    setAnswers({});
    setRoundIndex(0);
    setJustPickedOption(null);
    setMatchedPartner(null);
    setMatchScore(null);
    setBestLowPercentage(0);
    setErrorText(null);
    setGameState('PLAYING');
  };

  const handleSelectOption = (optionId: string) => {
    if (justPickedOption !== null) return;
    const nextAnswers = { ...answers, [currentQuestion.id]: optionId };
    setAnswers(nextAnswers);
    setJustPickedOption(optionId);
    const isLastRound = roundIndex >= COMPAT_GAME_QUESTIONS.length - 1;
    playGameCue(isLastRound ? 'finish' : 'pick', soundEnabled);

    advanceTimerRef.current = window.setTimeout(() => {
      setJustPickedOption(null);
      if (isLastRound) {
        baselineMatchIdsRef.current = new Set(matches.map((m) => m.id));
        void evaluateGameRound(nextAnswers, true);
      } else {
        setRoundIndex((prev) => prev + 1);
      }
    }, 180);
  };

  const handleCheckWithSavedAnswers = () => {
    if (!savedAnswers) return;
    baselineMatchIdsRef.current = new Set(matches.map((m) => m.id));
    setAnswers(savedAnswers);
    void evaluateGameRound(savedAnswers, true);
  };

  const renderHighlights = (highlights: GameCompatibilityHighlight[]) => {
    if (highlights.length === 0) return null;
    return (
      <div className="w-full rounded-2xl bg-light-surface-container-low dark:bg-white/[0.05] p-4 flex flex-col gap-2.5 text-left">
        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Onde vocês combinaram
        </span>
        <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.08]">
          {highlights.slice(0, 4).map((item) => (
            <div
              key={item.questionId}
              className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-label text-[12px] text-light-outline dark:text-dark-outline">
                  {item.topic}
                </div>
                <div className="font-body text-body-sm font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                  {item.label}
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 font-label text-[11px] shrink-0 ${
                  item.exactMatch
                    ? 'text-kupido-pink'
                    : 'text-light-tertiary dark:text-dark-tertiary'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {item.exactMatch ? 'favorite' : 'check_circle'}
                </span>
                {item.exactMatch ? 'Idêntico' : 'Afinidade'}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const gaugeRadius = 46;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const gaugeOffset = gaugeCircumference * (1 - animatedPct / 100);

  const showHubSwitcher =
    (activeGameMode === 'sintonia' && gameState === 'TITLE_MENU') ||
    activeGameMode === 'zodiac' ||
    (activeGameMode === 'truth_or_dare' && !todInTable);

  return (
    <div
      className={`flex-1 flex flex-col mx-auto w-full gap-4 ${
        activeGameMode === 'truth_or_dare' ? 'max-w-4xl' : 'max-w-2xl'
      }`}
    >
      {showHubSwitcher && (
        <div
          role="tablist"
          aria-label="Escolher jogo do Kupido"
          className="surface-card rounded-full p-1.5 grid grid-cols-3 gap-1 max-w-2xl mx-auto w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeGameMode === 'sintonia'}
            onClick={() => setActiveGameMode('sintonia')}
            className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-full font-label text-[12px] sm:text-label-md inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeGameMode === 'sintonia'
                ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
              favorite
            </span>
            <span className="truncate">Sintonia</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeGameMode === 'zodiac'}
            onClick={() => setActiveGameMode('zodiac')}
            className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-full font-label text-[12px] sm:text-label-md inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeGameMode === 'zodiac'
                ? 'bg-kupido-pink text-white shadow-xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
              stars
            </span>
            <span className="truncate">Signos</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeGameMode === 'truth_or_dare'}
            onClick={() => setActiveGameMode('truth_or_dare')}
            className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-full font-label text-[12px] sm:text-label-md inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeGameMode === 'truth_or_dare'
                ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
              casino
            </span>
            <span className="truncate">Verdade/Conseq.</span>
          </button>
        </div>
      )}

      {activeGameMode === 'truth_or_dare' ? (
        <TruthOrDareGame
          userId={userId}
          user={user}
          soundEnabled={soundEnabled}
          onInspectProfile={onInspectProfile}
          onActiveTableChange={setTodInTable}
          onPointsEarned={onPointsEarned}
        />
      ) : activeGameMode === 'zodiac' ? (
        <ZodiacMatchGame
          userId={userId}
          user={user}
          matches={matches}
          soundEnabled={soundEnabled}
          onGameMatched={onGameMatched}
          onOpenMessages={onOpenMessages}
          onInspectProfile={onInspectProfile}
          onPointsEarned={onPointsEarned}
        />
      ) : (
        <>
          {gameState === 'TITLE_MENU' && (
        <section
          aria-label="Jogo Sintonia Kupido"
          className="surface-card-lg rounded-[28px] p-6 sm:p-8 flex flex-col gap-6 relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-kupido-pink/12 blur-3xl"
          />

          <div className="relative z-10 flex flex-col items-center text-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-kupido-pink text-white shadow-lg flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]" aria-hidden="true">
                sports_esports
              </span>
            </div>

            <h1 className="font-headline text-[26px] sm:text-[30px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Sintonia Kupido
            </h1>
          </div>

          {/* Real player pool status (no fake bot numbers) */}
          <div className="relative z-10 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  activePlayersCount > 0 ? 'bg-light-tertiary dark:bg-dark-tertiary' : 'bg-kupido-pink'
                }`}
                aria-hidden="true"
              />
              <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                {activePlayersCount > 0
                  ? `${activePlayersCount} ${
                      activePlayersCount === 1
                        ? 'jogador compatível já participou'
                        : 'jogadores compatíveis já participaram'
                    }`
                  : 'Ainda sem outros jogadores compatíveis nesta ronda — joga para entrar na lista.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadLobbyState()}
              aria-label="Atualizar jogadores do jogo"
              className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-white/[0.14] shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                refresh
              </span>
            </button>
          </div>

          <div className="relative z-10 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={startNewGame}
              className="flex-1 py-3.5 px-6 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                play_arrow
              </span>
              <span>{savedAnswers ? 'Jogar nova ronda' : 'Jogar agora'}</span>
            </button>

            {savedAnswers && (
              <button
                type="button"
                onClick={handleCheckWithSavedAnswers}
                className="py-3.5 px-5 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  person_search
                </span>
                <span>Procurar match agora</span>
              </button>
            )}
          </div>
        </section>
      )}

      {gameState === 'PLAYING' && (
        <section
          aria-label={`Carta ${roundIndex + 1} de ${COMPAT_GAME_QUESTIONS.length}`}
          className="surface-card-lg rounded-[28px] p-5 sm:p-7 flex flex-col gap-5"
        >
          {/* Compact Game HUD */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (roundIndex > 0) {
                    setRoundIndex((prev) => prev - 1);
                  } else {
                    setGameState('TITLE_MENU');
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_back
                </span>
                <span>{roundIndex > 0 ? 'Anterior' : 'Menu'}</span>
              </button>

              <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                Carta {roundIndex + 1} / {COMPAT_GAME_QUESTIONS.length}
              </span>

              <button
                type="button"
                onClick={() => setGameState('TITLE_MENU')}
                aria-label="Sair do jogo"
                className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* Segmented round bar */}
            <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
              {COMPAT_GAME_QUESTIONS.map((q, idx) => {
                const isDone = idx < roundIndex;
                const isCurrent = idx === roundIndex;
                return (
                  <div
                    key={q.id}
                    className={`h-1.5 rounded-full transition-all duration-150 ${
                      isDone || isCurrent
                        ? 'bg-kupido-pink'
                        : 'bg-black/[0.08] dark:bg-white/[0.12]'
                    } ${isCurrent ? 'opacity-100' : isDone ? 'opacity-80' : 'opacity-100'}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Question Prompt */}
          <div className="flex flex-col gap-1 pt-1">
            <span className="font-label text-label-sm text-kupido-pink uppercase tracking-wider">
              {currentQuestion.topic}
            </span>
            <h2 className="font-headline text-[22px] sm:text-[25px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface text-balance leading-snug">
              {currentQuestion.prompt}
            </h2>
          </div>

          {/* Interactive Choice Cards */}
          <div className="grid sm:grid-cols-2 gap-3">
            {currentQuestion.options.map((opt) => {
              const isSelected =
                justPickedOption === opt.id || answers[currentQuestion.id] === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectOption(opt.id)}
                  className={`group rounded-2xl p-4 min-h-[76px] text-left flex items-center gap-3.5 transition-all duration-150 active:scale-[0.98] cursor-pointer ${
                    isSelected
                      ? 'bg-kupido-pink/10 dark:bg-kupido-pink/20 ring-2 ring-kupido-pink shadow-sm'
                      : 'bg-light-surface-container-low dark:bg-white/[0.06] ring-1 ring-black/[0.04] dark:ring-white/[0.08] hover:bg-white dark:hover:bg-[#231F2B] hover:ring-kupido-pink/40'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-kupido-pink text-white'
                        : 'bg-white dark:bg-[#231F2B] text-kupido-pink shadow-xs group-hover:bg-kupido-pink group-hover:text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[23px]" aria-hidden="true">
                      {opt.icon}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                      {opt.label}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      {opt.hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {gameState === 'CALCULATING' && (
        <section
          aria-label="A calcular sintonia"
          className="surface-card-lg rounded-[28px] p-10 text-center flex flex-col items-center justify-center gap-5 min-h-[380px]"
        >
          <div className="relative w-24 h-24 flex items-center justify-center">
            <span className="absolute inset-0 rounded-full border-2 border-kupido-pink/30 animate-ping" />
            <div className="relative w-16 h-16 rounded-2xl bg-kupido-pink text-white shadow-lg flex items-center justify-center">
              <span className="material-symbols-outlined material-symbols-filled text-[30px]" aria-hidden="true">
                favorite
              </span>
            </div>
          </div>
          <h2 className="font-headline text-[22px] font-bold text-light-on-surface dark:text-dark-on-surface max-w-xs">
            A procurar a tua sintonia...
          </h2>
        </section>
      )}

      {gameState === 'MATCH_FOUND' && matchedPartner && matchScore && (
        <section
          aria-label="Match automático encontrado no jogo"
          className="surface-card-lg rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-5 relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-kupido-pink/15 blur-3xl"
          />

          <div className="relative z-10 inline-flex items-center gap-1.5 text-kupido-pink font-label text-label-md">
            <span className="material-symbols-outlined material-symbols-filled text-[18px]" aria-hidden="true">
              auto_awesome
            </span>
            <span>Match automático do jogo</span>
          </div>

          {/* Animated Compatibility Gauge + Avatars */}
          <div className="relative z-10 flex items-center justify-center gap-4 sm:gap-6">
            <div className="flex flex-col items-center gap-1.5">
              <ProfileAvatar
                src={user.profilePhoto}
                name={myFirstName}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl ring-2 ring-white dark:ring-[#231F2B] shadow-md"
              />
              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                {myFirstName}
              </span>
            </div>

            <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
              <svg className="w-28 h-28 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                <circle
                  cx="56"
                  cy="56"
                  r={gaugeRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-black/[0.08] dark:text-white/[0.1]"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={gaugeRadius}
                  fill="none"
                  stroke="var(--color-kupido-pink)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={gaugeCircumference}
                  strokeDashoffset={gaugeOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-headline text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums leading-none">
                  {animatedPct}%
                </span>
                <span className="font-label text-[10.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  sintonia
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <ProfileAvatar
                src={matchedPartner.photoUrl}
                name={matchedPartner.name}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl ring-2 ring-kupido-pink shadow-md"
              />
              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                {matchedPartner.name.split(' ')[0]}
              </span>
            </div>
          </div>

          <div className="relative z-10 flex flex-col gap-1 max-w-sm">
            <h2 className="font-headline text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Combinaste com {matchedPartner.name.split(' ')[0]}
              {matchedPartner.age > 0 ? `, ${matchedPartner.age}` : ''}!
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {matchedPartner.city} · O match já foi criado automaticamente nos teus contactos.
            </p>
          </div>

          <div className="relative z-10 w-full">{renderHighlights(matchScore.highlights)}</div>

          <div className="relative z-10 w-full flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onOpenMessages(matchedPartner.id)}
              className="flex-1 py-3.5 px-5 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined material-symbols-filled text-[19px]" aria-hidden="true">
                chat_bubble
              </span>
              <span>Conversar com {matchedPartner.name.split(' ')[0]}</span>
            </button>
            <button
              type="button"
              onClick={() => onInspectProfile(matchedPartner)}
              className="py-3.5 px-5 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-all cursor-pointer"
            >
              Ver perfil
            </button>
          </div>

          <button
            type="button"
            onClick={startNewGame}
            className="relative z-10 font-label text-label-sm text-kupido-pink hover:underline cursor-pointer"
          >
            Jogar novamente para encontrar outra pessoa
          </button>
        </section>
      )}

      {(gameState === 'WAITING_PARTNER' || gameState === 'LOW_COMPAT') && (
        <section
          aria-label="A aguardar jogador compatível"
          className="surface-card-lg rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-5"
        >
          <div className="relative w-20 h-20 flex items-center justify-center">
            <span className="absolute inset-0 rounded-full border border-kupido-pink/25 animate-pulse" />
            <div className="w-14 h-14 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-pink flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                {gameState === 'LOW_COMPAT' ? 'tune' : 'hourglass_top'}
              </span>
            </div>
          </div>

          <h2 className="font-headline text-[22px] font-bold text-light-on-surface dark:text-dark-on-surface max-w-md">
            {gameState === 'LOW_COMPAT'
              ? `Melhor sintonia até agora: ${bestLowPercentage}%`
              : 'Respostas guardadas!'}
          </h2>

          {schemaMissing && (
            <div
              role="alert"
              className="w-full rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container p-4 text-left font-body text-body-sm"
            >
              Para ativar o match automático do jogo entre contas reais, execute o script SQL atualizado no Supabase SQL Editor (tabela de sessões do jogo e função de match).
            </div>
          )}

          {errorText && (
            <div
              role="alert"
              className="w-full rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container p-4 text-left font-body text-body-sm"
            >
              {errorText}
            </div>
          )}

          <div className="w-full flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={checkingLive}
              onClick={() => {
                const current = Object.keys(answers).length > 0 ? answers : savedAnswers;
                if (current) void evaluateGameRound(current, false);
              }}
              className="flex-1 py-3.5 px-5 min-h-[48px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md hover:opacity-90 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span
                className={`material-symbols-outlined text-[19px] ${
                  checkingLive ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              >
                {checkingLive ? 'progress_activity' : 'refresh'}
              </span>
              <span>{checkingLive ? 'A verificar...' : 'Verificar novos jogadores'}</span>
            </button>

            <button
              type="button"
              onClick={startNewGame}
              className="py-3.5 px-5 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-all cursor-pointer"
            >
              Jogar novamente
            </button>
          </div>
        </section>
      )}
        </>
      )}
    </div>
  );
}
