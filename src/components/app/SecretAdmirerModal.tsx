import { useEffect, useMemo, useState } from 'react';
import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { ProfileAvatar } from './ProfileAvatar';

interface SecretAdmirerModalProps {
  user: RegistrationData;
  admirers: DiscoverProfile[];
  candidatePool: DiscoverProfile[];
  getCompatibility: (profile: DiscoverProfile) => number;
  onChooseProfile: (
    profile: DiscoverProfile
  ) => Promise<{ isMatch: boolean; matchId?: string; error?: string }>;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onOpenMessages: (partnerId: string) => void;
  onGoToDiscover: () => void;
  onClose: () => void;
}

function buildRound(
  admirers: DiscoverProfile[],
  candidatePool: DiscoverProfile[],
  roundIndex: number
): { target: DiscoverProfile | null; options: DiscoverProfile[] } {
  if (admirers.length === 0) {
    return { target: null, options: [] };
  }

  const target = admirers[roundIndex % admirers.length];
  const admirerIdSet = new Set(admirers.map((a) => a.id));

  // Prefer non-admirer decoys from the user's pool so the user genuinely guesses who liked them
  const decoys = candidatePool.filter(
    (p) => p.id !== target.id && !admirerIdSet.has(p.id)
  );

  // Rotate starting offset by roundIndex so repeated rounds feel fresh
  const rotatedDecoys =
    decoys.length > 0
      ? decoys.map((_, idx) => decoys[(idx + roundIndex * 3) % decoys.length])
      : [];

  const chosenDecoys = rotatedDecoys.slice(0, 3);
  const combined = [target, ...chosenDecoys];

  // Deterministic, balanced shuffle based on roundIndex + target id length
  const shuffled = [...combined].sort((a, b) => {
    const scoreA = ((a.id.charCodeAt(0) || 1) * (roundIndex + 3) + a.name.length * 7) % 97;
    const scoreB = ((b.id.charCodeAt(0) || 1) * (roundIndex + 3) + b.name.length * 7) % 97;
    return scoreA - scoreB;
  });

  return { target, options: shuffled };
}

