import { MAX_KUPIDO_LEVEL, MAX_KUPIDO_POINTS } from '../../data/roomsAndRewardsData';
import { DiscoverProfile } from '../../types/kupido';

interface LikesTabProps {
  dailyPicks: DiscoverProfile[];
  likedYouProfiles: DiscoverProfile[];
  actionFeedback: string | null;
  canSeeAdmirers?: boolean;
  myLevel?: number;
  currentPoints?: number;
  getCompatibility: (profile: DiscoverProfile) => number;
  onLikeProfile: (profile: DiscoverProfile, isSuper?: boolean) => void;
  onPreviewProfile: (profile: DiscoverProfile) => void;
  onInspectCompatibility?: (profile: DiscoverProfile) => void;
  onOpenRewardsModal?: () => void;
  onOpenSecretAdmirers?: () => void;
  onGoToDiscover?: () => void;
}

export function LikesTab({
  dailyPicks,
  likedYouProfiles,
  actionFeedback,
  canSeeAdmirers = false,
  myLevel = 1,
  currentPoints = 0,
  getCompatibility,
  onLikeProfile,
  onPreviewProfile,
  onInspectCompatibility,
  onOpenRewardsModal,
  onOpenSecretAdmirers,
  onGoToDiscover,
}: LikesTabProps) {
  const pointsMissing = Math.max(0, MAX_KUPIDO_POINTS - currentPoints);
  const maxProgressPct = Math.min(100, Math.round((currentPoints / MAX_KUPIDO_POINTS) * 100));

  return (
    <div className="max-w-md lg:max-w-5xl mx-auto w-full flex flex-col gap-7">
      {actionFeedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl px-4 py-2.5 text-center font-label text-label-md bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs"
        >
          {actionFeedback}
        </div>
      )}

      {/* Sugestões do Dia */}
      <section aria-label="Sugestões do dia" className="flex flex-col gap-3.5">
        <div className="flex items-end justify-between gap-2 px-0.5">
          <h1 className="font-headline text-[22px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Sugestões do dia
          </h1>
          <span className="font-label text-[12px] font-semibold text-kupido-pink whitespace-nowrap">
            Seleção diária
          </span>
        </div>

        {dailyPicks.length === 0 ? (
          <div className="surface-card rounded-[24px] p-7 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[28px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              auto_awesome
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
              Já interagiu com todas as sugestões de hoje.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {dailyPicks.map((profile) => {
              const compat = getCompatibility(profile);
              return (
                <article
                  key={profile.id}
                  className="relative aspect-[3/4] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-8px_rgba(20,18,24,0.16)] bg-light-surface-container-low dark:bg-[#1E1A24] group"
                >
                  <button
                    type="button"
                    onClick={() => onPreviewProfile(profile)}
                    className="w-full h-full block text-left cursor-pointer"
                    aria-label={`Ver perfil de ${profile.name}`}
                  >
                    {profile.photoUrl ? (
                      <img
                        src={profile.photoUrl}
                        alt={`${profile.name}, ${profile.age}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-step-transition"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#FFE4EA] via-[#F4F3F6] to-[#EDE9FE] dark:from-[#3B1826] dark:via-[#1F1C26] dark:to-[#29203B] flex flex-col items-center justify-center p-4 text-center">
                        <div className="w-14 h-14 rounded-full bg-white dark:bg-[#231F2B] shadow-xs flex items-center justify-center mb-2">
                          <span className="font-headline text-title-lg text-kupido-pink">
                            {profile.name.charAt(0)}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {profile.profession}
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="absolute top-3 left-3">
                    {onInspectCompatibility ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectCompatibility(profile);
                        }}
                        aria-label={`Ver detalhes de ${compat}% de afinidade`}
                        title="Ver afinidade detalhada"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#18151D]/95 backdrop-blur-md text-kupido-ink dark:text-white font-label text-[11px] font-semibold tabular-nums shadow-xs hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                      >
                        <span
                          className="material-symbols-outlined material-symbols-filled text-[11px] text-kupido-pink"
                          aria-hidden="true"
                        >
                          favorite
                        </span>
                        <span>{compat}%</span>
                      </button>
                    ) : (
                      <span className="pointer-events-none inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#18151D]/95 backdrop-blur-md text-kupido-ink dark:text-white font-label text-[11px] font-semibold tabular-nums shadow-xs">
                        <span
                          className="material-symbols-outlined material-symbols-filled text-[11px] text-kupido-pink"
                          aria-hidden="true"
                        >
                          favorite
                        </span>
                        {compat}%
                      </span>
                    )}
                  </div>

                  {profile.isOnline && (
                    <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/90 backdrop-blur-md text-white font-label text-[10.5px] font-semibold shadow-xs">
                      <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                        sensors
                      </span>
                      <span>Online</span>
                    </span>
                  )}

                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-12 pb-3.5 px-3.5 flex items-end justify-between gap-2 pointer-events-none">
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-[16px] font-bold text-white tabular-nums truncate">
                        {profile.name.split(' ')[0]}, {profile.age}
                      </span>
                      <span className="font-body text-[12px] text-white/80 tabular-nums truncate">
                        {profile.city} · {profile.distanceKm} km
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onLikeProfile(profile, false);
                      }}
                      aria-label={`Gostar de ${profile.name}`}
                      className="pointer-events-auto w-10 h-10 rounded-full bg-kupido-pink text-white flex items-center justify-center shrink-0 shadow-md hover:brightness-95 active:scale-95 transition-all cursor-pointer"
                    >
                      <span
                        className="material-symbols-outlined material-symbols-filled text-[18px]"
                        aria-hidden="true"
                      >
                        favorite
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Admiradores Secretos — Jogo de Adivinhação */}
      {onOpenSecretAdmirers && (
        <section
          aria-label="Admiradores secretos"
          className="rounded-[24px] bg-gradient-to-r from-[#BE123C] via-[#E11D48] to-[#7C3AED] text-white p-5 shadow-[0_14px_34px_-10px_rgba(225,29,72,0.35)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/18 backdrop-blur-md ring-1 ring-white/25 flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined material-symbols-filled text-[23px]"
                aria-hidden="true"
              >
                mystery
              </span>
            </div>
            <div className="min-w-0 flex items-center gap-2 flex-wrap">
              <h2 className="font-headline text-[18px] font-bold leading-tight">
                Admiradores secretos
              </h2>
              {likedYouProfiles.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-label font-semibold tabular-nums">
                  {likedYouProfiles.length}{' '}
                  {likedYouProfiles.length === 1 ? 'interessado' : 'interessados'}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSecretAdmirers}
            className="px-5 py-2.5 min-h-[44px] rounded-full bg-white text-[#BE123C] font-label text-label-md font-semibold shadow-sm hover:bg-rose-50 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              psychology_alt
            </span>
            <span>{likedYouProfiles.length > 0 ? 'Tentar adivinhar' : 'Ver admiradores'}</span>
          </button>
        </section>
      )}

      {/* Quem curtiu você (Revelado apenas no Nível máximo) */}
      <section aria-label="Curtiram você" className="flex flex-col gap-3.5">
        <div className="flex items-end justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-headline text-[20px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Quem curtiu você
            </h2>
            {canSeeAdmirers ? (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-label text-[11px] font-semibold">
                Nível máximo liberado
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-kupido-pink/12 text-kupido-pink font-label text-[11px] font-semibold inline-flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  lock
                </span>
                <span>Nível {MAX_KUPIDO_LEVEL}</span>
              </span>
            )}
          </div>
          <span className="font-label text-[12px] font-semibold text-kupido-pink tabular-nums shrink-0">
            {likedYouProfiles.length} {likedYouProfiles.length === 1 ? 'curtida' : 'curtidas'}
          </span>
        </div>

        {!canSeeAdmirers ? (
          <div className="flex flex-col gap-4">
            {/* Unlock Banner for Max Level */}
            <div className="surface-card rounded-[24px] p-5 flex flex-col gap-4 border border-kupido-pink/20">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-kupido-pink/12 text-kupido-pink flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                    visibility_lock
                  </span>
                </div>
                <div className="flex-1 min-w-0 flex items-center">
                  <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
                    {likedYouProfiles.length > 0
                      ? `${likedYouProfiles.length} ${
                          likedYouProfiles.length === 1
                            ? 'pessoa já clicou no coração em ti!'
                            : 'pessoas já clicaram no coração em ti!'
                        }`
                      : 'Quem curtiu você'}
                  </h3>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Seu progresso: Nível {myLevel} de {MAX_KUPIDO_LEVEL}
                  </span>
                  <span className="font-mono font-bold text-kupido-pink tabular-nums">
                    {currentPoints}/{MAX_KUPIDO_POINTS} pts (faltam {pointsMissing})
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-kupido-pink transition-all duration-300"
                    style={{ width: `${maxProgressPct}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                {onOpenRewardsModal && (
                  <button
                    type="button"
                    onClick={onOpenRewardsModal}
                    className="flex-1 px-4 py-2.5 min-h-[44px] rounded-full bg-kupido-pink text-white font-label text-label-md hover:brightness-95 active:scale-[0.98] transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      workspace_premium
                    </span>
                    <span>Ver como ganhar pontos</span>
                  </button>
                )}
                {onGoToDiscover && (
                  <button
                    type="button"
                    onClick={onGoToDiscover}
                    className="px-4 py-2.5 min-h-[44px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      explore
                    </span>
                    <span>Ir para Descobrir</span>
                  </button>
                )}
              </div>
            </div>

            {/* Blurred Mystery Cards (never leaks identity or photo before Level 8) */}
            {likedYouProfiles.length > 0 && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                {likedYouProfiles.map((profile) => (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => onOpenRewardsModal?.()}
                    aria-label={`Curtida secreta — desbloqueia no Nível ${MAX_KUPIDO_LEVEL}`}
                    className="relative aspect-[3/4] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-8px_rgba(20,18,24,0.16)] bg-light-surface-container-low dark:bg-[#1E1A24] text-left cursor-pointer group"
                  >
                    {profile.photoUrl ? (
                      <img
                        src={profile.photoUrl}
                        alt="Admirador secreto"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center blur-xl scale-125 brightness-90"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#FF5E7E]/30 via-[#F4F3F6] to-[#7C3AED]/30 dark:from-[#3B1826] dark:via-[#1F1C26] dark:to-[#29203B]" />
                    )}

                    <div className="absolute inset-0 bg-black/25 flex flex-col items-center justify-center p-3 text-center gap-2">
                      <div className="w-12 h-12 rounded-full bg-white/90 dark:bg-[#18151D]/90 text-kupido-pink flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                        <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                          lock
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-white font-label text-[11px] font-semibold">
                        Desbloqueia no Nív. {MAX_KUPIDO_LEVEL}
                      </span>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-10 pb-3.5 px-3.5">
                      <div className="font-headline text-[15px] font-bold text-white">
                        Alguém especial
                      </div>
                      <div className="font-body text-[12px] text-white/80">
                        Clicou no coração em ti
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : likedYouProfiles.length === 0 ? (
          <div className="surface-card rounded-[24px] p-7 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[28px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              favorite_border
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
              Já respondeu a todas as curtidas recebidas. Veja os seus matches em Mensagens.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {likedYouProfiles.map((profile, idx) => {
              const isSuperLike = idx % 2 === 1;
              return (
                <article
                  key={profile.id}
                  className="relative aspect-[3/4] rounded-[22px] overflow-hidden shadow-[0_10px_28px_-8px_rgba(20,18,24,0.16)] bg-light-surface-container-low dark:bg-[#1E1A24] group"
                >
                  <button
                    type="button"
                    onClick={() => onPreviewProfile(profile)}
                    className="w-full h-full block text-left cursor-pointer"
                    aria-label={`Ver perfil de ${profile.name}`}
                  >
                    {profile.photoUrl ? (
                      <img
                        src={profile.photoUrl}
                        alt={`${profile.name}, ${profile.age}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-step-transition"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#FFE4EA] via-[#F4F3F6] to-[#EDE9FE] dark:from-[#3B1826] dark:via-[#1F1C26] dark:to-[#29203B] flex flex-col items-center justify-center p-4 text-center">
                        <div className="w-14 h-14 rounded-full bg-white dark:bg-[#231F2B] shadow-xs flex items-center justify-center mb-2">
                          <span className="font-headline text-title-lg text-kupido-pink">
                            {profile.name.charAt(0)}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {profile.city}
                        </span>
                      </div>
                    )}
                  </button>

                  {profile.isOnline && (
                    <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/90 backdrop-blur-md text-white font-label text-[10.5px] font-semibold shadow-xs">
                      <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                        sensors
                      </span>
                      <span>Online</span>
                    </span>
                  )}

                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-12 pb-3.5 px-3.5 flex items-end justify-between gap-2 pointer-events-none">
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-[16px] font-bold text-white tabular-nums truncate">
                        {profile.name.split(' ')[0]}, {profile.age}
                      </span>
                      <span className="font-body text-[12px] text-white/80 truncate">
                        {isSuperLike ? 'Super Like' : 'Curtiu você'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onLikeProfile(profile, isSuperLike);
                      }}
                      aria-label={`Retribuir like a ${profile.name}`}
                      className={`pointer-events-auto w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0 shadow-md hover:scale-105 active:scale-95 transition-transform cursor-pointer ${
                        isSuperLike ? 'text-[#6D28D9]' : 'text-kupido-pink'
                      }`}
                    >
                      <span
                        className="material-symbols-outlined material-symbols-filled text-[18px]"
                        aria-hidden="true"
                      >
                        {isSuperLike ? 'star' : 'favorite'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
