import { DiscoverProfile, RegistrationData } from '../../types/kupido';
import { computeCompatibilityBreakdown } from '../../utils/compatibility';
import { ProfileAvatar } from './ProfileAvatar';

interface CompatibilityModalProps {
  user: RegistrationData;
  profile: DiscoverProfile;
  onInspectProfile?: (profile: DiscoverProfile) => void;
  onClose: () => void;
}

export function CompatibilityModal({
  user,
  profile,
  onInspectProfile,
  onClose,
}: CompatibilityModalProps) {
  const breakdown = computeCompatibilityBreakdown(user, profile);
  const firstName = profile.name.split(' ')[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="compat-modal-title"
      className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md bg-light-surface-bright dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl ring-1 ring-black/[0.06] dark:ring-white/[0.1] p-5 sm:p-6 flex flex-col gap-5 max-h-[90dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ProfileAvatar
              src={profile.photoUrl}
              name={profile.name}
              className="w-12 h-12 rounded-full ring-2 ring-kupido-pink/35 shrink-0"
            />
            <h2
              id="compat-modal-title"
              className="font-headline text-[18px] font-bold truncate min-w-0"
            >
              Afinidade com {firstName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar afinidade detalhada"
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Overall Score Banner */}
        <div className="rounded-3xl bg-light-surface-container-low dark:bg-white/[0.05] p-4 flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Compatibilidade geral
            </span>
            <span className="font-headline text-[15px] font-semibold">
              {breakdown.total >= 92
                ? 'Sintonia excelente'
                : breakdown.total >= 85
                  ? 'Alta compatibilidade'
                  : 'Boa base para se conhecerem'}
            </span>
          </div>
          <div className="px-4 py-2 rounded-2xl bg-kupido-pink text-white font-headline text-[22px] font-bold tabular-nums shadow-sm shrink-0">
            {breakdown.total}%
          </div>
        </div>

        {/* 4 Breakdown Pillars */}
        <div className="flex flex-col gap-3.5">
          {breakdown.pillars.map((pillar) => (
            <div
              key={pillar.id}
              className="rounded-2xl bg-light-surface-container-low/75 dark:bg-white/[0.04] p-3.5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="material-symbols-outlined text-[19px] text-kupido-pink shrink-0"
                    aria-hidden="true"
                  >
                    {pillar.icon}
                  </span>
                  <span className="font-label text-label-md truncate">{pillar.label}</span>
                </div>
                <span className="font-mono text-[15px] font-bold text-kupido-pink tabular-nums shrink-0">
                  {pillar.percentage}%
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-black/[0.07] dark:bg-white/[0.1] overflow-hidden">
                <div
                  className="h-full rounded-full bg-kupido-pink transition-all duration-300"
                  style={{ width: `${pillar.percentage}%` }}
                />
              </div>

              <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {pillar.detail}
              </p>
            </div>
          ))}
        </div>

        {/* Shared Interests Chips */}
        {breakdown.sharedInterests.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Interesses em comum ({breakdown.sharedInterests.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {breakdown.sharedInterests.map((interest) => (
                <span
                  key={interest}
                  className="px-3 py-1 rounded-full bg-kupido-pink/12 text-kupido-pink font-label text-[12px] font-semibold"
                >
                  {interest}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          {onInspectProfile && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onInspectProfile(profile);
              }}
              className="flex-1 py-3 min-h-[44px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              Ver perfil completo
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 min-h-[44px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
