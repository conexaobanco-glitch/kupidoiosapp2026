import { useEffect, useMemo, useRef, useState } from 'react';
import { getTodayDateKey } from '../../data/momentsData';
import {
  ZODIAC_QUIZ_QUESTIONS,
  ZODIAC_SIGNS,
  ZODIAC_SIGN_MAP,
  ZodiacDeductionResult,
  ZodiacSignDef,
  deduceZodiacSign,
  getZodiacSignFromDob,
} from '../../data/zodiacGameData';
import {
  ZodiacMatchPreference,
  findAndMatchZodiacPartner,
} from '../../services/kupidoService';
import { awardKupidoPoints } from '../../services/roomsService';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { ProfileAvatar } from './ProfileAvatar';

type ZodiacGameState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'DEDUCE_REVEAL'
  | 'MATCHING'
  | 'MATCH_FOUND'
  | 'NO_MATCH';

interface ZodiacMatchGameProps {
  userId: string;
  user: RegistrationData;
  matches: DiscoverProfile[];
  soundEnabled: boolean;
  onGameMatched: (partner: DiscoverProfile) => void;
  onOpenMessages: (matchId: string) => void;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onPointsEarned?: () => void;
}

function playZodiacCue(type: 'pick' | 'reveal' | 'match', enabled: boolean): void {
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
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.08);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
      osc.onended = () => void ctx.close();
      return;
    }

    const freqs = type === 'match' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = now + idx * 0.07;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.06, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.4);
      if (idx === freqs.length - 1) {
        osc.onended = () => void ctx.close();
      }
    });
  } catch {
    // ignore Web Audio restrictions
  }
}

