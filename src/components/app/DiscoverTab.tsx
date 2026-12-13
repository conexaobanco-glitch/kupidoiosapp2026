import { useEffect, useState } from 'react';
import {
  REWIND_UNLOCK_LEVEL,
  REWIND_UNLOCK_POINTS,
} from '../../data/roomsAndRewardsData';
import { DiscoverProfile, RegistrationData, calculateAge } from '../../types/kupido';
import { ProfileAvatar } from './ProfileAvatar';

export type DiscoveryMode = 'for_you' | 'nearby' | 'trending';

interface DiscoverTabProps {
  user: RegistrationData;
  currentProfile: DiscoverProfile | null;
  matches: DiscoverProfile[];
  isLoadingData: boolean;
  discoveryPaused?: boolean;
  showAge?: boolean;
  preferOnline?: boolean;
  onlineAvailableCount?: number;
  onTogglePreferOnline?: () => void;
  actionFeedback: string | null;
  applyStrictFilters: boolean;
  onToggleFilters: () => void;
  onResumeDiscovery?: () => void;
  onOpenMessages: (matchId?: string) => void;
  onDecision: (profile: DiscoverProfile, liked: boolean, isSuper?: boolean) => void;
  onInspectProfile: (profile: DiscoverProfile) => void;
  onRefreshFromDb: () => void;
  onOpenPreferences: () => void;
  onOpenSpeedDating?: () => void;
  getCompatibility: (profile: DiscoverProfile) => number;
  canRewind?: boolean;
  hasLastPassed?: boolean;
  onRewindLastPass?: () => void;
  cardGlowEnabled?: boolean;
  highCompatActive?: boolean;
  onToggleHighCompat?: () => void;
  onOpenRewardsModal?: () => void;
  canSeeAdmirers?: boolean;
  admirersCount?: number;
  myLevel?: number;
  currentPoints?: number;
  onOpenLikes?: () => void;
  onInspectCompatibility?: (profile: DiscoverProfile) => void;
}