export function SecretAdmirerModal({
  user,
  admirers,
  candidatePool,
  getCompatibility,
  onChooseProfile,
  onInspectProfile,
  onOpenMessages,
  onGoToDiscover,
  onClose,
}: SecretAdmirerModalProps) {
  const [roundIndex, setRoundIndex] = useState(0);
  const [roundData, setRoundData] = useState<{
    target: DiscoverProfile | null;
    options: DiscoverProfile[];
  }>(() => buildRound(admirers, candidatePool, 0));
  const [guessedIds, setGuessedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [matchedProfile, setMatchedProfile] = useState<DiscoverProfile | null>(null);
  const [roundStatus, setRoundStatus] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const admirersKey = useMemo(() => admirers.map((a) => a.id).join(','), [admirers]);

  // Rebuild round only when roundIndex changes or when current target disappears (unless we just matched it)
  useEffect(() => {
    if (matchedProfile || busyId) return;
    if (!roundData.target || !admirers.some((a) => a.id === roundData.target?.id)) {
      setRoundData(buildRound(admirers, candidatePool, roundIndex));
      setGuessedIds([]);
      setRoundStatus(null);
    }
  }, [admirersKey, matchedProfile, busyId, roundIndex]);

  const startNextRound = () => {
    const nextIdx = roundIndex + 1;
    setRoundIndex(nextIdx);
    setMatchedProfile(null);
    setGuessedIds([]);
    setRoundStatus(null);
    setErrorText(null);
    setRoundData(buildRound(admirers, candidatePool, nextIdx));
  };

  const target = roundData.target;
  const options = roundData.options;
  const maxAttempts = options.length >= 3 ? 2 : 1;
  const attemptsLeft = Math.max(0, maxAttempts - guessedIds.length);
  const roundEnded = Boolean(matchedProfile) || attemptsLeft === 0;

  const hints = useMemo(() => {
    if (!target) return [];
    const list: string[] = [];
    if (target.city) {
      list.push(`Cidade: ${target.city}`);
    }
    const mySet = new Set(user.interests.map((i) => i.toLowerCase()));
    const shared = target.interests.find((i) => mySet.has(i.toLowerCase()));
    if (shared) {
      list.push(`Interesse em comum: ${shared}`);
    } else if (target.lookingFor) {
      list.push(`Procura: ${target.lookingFor}`);
    } else if (target.profession) {
      list.push(`Área: ${target.profession}`);
    }
    if (target.personality && list.length < 3) {
      list.push(`Jeito: ${target.personality}`);
    }
    return list;
  }, [target, user.interests]);

  const handleSelectCandidate = async (candidate: DiscoverProfile) => {
    if (busyId || roundEnded || guessedIds.includes(candidate.id)) return;
    setBusyId(candidate.id);
    setErrorText(null);

    const firstName = candidate.name.split(' ')[0];

    try {
      const res = await onChooseProfile(candidate);
      if (res.error) {
        setErrorText(res.error);
        return;
      }
      if (res.isMatch || candidate.id === target?.id) {
        setMatchedProfile(candidate);
        setRoundStatus(`Acertaste! Tu e ${firstName} escolheram-se — é um Match!`);
      } else {
        const nextGuessed = [...guessedIds, candidate.id];
        setGuessedIds(nextGuessed);
        const remaining = maxAttempts - nextGuessed.length;
        if (remaining > 0) {
          setRoundStatus(
            `Não era ${firstName}, mas enviámos o teu interesse. Tens mais ${remaining} ${
              remaining === 1 ? 'tentativa' : 'tentativas'
            }!`
          );
        } else {
          setRoundStatus(
            `Não era ${firstName} desta vez. O teu interesse foi guardado e podes tentar outra ronda!`
          );
        }
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível registar a tua escolha.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admiradores Secretos"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col border border-black/[0.06] dark:border-white/[0.1]">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#BE123C] via-[#E11D48] to-[#7C3AED] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/18 backdrop-blur-md ring-1 ring-white/25 flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined material-symbols-filled text-[22px]"
                aria-hidden="true"
              >
                mystery
              </span>
            </div>
            <h2 className="font-headline text-[18px] font-bold leading-tight truncate">
              Admiradores secretos
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar admiradores secretos"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
          {!target && !matchedProfile ? (
            <div className="py-8 text-center flex flex-col items-center gap-3">
              <div className="w-14 h-14 rounded-full bg-kupido-pink/12 text-kupido-pink flex items-center justify-center">
                <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                  favorite_border
                </span>
              </div>
              <h3 className="font-headline text-title-md font-bold">
                Sem admiradores secretos pendentes
              </h3>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToDiscover();
                }}
                className="mt-1 px-5 py-2.5 rounded-full bg-kupido-pink text-white font-label text-label-md hover:brightness-95 cursor-pointer"
              >
                Explorar perfis
              </button>
            </div>
          ) : matchedProfile ? (
            <div className="py-4 flex flex-col items-center text-center gap-4">
              <div className="relative">
                <ProfileAvatar
                  src={matchedProfile.photoUrl}
                  name={matchedProfile.name}
                  className="w-28 h-28 rounded-3xl ring-4 ring-kupido-pink shadow-xl"
                />
                <span className="absolute -bottom-2 -right-2 w-10 h-10 rounded-full bg-kupido-pink text-white flex items-center justify-center ring-4 ring-white dark:ring-[#18151D] shadow-md">
                  <span
                    className="material-symbols-outlined material-symbols-filled text-[20px]"
                    aria-hidden="true"
                  >
                    favorite
                  </span>
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-label text-[11.5px] font-semibold mx-auto">
                  Palpite certeiro!
                </span>
                <h3 className="font-headline text-[22px] font-bold">
                  Match com {matchedProfile.name.split(' ')[0]}!
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs mx-auto">
                  Os dois escolheram-se! {matchedProfile.name.split(' ')[0]} era mesmo o teu admirador secreto.
                </p>
              </div>

              <div className="w-full flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMessages(matchedProfile.id);
                  }}
                  className="w-full py-3 rounded-full bg-kupido-pink text-white font-label text-label-md font-semibold inline-flex items-center justify-center gap-2 hover:brightness-95 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    chat_bubble
                  </span>
                  <span>Enviar mensagem para {matchedProfile.name.split(' ')[0]}</span>
                </button>

                {admirers.length > 0 && (
                  <button
                    type="button"
                    onClick={startNextRound}
                    className="w-full py-2.5 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container cursor-pointer"
                  >
                    Adivinhar próximo admirador ({admirers.length})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Clues & Attempts Strip */}
              <div className="rounded-2xl bg-rose-50/80 dark:bg-rose-950/25 ring-1 ring-kupido-pink/20 p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm font-semibold text-kupido-pink inline-flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      tips_and_updates
                    </span>
                    <span>Pistas sobre este admirador</span>
                  </span>
                  <span className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {attemptsLeft} {attemptsLeft === 1 ? 'tentativa restante' : 'tentativas restantes'}
                  </span>
                </div>

                {hints.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {hints.map((hint) => (
                      <span
                        key={hint}
                        className="px-2.5 py-1 rounded-full bg-white dark:bg-[#231F2B] text-light-on-surface dark:text-dark-on-surface font-label text-[11.5px] ring-1 ring-black/[0.06] dark:ring-white/[0.08]"
                      >
                        {hint}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {errorText && (
                <div
                  role="alert"
                  className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3.5 py-2 font-body text-body-sm"
                >
                  {errorText}
                </div>
              )}

              {roundStatus && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink px-3.5 py-2.5 font-body text-body-sm text-center"
                >
                  {roundStatus}
                </div>
              )}

              {/* Candidate Cards */}
              <div
                className={`grid gap-3 ${
                  options.length === 1 ? 'grid-cols-1 max-w-[240px] mx-auto w-full' : 'grid-cols-2'
                }`}
              >
                {options.map((candidate) => {
                  const wasTried = guessedIds.includes(candidate.id);
                  const isBusy = busyId === candidate.id;
                  const compat = getCompatibility(candidate);
                  const firstName = candidate.name.split(' ')[0];

                  return (
                    <div
                      key={candidate.id}
                      className={`relative aspect-[3/4] rounded-2xl overflow-hidden bg-light-surface-container-low dark:bg-[#231F2B] ring-1 transition-all ${
                        wasTried
                          ? 'ring-black/10 dark:ring-white/10 opacity-55 grayscale-[40%]'
                          : 'ring-black/[0.06] dark:ring-white/[0.08] shadow-sm'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onInspectProfile(candidate)}
                        className="w-full h-full block text-left cursor-pointer"
                        aria-label={`Ver perfil de ${candidate.name}`}
                      >
                        {candidate.photoUrl ? (
                          <img
                            src={candidate.photoUrl}
                            alt={candidate.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#FFE4EA] via-[#F4F3F6] to-[#EDE9FE] dark:from-[#3B1826] dark:via-[#1F1C26] dark:to-[#29203B] flex items-center justify-center">
                            <span className="font-headline text-3xl text-kupido-pink font-bold">
                              {candidate.name.charAt(0)}
                            </span>
                          </div>
                        )}
                      </button>

                      {/* Compatibility badge */}
                      <span className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-white/90 dark:bg-[#18151D]/90 backdrop-blur-md text-kupido-ink dark:text-white font-label text-[10.5px] font-semibold tabular-nums shadow-xs">
                        {compat}%
                      </span>

                      <button
                        type="button"
                        onClick={() => onInspectProfile(candidate)}
                        aria-label={`Ver detalhes de ${firstName}`}
                        className="absolute top-2.5 right-2.5 w-7.5 h-7.5 rounded-full bg-black/45 hover:bg-black/65 text-white backdrop-blur-md flex items-center justify-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          person
                        </span>
                      </button>

                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-10 pb-2.5 px-2.5 flex flex-col gap-2">
                        <div className="min-w-0">
                          <div className="font-headline text-[14.5px] font-bold text-white truncate">
                            {firstName}
                            {candidate.age > 0 ? `, ${candidate.age}` : ''}
                          </div>
                          <div className="font-body text-[11px] text-white/80 truncate">
                            {candidate.city}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={wasTried || roundEnded || Boolean(busyId)}
                          onClick={() => void handleSelectCandidate(candidate)}
                          className={`w-full py-1.5 px-2 rounded-xl font-label text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer disabled:cursor-not-allowed ${
                            wasTried
                              ? 'bg-white/20 text-white/80'
                              : 'bg-kupido-pink text-white hover:brightness-95 active:scale-[0.98]'
                          }`}
                        >
                          <span
                            className="material-symbols-outlined material-symbols-filled text-[14px]"
                            aria-hidden="true"
                          >
                            {wasTried ? 'close' : 'favorite'}
                          </span>
                          <span>
                            {isBusy ? 'A verificar...' : wasTried ? 'Não era' : 'É este(a)!'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {attemptsLeft === 0 && (
                <button
                  type="button"
                  onClick={startNextRound}
                  className="w-full py-3 rounded-full bg-gradient-to-r from-[#E11D48] to-[#7C3AED] text-white font-label text-label-md font-semibold hover:opacity-95 cursor-pointer"
                >
                  Tentar outra ronda
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