export function ZodiacMatchGame({
  userId,
  user,
  matches,
  soundEnabled,
  onGameMatched,
  onOpenMessages,
  onInspectProfile,
  onPointsEarned,
}: ZodiacMatchGameProps) {
  const [gameState, setGameState] = useState<ZodiacGameState>('TITLE_MENU');
  const [questionIdx, setQuestionIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [deduction, setDeduction] = useState<ZodiacDeductionResult | null>(null);
  const [preference, setPreference] = useState<ZodiacMatchPreference>('any_compatible');
  const [useBirthSignForMatch, setUseBirthSignForMatch] = useState(false);

  const [matchedPartner, setMatchedPartner] = useState<DiscoverProfile | null>(null);
  const [partnerSign, setPartnerSign] = useState<ZodiacSignDef | null>(null);
  const [matchPercentage, setMatchPercentage] = useState(0);
  const [matchReason, setMatchReason] = useState('');
  const [checkedCount, setCheckedCount] = useState(0);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const advanceTimerRef = useRef<number | null>(null);
  const matchedIds = useMemo(() => new Set(matches.map((m) => m.id)), [matches]);
  const birthSign = useMemo(() => getZodiacSignFromDob(user.dob), [user.dob]);
  const currentQuestion = ZODIAC_QUIZ_QUESTIONS[questionIdx] || ZODIAC_QUIZ_QUESTIONS[0];

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  const activeSignForSearch: ZodiacSignDef = useMemo(() => {
    if (!deduction) return birthSign;
    return useBirthSignForMatch ? birthSign : deduction.guessedSign;
  }, [deduction, birthSign, useBirthSignForMatch]);

  const startQuiz = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setAnswers({});
    setQuestionIdx(0);
    setPickedOption(null);
    setDeduction(null);
    setUseBirthSignForMatch(false);
    setMatchedPartner(null);
    setPartnerSign(null);
    setErrorText(null);
    setGameState('PLAYING');
  };

  const handlePickOption = (optionId: string) => {
    if (pickedOption !== null) return;
    const nextAnswers = { ...answers, [currentQuestion.id]: optionId };
    setAnswers(nextAnswers);
    setPickedOption(optionId);
    const isLast = questionIdx >= ZODIAC_QUIZ_QUESTIONS.length - 1;
    playZodiacCue(isLast ? 'reveal' : 'pick', soundEnabled);

    advanceTimerRef.current = window.setTimeout(() => {
      setPickedOption(null);
      if (isLast) {
        const result = deduceZodiacSign(nextAnswers);
        setDeduction(result);
        setGameState('DEDUCE_REVEAL');
        void awardKupidoPoints(userId, 'quiz', `zodiac_quiz:${getTodayDateKey()}`).then((res) => {
          if (res.awardedPoints > 0) {
            onPointsEarned?.();
          }
        });
      } else {
        setQuestionIdx((prev) => prev + 1);
      }
    }, 180);
  };

  const handleFindZodiacMatch = async (overridePref?: ZodiacMatchPreference) => {
    const activePref = overridePref || preference;
    if (overridePref) setPreference(overridePref);

    setErrorText(null);
    setGameState('MATCHING');
    const startedAt = Date.now();

    try {
      const res = await findAndMatchZodiacPartner(
        userId,
        activeSignForSearch,
        user,
        matchedIds,
        activePref
      );

      const elapsed = Date.now() - startedAt;
      if (elapsed < 700) {
        await new Promise((resolve) => window.setTimeout(resolve, 700 - elapsed));
      }

      setCheckedCount(res.checkedProfilesCount);
      setSchemaMissing(Boolean(res.schemaMissing));

      if (res.matchedPartner && res.partnerSign) {
        setMatchedPartner(res.matchedPartner);
        setPartnerSign(res.partnerSign);
        setMatchPercentage(res.percentage || 92);
        setMatchReason(res.matchReason || '');
        onGameMatched(res.matchedPartner);
        playZodiacCue('match', soundEnabled);
        setGameState('MATCH_FOUND');
      } else {
        setGameState('NO_MATCH');
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível procurar match astral agora.'
      );
      setGameState('DEDUCE_REVEAL');
    }
  };

  return (
    <div className="flex-1 flex flex-col max-w-2xl mx-auto w-full gap-4">
      {schemaMissing && (
        <div
          role="alert"
          className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-3 font-body text-body-sm"
        >
          Atualize o schema no Supabase (`supabase/schema.sql`) para ativar os matches automáticos dos jogos.
        </div>
      )}

      {errorText && (
        <div
          role="alert"
          className="rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-3 font-body text-body-sm"
        >
          {errorText}
        </div>
      )}

      {gameState === 'TITLE_MENU' && (
        <section className="surface-card rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#7C3AED] to-[#E11D48] text-white flex items-center justify-center shadow-md">
            <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
              stars
            </span>
          </div>

          <div className="flex flex-col gap-2 max-w-md">
            <span className="font-label text-label-sm text-kupido-pink uppercase tracking-wider">
              Oráculo dos Signos
            </span>
            <h1 className="font-headline text-[24px] sm:text-[26px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Adivinhamos o teu signo e damos match!
            </h1>
          </div>

          {/* 12 Zodiac symbols ribbon */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-sm">
            {ZODIAC_SIGNS.map((sign) => (
              <span
                key={sign.id}
                title={sign.name}
                className="w-8 h-8 rounded-full bg-light-surface-container-low dark:bg-white/[0.06] flex items-center justify-center text-[15px] text-light-on-surface dark:text-dark-on-surface"
              >
                {sign.symbol}
              </span>
            ))}
          </div>

          {/* Match Preference Selector */}
          <div className="w-full max-w-md flex flex-col gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Preferência de match astral
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]">
              <button
                type="button"
                onClick={() => setPreference('any_compatible')}
                className={`py-2.5 px-3 rounded-xl font-label text-[12.5px] font-semibold transition-all cursor-pointer ${
                  preference === 'any_compatible'
                    ? 'bg-white dark:bg-[#2A2633] text-light-on-surface dark:text-white shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Mesmo signo ou compatível
              </button>
              <button
                type="button"
                onClick={() => setPreference('same_sign')}
                className={`py-2.5 px-3 rounded-xl font-label text-[12.5px] font-semibold transition-all cursor-pointer ${
                  preference === 'same_sign'
                    ? 'bg-white dark:bg-[#2A2633] text-light-on-surface dark:text-white shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Apenas mesmo signo
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={startQuiz}
            className="w-full max-w-xs py-3.5 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              auto_awesome
            </span>
            <span>Descobrir meu signo</span>
          </button>
        </section>
      )}

      {gameState === 'PLAYING' && (
        <section className="surface-card rounded-[28px] p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full bg-kupido-pink/12 text-kupido-pink font-label text-[11.5px] font-semibold">
              {currentQuestion.category}
            </span>
            <span className="font-mono text-[12.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {questionIdx + 1} / {ZODIAC_QUIZ_QUESTIONS.length}
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-kupido-pink transition-all duration-300"
              style={{
                width: `${Math.round(((questionIdx + 1) / ZODIAC_QUIZ_QUESTIONS.length) * 100)}%`,
              }}
            />
          </div>

          <h2 className="font-headline text-[20px] sm:text-[22px] font-bold text-light-on-surface dark:text-dark-on-surface leading-snug">
            {currentQuestion.prompt}
          </h2>

          <div className="flex flex-col gap-2.5">
            {currentQuestion.options.map((opt) => {
              const selected = pickedOption === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handlePickOption(opt.id)}
                  className={`w-full p-4 rounded-2xl text-left font-body text-[14.5px] transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    selected
                      ? 'bg-kupido-pink text-white shadow-sm scale-[0.99]'
                      : 'bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.11]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`material-symbols-outlined text-[18px] shrink-0 ${
                      selected ? 'text-white' : 'text-light-outline dark:text-dark-outline'
                    }`}
                    aria-hidden="true"
                  >
                    {selected ? 'check_circle' : 'chevron_right'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {gameState === 'DEDUCE_REVEAL' && deduction && (
        <section className="surface-card rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#E11D48] text-white flex items-center justify-center shadow-lg text-[38px]">
            {deduction.guessedSign.symbol}
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-kupido-pink uppercase tracking-wider">
              Signo adivinhado · {deduction.confidencePct}% certeza
            </span>
            <h2 className="font-headline text-[26px] font-bold text-light-on-surface dark:text-dark-on-surface">
              {deduction.guessedSign.name}
            </h2>
            <p className="font-label text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Elemento {deduction.guessedSign.element} · {deduction.guessedSign.dateRange}
            </p>
            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface max-w-md pt-1">
              {deduction.guessedSign.headline}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {deduction.guessedSign.traits.map((trait) => (
              <span
                key={trait}
                className="px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] font-label text-[12px] text-light-on-surface dark:text-dark-on-surface"
              >
                {trait}
              </span>
            ))}
          </div>

          {/* Comparison with DOB Zodiac Sign */}
          <div className="w-full rounded-2xl bg-light-surface-container-low dark:bg-white/[0.05] p-4 flex flex-col gap-2 text-left">
            <div className="flex items-center gap-2 font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              <span className="text-[18px]" aria-hidden="true">
                {birthSign.symbol}
              </span>
              {deduction.guessedSign.id === birthSign.id ? (
                <span>Acertámos em cheio! No teu perfil também és {birthSign.name}.</span>
              ) : (
                <span>
                  A tua energia vibrou como <strong>{deduction.guessedSign.name}</strong> (no nascimento és{' '}
                  <strong>{birthSign.name}</strong>).
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {activeSignForSearch.loveSynergy}
            </p>

            {deduction.guessedSign.id !== birthSign.id && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setUseBirthSignForMatch(false)}
                  className={`px-3 py-1.5 rounded-full font-label text-[11.5px] cursor-pointer transition-all ${
                    !useBirthSignForMatch
                      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Usar signo adivinhado ({deduction.guessedSign.symbol} {deduction.guessedSign.name})
                </button>
                <button
                  type="button"
                  onClick={() => setUseBirthSignForMatch(true)}
                  className={`px-3 py-1.5 rounded-full font-label text-[11.5px] cursor-pointer transition-all ${
                    useBirthSignForMatch
                      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                      : 'bg-black/[0.06] dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Usar meu signo natal ({birthSign.symbol} {birthSign.name})
                </button>
              </div>
            )}
          </div>

          <div className="w-full max-w-md flex flex-col gap-2">
            <span className="font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Signos compatíveis selecionados:{' '}
              {preference === 'same_sign'
                ? `${activeSignForSearch.symbol} ${activeSignForSearch.name}`
                : [activeSignForSearch.id, ...activeSignForSearch.compatibleWith.filter((id) => id !== activeSignForSearch.id)]
                    .map((id) => `${ZODIAC_SIGN_MAP[id].symbol} ${ZODIAC_SIGN_MAP[id].name.split(' ')[0]}`)
                    .join(' · ')}
            </span>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]">
              <button
                type="button"
                onClick={() => setPreference('any_compatible')}
                className={`py-2 px-3 rounded-xl font-label text-[12px] font-semibold transition-all cursor-pointer ${
                  preference === 'any_compatible'
                    ? 'bg-white dark:bg-[#2A2633] text-light-on-surface dark:text-white shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Mesmo signo ou compatível
              </button>
              <button
                type="button"
                onClick={() => setPreference('same_sign')}
                className={`py-2 px-3 rounded-xl font-label text-[12px] font-semibold transition-all cursor-pointer ${
                  preference === 'same_sign'
                    ? 'bg-white dark:bg-[#2A2633] text-light-on-surface dark:text-white shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Apenas mesmo signo
              </button>
            </div>
          </div>

          <div className="w-full flex flex-col sm:flex-row gap-2.5 max-w-md">
            <button
              type="button"
              onClick={() => void handleFindZodiacMatch()}
              className="flex-1 py-3.5 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined material-symbols-filled text-[19px]" aria-hidden="true">
                favorite
              </span>
              <span>Dar match pelo signo</span>
            </button>
            <button
              type="button"
              onClick={startQuiz}
              className="px-5 py-3.5 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              Repetir quiz
            </button>
          </div>
        </section>
      )}

      {gameState === 'MATCHING' && (
        <section className="surface-card rounded-[28px] p-10 flex flex-col items-center text-center gap-4">
          <div className="w-16 h-16 rounded-full bg-kupido-pink/12 text-kupido-pink flex items-center justify-center text-[30px] animate-pulse">
            {activeSignForSearch.symbol}
          </div>
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
            A cruzar signos compatíveis...
          </h2>
        </section>
      )}

      {gameState === 'MATCH_FOUND' && matchedPartner && partnerSign && (
        <section className="surface-card rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-kupido-pink/12 text-kupido-pink font-label text-label-sm font-bold">
            <span>{activeSignForSearch.symbol} {activeSignForSearch.name}</span>
            <span>×</span>
            <span>{partnerSign.symbol} {partnerSign.name}</span>
            <span>· {matchPercentage}%</span>
          </div>

          <h2 className="font-headline text-[24px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Match Astral com {matchedPartner.name.split(' ')[0]}!
          </h2>

          <button
            type="button"
            onClick={() => onInspectProfile(matchedPartner)}
            className="relative group cursor-pointer"
          >
            <ProfileAvatar
              src={matchedPartner.photoUrl}
              name={matchedPartner.name}
              className="w-28 h-28 rounded-full ring-4 ring-kupido-pink/30 shadow-lg"
              textClassName="text-headline-lg"
            />
            <span className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-kupido-pink text-white flex items-center justify-center text-[17px] shadow-md ring-2 ring-white dark:ring-[#18151D]">
              {partnerSign.symbol}
            </span>
          </button>

          <div className="flex flex-col gap-1 max-w-md">
            <div className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface">
              {matchedPartner.name.split(' ')[0]}, {matchedPartner.age} · {matchedPartner.city}
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {matchReason}
            </p>
          </div>

          <div className="w-full max-w-md flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => onOpenMessages(matchedPartner.id)}
              className="flex-1 py-3.5 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                chat_bubble
              </span>
              <span>Enviar mensagem</span>
            </button>
            <button
              type="button"
              onClick={() => onInspectProfile(matchedPartner)}
              className="px-5 py-3.5 min-h-[48px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              Ver perfil
            </button>
          </div>

          <button
            type="button"
            onClick={startQuiz}
            className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-kupido-pink cursor-pointer"
          >
            Jogar novamente
          </button>
        </section>
      )}

      {gameState === 'NO_MATCH' && (
        <section className="surface-card rounded-[28px] p-6 sm:p-8 flex flex-col items-center text-center gap-4">
          <div className="w-16 h-16 rounded-3xl bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-pink flex items-center justify-center text-[32px]">
            {activeSignForSearch.symbol}
          </div>
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Ainda não encontramos novo perfil disponível com essa combinação
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
            Analisámos {checkedCount} {checkedCount === 1 ? 'perfil compatível' : 'perfis compatíveis'} para{' '}
            {preference === 'same_sign'
              ? `${activeSignForSearch.name} (mesmo signo)`
              : `${activeSignForSearch.name} e signos compatíveis`}.
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5 w-full max-w-md">
            {preference === 'same_sign' && (
              <button
                type="button"
                onClick={() => void handleFindZodiacMatch('any_compatible')}
                className="flex-1 py-3 min-h-[46px] rounded-full bg-kupido-pink text-white font-label text-label-md hover:brightness-95 transition-all cursor-pointer"
              >
                Incluir signos compatíveis
              </button>
            )}
            <button
              type="button"
              onClick={startQuiz}
              className="flex-1 py-3 min-h-[46px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md hover:opacity-90 transition-all cursor-pointer"
            >
              Refazer perguntas
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