export function DiscoverTab({
  user,
  currentProfile,
  matches,
  isLoadingData,
  discoveryPaused = false,
  showAge = true,
  preferOnline = false,
  onlineAvailableCount = 0,
  onTogglePreferOnline,
  actionFeedback,
  applyStrictFilters,
  onToggleFilters,
  onResumeDiscovery,
  onOpenMessages,
  onDecision,
  onInspectProfile,
  onRefreshFromDb,
  onOpenPreferences,
  onOpenSpeedDating,
  getCompatibility,
  canRewind = false,
  hasLastPassed = false,
  onRewindLastPass,
  cardGlowEnabled = false,
  highCompatActive = false,
  onToggleHighCompat,
  onOpenRewardsModal,
  myLevel = 1,
  currentPoints = 0,
  onInspectCompatibility,
}: DiscoverTabProps) {
  const [photoSlide, setPhotoSlide] = useState(0);
  const [showRewindInfo, setShowRewindInfo] = useState(false);
  const userAge = calculateAge(user.dob);

  useEffect(() => {
    setPhotoSlide(0);
  }, [currentProfile?.id]);

  const compatScore = currentProfile ? getCompatibility(currentProfile) : 90;

  const photos = currentProfile
    ? currentProfile.photos.length > 0
      ? currentProfile.photos
      : currentProfile.photoUrl
        ? [currentProfile.photoUrl]
        : []
    : [];

  const safePhotoIndex = photos.length > 0 ? Math.min(photoSlide, photos.length - 1) : 0;
  const activePhoto = photos[safePhotoIndex] || null;
  const hasMultiplePhotos = photos.length > 1;

  const handlePrevPhoto = () => {
    if (photos.length <= 1) return;
    setPhotoSlide((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const handleNextPhoto = () => {
    if (photos.length <= 1) return;
    setPhotoSlide((prev) => (prev + 1) % photos.length);
  };

  return (
    <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 gap-5 lg:gap-8 lg:items-start">
      {/* Main Discovery Column */}
      <div className="flex-1 flex flex-col lg:col-span-7 max-w-md mx-auto w-full gap-3 md:gap-4">
        {/* Compact Online Preference Control */}
        {onTogglePreferOnline && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 px-1 py-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={preferOnline}
                onClick={onTogglePreferOnline}
                className={`flex-1 flex items-center justify-between gap-2.5 text-left py-1 rounded-xl transition-colors cursor-pointer ${
                  preferOnline
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <span
                    className={`material-symbols-outlined text-[17px] shrink-0 ${
                      preferOnline || onlineAvailableCount > 0
                        ? 'text-emerald-500'
                        : 'text-light-outline dark:text-dark-outline'
                    }`}
                    aria-hidden="true"
                  >
                    sensors
                  </span>
                  <span className="font-label text-[12.5px] font-semibold truncate">
                    Preferência online
                  </span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums shrink-0">
                    ({onlineAvailableCount})
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    preferOnline ? 'bg-emerald-500' : 'bg-black/[0.14] dark:bg-white/[0.2]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      preferOnline ? 'translate-x-[18px]' : 'translate-x-[2px]'
                    }`}
                  />
                </span>
              </button>
            </div>
            {preferOnline && currentProfile && !currentProfile.isOnline && (
              <p className="px-1 font-body text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ninguém disponível online neste filtro agora — a mostrar os mais compatíveis.
              </p>
            )}
          </div>
        )}

        {highCompatActive && onToggleHighCompat && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-kupido-pink/10 text-kupido-pink font-label text-label-sm">
            <span className="inline-flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                filter_alt
              </span>
              <span>Filtro Alta Sintonia ativo (≥ 80%)</span>
            </span>
            <button
              type="button"
              onClick={onToggleHighCompat}
              className="underline cursor-pointer"
            >
              Desativar
            </button>
          </div>
        )}

        {/* Discovery Spotlight Card / Loading / Paused / Atmospheric Empty State */}
        {isLoadingData ? (
          <div className="flex-1 lg:min-h-[540px] surface-card rounded-[28px] p-10 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-kupido-pink">
              <span className="material-symbols-outlined text-[26px] animate-spin" aria-hidden="true">
                progress_activity
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              A procurar perfis perto de si...
            </p>
          </div>
        ) : discoveryPaused ? (
          <div className="flex-1 lg:min-h-[540px] surface-card rounded-[28px] p-8 text-center flex flex-col items-center justify-center gap-5 relative overflow-hidden">
            <div className="w-16 h-16 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-pink flex items-center justify-center">
              <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
                visibility_off
              </span>
            </div>
            <h2 className="font-headline text-[22px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface text-balance">
              Descoberta em pausa
            </h2>
            {onResumeDiscovery && (
              <button
                type="button"
                onClick={onResumeDiscovery}
                className="px-6 py-3 min-h-[46px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md shadow-sm hover:opacity-90 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  visibility
                </span>
                <span>Retomar descoberta</span>
              </button>
            )}
          </div>
        ) : currentProfile ? (
          <section
            aria-label="Destaque de perfil"
            className={`flex-1 lg:flex-none surface-card-lg rounded-[28px] overflow-hidden flex flex-col p-2.5 pb-4 gap-3 transition-shadow ${
              cardGlowEnabled
                ? 'ring-2 ring-kupido-pink/55 shadow-[0_14px_38px_-10px_rgba(225,29,72,0.28)]'
                : ''
            }`}
          >
            {/* Uniformly Rounded Portrait Stage (18px concentric inside 28px card with 10px padding) */}
            <div className="group relative flex-1 min-h-[320px] sm:min-h-[380px] lg:flex-none lg:h-[450px] w-full rounded-[18px] overflow-hidden ring-1 ring-black/[0.05] dark:ring-white/[0.08] bg-light-surface-container-low dark:bg-[#231F2B] select-none">
              {activePhoto ? (
                <img
                  src={activePhoto}
                  alt={`Foto ${safePhotoIndex + 1} de ${currentProfile.name}`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-[#FFE4EA] via-[#F4F3F6] to-[#EDE9FE] dark:from-[#3B1826] dark:via-[#1F1C26] dark:to-[#29203B] flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-20 h-20 rounded-full bg-white dark:bg-[#231F2B] shadow-sm flex items-center justify-center mb-3">
                    <span className="font-display text-headline-lg text-kupido-pink">
                      {currentProfile.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {currentProfile.profession} · {currentProfile.city}
                  </span>
                </div>
              )}

              {/* Tap Left / Right Zones + Unobtrusive Edge Controls */}
              {hasMultiplePhotos && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevPhoto}
                    aria-label="Foto anterior"
                    className="absolute inset-y-0 left-0 w-1/3 z-10 cursor-pointer focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleNextPhoto}
                    aria-label="Próxima foto"
                    className="absolute inset-y-0 right-0 w-1/3 z-10 cursor-pointer focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={handlePrevPhoto}
                    aria-label="Ver foto anterior"
                    className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/25 text-white backdrop-blur-sm flex items-center justify-center md:opacity-0 md:group-hover:opacity-100 hover:bg-black/45 active:scale-95 transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      chevron_left
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPhoto}
                    aria-label="Ver próxima foto"
                    className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/25 text-white backdrop-blur-sm flex items-center justify-center md:opacity-0 md:group-hover:opacity-100 hover:bg-black/45 active:scale-95 transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>

                  {/* Story Bars */}
                  <div className="absolute top-3 left-3.5 right-3.5 flex gap-1.5 z-20">
                    {photos.map((_, barIdx) => (
                      <button
                        key={barIdx}
                        type="button"
                        aria-label={`Ver foto ${barIdx + 1} de ${photos.length}`}
                        onClick={() => setPhotoSlide(barIdx)}
                        className={`flex-1 h-[3px] rounded-full transition-all cursor-pointer ${
                          barIdx === safePhotoIndex
                            ? 'bg-white shadow-xs'
                            : 'bg-white/40 hover:bg-white/70'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}

              {/* Minimal Top Metadata Strip */}
              <div
                className={`absolute ${
                  hasMultiplePhotos ? 'top-6' : 'top-3.5'
                } left-3.5 right-3.5 flex items-center justify-between gap-2 z-20 pointer-events-none`}
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  {hasMultiplePhotos && (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md text-white font-label text-[11px] font-medium tabular-nums">
                      {safePhotoIndex + 1}/{photos.length}
                    </span>
                  )}
                  {currentProfile.isOnline && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/90 backdrop-blur-md text-white font-label text-[11px] font-semibold shadow-xs">
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                        sensors
                      </span>
                      <span>Online agora</span>
                    </span>
                  )}
                </div>

                {onInspectCompatibility ? (
                  <button
                    type="button"
                    onClick={() => onInspectCompatibility(currentProfile)}
                    aria-label={`Ver detalhes de ${compatScore}% de afinidade`}
                    title="Ver afinidade detalhada"
                    className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#18151D]/95 backdrop-blur-md text-kupido-ink dark:text-white font-label text-[11px] font-semibold tabular-nums shadow-xs hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                  >
                    <span
                      className="material-symbols-outlined material-symbols-filled text-[12px] text-kupido-pink"
                      aria-hidden="true"
                    >
                      favorite
                    </span>
                    <span>{compatScore}% afinidade</span>
                    <span className="material-symbols-outlined text-[13px] opacity-70" aria-hidden="true">
                      info
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#18151D]/95 backdrop-blur-md text-kupido-ink dark:text-white font-label text-[11px] font-semibold tabular-nums shadow-xs">
                    <span
                      className="material-symbols-outlined material-symbols-filled text-[12px] text-kupido-pink"
                      aria-hidden="true"
                    >
                      favorite
                    </span>
                    <span>{compatScore}% afinidade</span>
                  </span>
                )}
              </div>

              {/* Clean Atmospheric Scrim + Interactive Profile Identity */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent pt-20 pb-4 px-4 pointer-events-none z-10">
                <button
                  type="button"
                  onClick={() => onInspectProfile(currentProfile)}
                  aria-label={`Ver perfil completo de ${currentProfile.name}`}
                  className="pointer-events-auto w-full text-left flex items-end justify-between gap-3 group/identity cursor-pointer focus:outline-none"
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h1 className="font-headline text-[24px] md:text-[26px] font-bold tracking-tight text-white tabular-nums truncate leading-none">
                        {currentProfile.name}, {currentProfile.age}
                      </h1>
                      <span
                        className="material-symbols-outlined material-symbols-filled text-[18px] text-[#38BDF8] shrink-0"
                        aria-label="Perfil verificado"
                      >
                        verified
                      </span>
                    </div>
                    <p className="font-body text-[13px] text-white/85 truncate">
                      {currentProfile.profession} · {currentProfile.city} · {currentProfile.lookingFor}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="font-body text-[12px] text-white/85 tabular-nums inline-flex items-center gap-0.5">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        location_on
                      </span>
                      {currentProfile.distanceKm} km
                    </span>
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-sm text-white/95 font-label text-[11px] font-medium group-hover/identity:bg-white/25 transition-colors">
                      <span>Ver perfil</span>
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        chevron_right
                      </span>
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Clean Editorial Bio & 4-Button Tactile Action Bar */}
            <div className="shrink-0 px-2 flex flex-col gap-2.5">
              <p className="font-body text-[14px] text-light-on-surface dark:text-dark-on-surface leading-relaxed text-pretty line-clamp-2">
                {currentProfile.bio}
              </p>

              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug">
                {currentProfile.interests.length > 0 && (
                  <>
                    <span className="font-medium text-light-on-surface/80 dark:text-dark-on-surface/85">
                      {currentProfile.interests.slice(0, 4).join(' · ')}
                    </span>
                    <span aria-hidden="true" className="text-light-outline dark:text-dark-outline">
                      /
                    </span>
                  </>
                )}
                <span>{currentProfile.languages.join(', ')}</span>
              </div>

              {actionFeedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl px-3 py-1.5 text-center font-label text-label-sm bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-ink dark:text-white"
                >
                  {actionFeedback}
                </div>
              )}

              <div className="flex items-center justify-center gap-3.5 sm:gap-4 pt-2 border-t border-black/[0.05] dark:border-white/[0.07]">
                <button
                  type="button"
                  disabled={canRewind && !hasLastPassed}
                  onClick={() => {
                    if (!canRewind) {
                      setShowRewindInfo(true);
                    } else if (hasLastPassed && onRewindLastPass) {
                      setPhotoSlide(0);
                      onRewindLastPass();
                    }
                  }}
                  aria-label={
                    !canRewind
                      ? `Recuperar perfil (bloqueado — desbloqueia no Nível ${REWIND_UNLOCK_LEVEL})`
                      : hasLastPassed
                        ? 'Recuperar último perfil rejeitado'
                        : 'Nenhum perfil rejeitado para recuperar'
                  }
                  title={
                    !canRewind
                      ? `Recuperar perfil · Desbloqueia no Nível ${REWIND_UNLOCK_LEVEL}`
                      : hasLastPassed
                        ? 'Recuperar último perfil rejeitado'
                        : 'Nenhum perfil rejeitado recentemente'
                  }
                  className={`relative w-11 h-11 rounded-full shadow-[0_4px_14px_rgba(20,18,24,0.06)] ring-1 flex items-center justify-center transition-all shrink-0 ${
                    !canRewind
                      ? 'bg-light-surface-container-low/90 dark:bg-[#231F2B]/85 text-light-outline dark:text-dark-outline ring-black/[0.06] dark:ring-white/[0.08] opacity-85 hover:opacity-100 active:scale-95 cursor-pointer'
                      : hasLastPassed
                        ? 'bg-white dark:bg-[#231F2B] text-amber-500 ring-amber-500/35 hover:bg-amber-50 dark:hover:bg-amber-500/10 active:scale-95 cursor-pointer'
                        : 'bg-white/60 dark:bg-[#231F2B]/60 text-light-outline dark:text-dark-outline ring-black/[0.05] dark:ring-white/[0.06] opacity-45 cursor-not-allowed'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    replay
                  </span>
                  {!canRewind && (
                    <span
                      className="material-symbols-outlined text-[11px] absolute bottom-1.5 right-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      aria-hidden="true"
                    >
                      lock
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPhotoSlide(0);
                    onDecision(currentProfile, false, false);
                  }}
                  aria-label="Passar perfil"
                  title="Passar"
                  className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-white dark:bg-[#231F2B] text-light-on-surface-variant dark:text-dark-on-surface-variant shadow-[0_6px_18px_rgba(20,18,24,0.08)] ring-1 ring-black/[0.06] dark:ring-white/[0.08] flex items-center justify-center hover:bg-light-surface-container-low dark:hover:bg-[#2D2837] hover:text-light-on-surface dark:hover:text-white active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[25px]" aria-hidden="true">
                    close
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPhotoSlide(0);
                    onDecision(currentProfile, true, true);
                  }}
                  aria-label="Super Like"
                  title="Super Like"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white dark:bg-[#231F2B] text-[#6D28D9] dark:text-[#C4B5FD] shadow-[0_4px_14px_rgba(109,40,217,0.12)] ring-1 ring-[#6D28D9]/15 dark:ring-[#C4B5FD]/25 flex items-center justify-center hover:bg-[#F5F3FF] dark:hover:bg-[#2E1A47] active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <span
                    className="material-symbols-outlined material-symbols-filled text-[21px]"
                    aria-hidden="true"
                  >
                    star
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPhotoSlide(0);
                    onDecision(currentProfile, true, false);
                  }}
                  aria-label="Gostar do perfil"
                  title="Gostar"
                  className="w-14 h-14 sm:w-15 sm:h-15 rounded-full bg-kupido-pink text-white shadow-[0_10px_24px_-4px_rgba(225,29,72,0.42)] flex items-center justify-center hover:brightness-95 active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <span
                    className="material-symbols-outlined material-symbols-filled text-[27px]"
                    aria-hidden="true"
                  >
                    favorite
                  </span>
                </button>
              </div>
            </div>
          </section>
        ) : (
          /* Refined Atmospheric Empty State (replaces blank wireframe box) */
          <div className="flex-1 lg:min-h-[540px] surface-card rounded-[28px] p-8 text-center flex flex-col items-center justify-center gap-6 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-gradient-to-b from-kupido-pink/15 to-transparent blur-2xl"
            />

            {/* Layered Radar / Card Silhouette Illustration */}
            <div className="relative flex items-center justify-center w-28 h-28" aria-hidden="true">
              <span className="absolute inset-0 rounded-full border border-kupido-pink/15" />
              <span className="absolute inset-3 rounded-full border border-kupido-pink/25" />
              <div className="relative w-14 h-14 rounded-2xl bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-lg flex items-center justify-center rotate-3">
                <span className="material-symbols-outlined text-[26px]">explore</span>
              </div>
            </div>

            <div className="relative z-10 flex flex-col gap-2 max-w-xs">
              <h2 className="font-headline text-[22px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface text-balance">
                Por agora, viu todos os perfis
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                {applyStrictFilters
                  ? `Nenhum perfil de ${user.interestedIn.toLowerCase()} corresponde aos filtros atuais de idade e distância.`
                  : `Assim que novas pessoas de ${user.interestedIn.toLowerCase()} entrarem perto de si, vão aparecer aqui.`}
              </p>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full max-w-xs">
              <button
                type="button"
                onClick={onRefreshFromDb}
                className="w-full px-6 py-3 min-h-[46px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md shadow-sm hover:opacity-90 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  refresh
                </span>
                <span>Atualizar perfis</span>
              </button>
              {applyStrictFilters && (
                <button
                  type="button"
                  onClick={onToggleFilters}
                  className="w-full px-5 py-3 min-h-[46px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-ink dark:text-white font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] active:scale-[0.98] transition-all cursor-pointer"
                >
                  Alargar filtros
                </button>
              )}
              {onOpenSpeedDating && !applyStrictFilters && (
                <button
                  type="button"
                  onClick={onOpenSpeedDating}
                  className="w-full px-5 py-3 min-h-[46px] rounded-full bg-kupido-pink text-white font-label text-label-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    timer
                  </span>
                  <span>Speed Dating</span>
                </button>
              )}
              {hasLastPassed && (
                <button
                  type="button"
                  onClick={() => {
                    if (!canRewind) {
                      setShowRewindInfo(true);
                    } else if (onRewindLastPass) {
                      setPhotoSlide(0);
                      onRewindLastPass();
                    }
                  }}
                  className={`w-full sm:col-span-2 px-5 py-3 min-h-[46px] rounded-full font-label text-label-md active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    canRewind
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30 hover:bg-amber-500/25'
                      : 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {canRewind ? 'replay' : 'lock'}
                  </span>
                  <span>
                    {canRewind
                      ? 'Recuperar último perfil'
                      : `Recuperar perfil (Nível ${REWIND_UNLOCK_LEVEL})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Desktop Right Summary & Quick Controls */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col gap-4 sticky top-22">
        <div className="surface-card rounded-[24px] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ProfileAvatar
                src={user.profilePhoto}
                name={user.displayName || user.fullName || 'K'}
                className="w-12 h-12 rounded-2xl"
                textClassName="text-title-lg"
              />
              <div className="min-w-0">
                <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                  {user.displayName || 'Membro'}
                  {showAge ? `, ${userAge}` : ''}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {user.city || 'Maputo'} · {user.lookingFor}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenPreferences}
              className="px-3.5 py-2 min-h-[38px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-ink dark:text-white font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-white/[0.14] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Preferências
            </button>
          </div>

          <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 text-body-sm">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {applyStrictFilters
                ? `${user.interestedIn} · ${user.minAge}–${user.maxAge} anos · ${user.maxDistanceKm} km`
                : `A mostrar ${user.interestedIn.toLowerCase()} (todas as idades)`}
            </span>
            <button
              type="button"
              onClick={onToggleFilters}
              className="font-label text-label-sm text-kupido-pink hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {applyStrictFilters ? 'Alargar' : 'Restringir'}
            </button>
          </div>
        </div>

        {onOpenSpeedDating && (
          <button
            type="button"
            onClick={onOpenSpeedDating}
            className="surface-card rounded-[24px] p-4 flex items-center justify-between gap-3 text-left hover:bg-light-surface-container-low/70 dark:hover:bg-white/[0.06] transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-kupido-pink text-white flex items-center justify-center shrink-0 shadow-xs">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  timer
                </span>
              </div>
              <div className="min-w-0">
                <div className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface group-hover:text-kupido-pink transition-colors">
                  Speed Dating ❤️
                </div>
              </div>
            </div>
            <span className="material-symbols-outlined text-[20px] text-kupido-pink shrink-0" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        )}

        <div className="surface-card rounded-[24px] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Conversas e matches
            </h3>
            <button
              type="button"
              onClick={() => onOpenMessages()}
              className="font-label text-label-sm text-kupido-pink hover:underline whitespace-nowrap cursor-pointer"
            >
              Ver todas
            </button>
          </div>

          {matches.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-2">
              Ainda não tem matches. Curta perfis para começar uma conversa.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.08]">
              {matches.slice(0, 4).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenMessages(m.id)}
                  className="py-2.5 flex items-center gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-white/[0.05] rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <ProfileAvatar src={m.photoUrl} name={m.name} className="w-10 h-10 rounded-full" />
                    {m.isOnline && (
                      <span
                        title="Online agora"
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#18151D]"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {m.name}, {m.age}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {m.isOnline ? 'Online agora · ' : ''}
                      {m.city} · {m.profession}
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {showRewindInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discover-rewind-lock-title"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-[28px] bg-light-surface-bright dark:bg-[#18151D] p-6 shadow-2xl ring-1 ring-black/[0.06] dark:ring-white/[0.1] flex flex-col gap-4 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                replay
              </span>
            </div>

            <div className="inline-flex items-center justify-center gap-1.5">
              <h2
                id="discover-rewind-lock-title"
                className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface"
              >
                Recuperar perfil
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 font-label text-[11px] font-bold">
                Nível {REWIND_UNLOCK_LEVEL}
              </span>
            </div>

            <div className="rounded-2xl bg-light-surface-container-low dark:bg-white/[0.05] p-3 flex flex-col gap-1.5 text-left">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Nível atual: {myLevel} de {REWIND_UNLOCK_LEVEL}
                </span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {Math.min(currentPoints, REWIND_UNLOCK_POINTS)}/{REWIND_UNLOCK_POINTS} pts
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((currentPoints / REWIND_UNLOCK_POINTS) * 100))}%`,
                  }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {onOpenRewardsModal && (
                <button
                  type="button"
                  onClick={() => {
                    setShowRewindInfo(false);
                    onOpenRewardsModal();
                  }}
                  className="w-full py-3 min-h-[44px] rounded-full bg-kupido-pink text-white font-label text-label-md hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer"
                >
                  Ver como ganhar pontos
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowRewindInfo(false)}
                className="w-full py-2.5 min-h-[42px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
