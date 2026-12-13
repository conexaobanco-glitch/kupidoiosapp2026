import { useState } from 'react';
import {
  KUPIDO_LEVELS,
  KUPIDO_POINT_RULES,
  REWARD_BADGES,
  REWARD_FRAMES,
  REWARD_TITLES,
  UNLOCKABLE_FEATURES,
  getFrameMeta,
  getLevelForPoints,
} from '../../data/roomsAndRewardsData';
import { UserRewardsState } from '../../services/roomsService';
import {
  ACCENT_COLOR_PRESETS,
  AppSettings,
  PROFILE_BANNER_PRESETS,
} from '../../utils/appSettings';
import { ProfileAvatar } from './ProfileAvatar';

interface RewardsModalProps {
  userName: string;
  userPhoto: string | null;
  rewards: UserRewardsState;
  settings: AppSettings;
  onEquipRewards: (
    patch: Partial<
      Pick<
        UserRewardsState,
        'equippedBadge' | 'equippedFrame' | 'equippedTitle' | 'roomHighlight'
      >
    >
  ) => Promise<void>;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onClose: () => void;
}

export function RewardsModal({
  userName,
  userPhoto,
  rewards,
  settings,
  onEquipRewards,
  onUpdateSettings,
  onClose,
}: RewardsModalProps) {
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const levelInfo = getLevelForPoints(rewards.points);
  const myLevel = levelInfo.current.level;
  const activeFrame = getFrameMeta(rewards.equippedFrame);

  const handleEquip = async (
    patch: Partial<
      Pick<
        UserRewardsState,
        'equippedBadge' | 'equippedFrame' | 'equippedTitle' | 'roomHighlight'
      >
    >,
    successMsg: string
  ) => {
    setSaving(true);
    setFeedback(null);
    try {
      await onEquipRewards(patch);
      setFeedback(successMsg);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Não foi possível guardar a personalização.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rewards-modal-title"
    >
      <div className="w-full sm:max-w-xl max-h-[92dvh] bg-light-surface-bright dark:bg-[#18151D] rounded-t-[28px] sm:rounded-[28px] shadow-2xl ring-1 ring-black/[0.06] dark:ring-white/[0.1] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <h2
            id="rewards-modal-title"
            className="font-headline text-[19px] font-bold text-light-on-surface dark:text-dark-on-surface"
          >
            Kupido Points e Níveis
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface flex items-center justify-center hover:bg-light-surface-container cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
          {feedback && (
            <div
              role="status"
              className="rounded-2xl bg-kupido-pink/12 text-kupido-pink px-3.5 py-2 font-label text-label-sm"
            >
              {feedback}
            </div>
          )}

          {/* Current Level Card */}
          <div className="rounded-3xl bg-light-surface-container-low dark:bg-white/[0.05] p-4 flex items-center gap-4">
            <div className={`rounded-full p-0.5 shrink-0 ${activeFrame.ringClass}`}>
              <ProfileAvatar
                src={userPhoto}
                name={userName}
                className="w-16 h-16 rounded-full"
              />
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                  Nível {myLevel} · {levelInfo.current.name}
                </span>
                <span className="font-mono text-[14px] font-bold text-kupido-pink tabular-nums shrink-0">
                  {rewards.points} pts
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden">
                <div
                  className="h-full rounded-full bg-kupido-pink transition-all duration-300"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="truncate">Título ativo: {rewards.equippedTitle}</span>
                {levelInfo.next ? (
                  <span className="shrink-0 tabular-nums">
                    +{levelInfo.pointsToNext} pts para Nív. {levelInfo.next.level}
                  </span>
                ) : (
                  <span className="shrink-0 text-kupido-pink font-semibold">Nível máximo!</span>
                )}
              </div>
            </div>
          </div>

          {/* 0. Funções desbloqueáveis do sistema */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Funções desbloqueáveis
              </h3>
              <span className="font-label text-[11.5px] text-kupido-pink font-semibold tabular-nums">
                {UNLOCKABLE_FEATURES.filter((f) => myLevel >= f.minLevel).length}/
                {UNLOCKABLE_FEATURES.length} ativas
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {UNLOCKABLE_FEATURES.map((feat) => {
                const unlocked = myLevel >= feat.minLevel;
                const isToggleable =
                  feat.id === 'high_compat_filter' ||
                  feat.id === 'card_glow' ||
                  feat.id === 'vip_status_badge';
                const activeToggle =
                  feat.id === 'high_compat_filter'
                    ? settings.highCompatOnly
                    : feat.id === 'card_glow'
                      ? settings.cardGlowEnabled
                      : settings.showVipStatus;

                return (
                  <div
                    key={feat.id}
                    className={`p-3 rounded-2xl flex items-center justify-between gap-3 ${
                      unlocked
                        ? 'bg-light-surface-container-low dark:bg-white/[0.06]'
                        : 'bg-black/[0.03] dark:bg-white/[0.03] opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[19px] shrink-0 ${
                          unlocked
                            ? 'text-kupido-pink'
                            : 'text-light-outline dark:text-dark-outline'
                        }`}
                        aria-hidden="true"
                      >
                        {feat.icon}
                      </span>
                      <div className="min-w-0 font-label text-[12.5px] font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5 flex-wrap">
                        <span>{feat.title}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] text-[10px]">
                          {feat.areaLabel}
                        </span>
                      </div>
                    </div>

                    {!unlocked ? (
                      <span className="px-2.5 py-1 rounded-full bg-black/[0.06] dark:bg-white/[0.08] font-label text-[11px] shrink-0">
                        Nív. {feat.minLevel}
                      </span>
                    ) : isToggleable ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (feat.id === 'high_compat_filter') {
                            onUpdateSettings({ highCompatOnly: !settings.highCompatOnly });
                            setFeedback(
                              !settings.highCompatOnly
                                ? 'Filtro Alta Sintonia (≥ 80%) ativado em Descobrir!'
                                : 'Filtro Alta Sintonia desativado.'
                            );
                          } else if (feat.id === 'card_glow') {
                            onUpdateSettings({ cardGlowEnabled: !settings.cardGlowEnabled });
                            setFeedback(
                              !settings.cardGlowEnabled
                                ? 'Brilho premium nos cartões ativado!'
                                : 'Brilho premium desativado.'
                            );
                          } else if (feat.id === 'vip_status_badge') {
                            onUpdateSettings({ showVipStatus: !settings.showVipStatus });
                            setFeedback(
                              !settings.showVipStatus
                                ? 'Selo VIP visível no teu perfil!'
                                : 'Selo VIP ocultado.'
                            );
                          }
                        }}
                        className={`px-3 py-1 rounded-full font-label text-[11px] shrink-0 cursor-pointer ${
                          activeToggle
                            ? 'bg-kupido-pink text-white'
                            : 'bg-black/[0.08] dark:bg-white/[0.12] text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {activeToggle ? 'Ativa' : 'Ativar'}
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-label text-[11px] font-semibold shrink-0">
                        Liberada
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 1. Emblemas */}
          <section className="flex flex-col gap-2.5">
            <h3 className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Emblemas especiais
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {REWARD_BADGES.map((badge) => {
                const unlocked = myLevel >= badge.minLevel;
                const equipped = rewards.equippedBadge === badge.id;
                return (
                  <button
                    key={badge.id}
                    type="button"
                    disabled={!unlocked || saving}
                    onClick={() =>
                      void handleEquip(
                        { equippedBadge: badge.id },
                        `Emblema "${badge.label}" equipado!`
                      )
                    }
                    className={`p-3 rounded-2xl text-left flex items-center gap-2.5 transition-all ${
                      equipped
                        ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs cursor-pointer'
                        : unlocked
                          ? 'bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.1] cursor-pointer'
                          : 'bg-black/[0.03] dark:bg-white/[0.03] text-light-outline dark:text-dark-outline opacity-65 cursor-not-allowed'
                    }`}
                  >
                    <span className="text-[20px] leading-none shrink-0" aria-hidden="true">
                      {badge.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="font-label text-[12.5px] font-semibold truncate">
                        {badge.label}
                      </div>
                      <div className="font-body text-[11px] opacity-75">
                        {equipped ? 'Ativo' : unlocked ? 'Desbloqueado' : `Nível ${badge.minLevel}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Molduras para fotografias */}
          <section className="flex flex-col gap-2.5">
            <h3 className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Molduras para fotografias
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {REWARD_FRAMES.map((frame) => {
                const unlocked = myLevel >= frame.minLevel;
                const equipped = rewards.equippedFrame === frame.id;
                return (
                  <button
                    key={frame.id}
                    type="button"
                    disabled={!unlocked || saving}
                    onClick={() =>
                      void handleEquip(
                        { equippedFrame: frame.id },
                        `Moldura "${frame.label}" aplicada!`
                      )
                    }
                    className={`p-3 rounded-2xl text-left flex items-center gap-2.5 transition-all ${
                      equipped
                        ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs cursor-pointer'
                        : unlocked
                          ? 'bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.1] cursor-pointer'
                          : 'bg-black/[0.03] dark:bg-white/[0.03] text-light-outline dark:text-dark-outline opacity-65 cursor-not-allowed'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-full shrink-0 border-2"
                      style={{ borderColor: frame.previewHex }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="font-label text-[12.5px] font-semibold truncate">
                        {frame.label}
                      </div>
                      <div className="font-body text-[11px] opacity-75">
                        {equipped ? 'Ativa' : unlocked ? 'Equipar' : `Nível ${frame.minLevel}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Títulos no perfil */}
          <section className="flex flex-col gap-2.5">
            <h3 className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Títulos no perfil
            </h3>
            <div className="flex flex-wrap gap-2">
              {REWARD_TITLES.map((title) => {
                const unlocked = myLevel >= title.minLevel;
                const equipped = rewards.equippedTitle === title.id;
                return (
                  <button
                    key={title.id}
                    type="button"
                    disabled={!unlocked || saving}
                    onClick={() =>
                      void handleEquip(
                        { equippedTitle: title.id },
                        `Título "${title.label}" ativado!`
                      )
                    }
                    className={`px-3.5 py-2 min-h-[38px] rounded-full font-label text-[12px] inline-flex items-center gap-1.5 transition-all ${
                      equipped
                        ? 'bg-kupido-pink text-white cursor-pointer'
                        : unlocked
                          ? 'bg-light-surface-container-low dark:bg-white/[0.06] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container cursor-pointer'
                          : 'bg-black/[0.03] dark:bg-white/[0.03] text-light-outline dark:text-dark-outline opacity-65 cursor-not-allowed'
                    }`}
                  >
                    <span>{title.label}</span>
                    {!unlocked && <span className="text-[10.5px]">· Nív. {title.minLevel}</span>}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Cores, Capas de Perfil e Destaque nas Salas */}
          <section className="flex flex-col gap-3">
            <h3 className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Cores, capas de perfil e destaque nas salas
            </h3>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {ACCENT_COLOR_PRESETS.map((preset) => {
                const reqLvl = preset.minLevel || 1;
                const unlocked = myLevel >= reqLvl;
                const selected = settings.accentColor === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!unlocked}
                    title={unlocked ? preset.label : `${preset.label} (desbloqueia no Nível ${reqLvl})`}
                    onClick={() => {
                      onUpdateSettings({ accentColor: preset.id });
                      setFeedback(`Tema "${preset.label}" aplicado!`);
                    }}
                    className={`h-10 rounded-xl flex items-center justify-center relative transition-transform ${
                      !unlocked
                        ? 'opacity-40 cursor-not-allowed'
                        : selected
                          ? 'ring-2 ring-offset-2 ring-kupido-ink dark:ring-white dark:ring-offset-[#18151D] scale-105 cursor-pointer'
                          : 'hover:scale-105 cursor-pointer'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected ? (
                      <span className="material-symbols-outlined text-[17px] text-white" aria-hidden="true">
                        check
                      </span>
                    ) : !unlocked ? (
                      <span className="inline-flex items-center gap-0.5 text-white font-label text-[10px] font-bold">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          lock
                        </span>
                        <span>N{reqLvl}</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-5 gap-2">
              {PROFILE_BANNER_PRESETS.map((banner) => {
                const unlocked = myLevel >= banner.minLevel;
                const selected = settings.profileBanner === banner.id;
                return (
                  <button
                    key={banner.id}
                    type="button"
                    disabled={!unlocked}
                    title={
                      unlocked
                        ? `Capa ${banner.label}`
                        : `Capa ${banner.label} (desbloqueia no Nível ${banner.minLevel})`
                    }
                    onClick={() => {
                      onUpdateSettings({ profileBanner: banner.id });
                      setFeedback(`Capa "${banner.label}" aplicada ao teu perfil!`);
                    }}
                    className={`h-10 rounded-xl flex items-center justify-center transition-transform ${
                      !unlocked
                        ? 'opacity-40 cursor-not-allowed'
                        : selected
                          ? 'ring-2 ring-offset-2 ring-kupido-ink dark:ring-white dark:ring-offset-[#18151D] scale-105 cursor-pointer'
                          : 'hover:scale-105 cursor-pointer'
                    }`}
                    style={{ background: banner.previewCss }}
                  >
                    {selected ? (
                      <span
                        className={`material-symbols-outlined text-[17px] ${
                          banner.id === 'none' ? 'text-kupido-ink' : 'text-white'
                        }`}
                        aria-hidden="true"
                      >
                        check
                      </span>
                    ) : !unlocked ? (
                      <span className="inline-flex items-center gap-0.5 text-white font-label text-[10px] font-bold drop-shadow">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          lock
                        </span>
                        <span>N{banner.minLevel}</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={myLevel < 4 || saving}
              onClick={() =>
                void handleEquip(
                  { roomHighlight: !rewards.roomHighlight },
                  !rewards.roomHighlight
                    ? 'Destaque nas salas ativado!'
                    : 'Destaque nas salas desativado.'
                )
              }
              className={`w-full p-3.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors ${
                myLevel < 4
                  ? 'bg-black/[0.03] dark:bg-white/[0.03] opacity-65 cursor-not-allowed'
                  : 'bg-light-surface-container-low dark:bg-white/[0.06] hover:bg-light-surface-container dark:hover:bg-white/[0.1] cursor-pointer'
              }`}
            >
              <div className="min-w-0 font-label text-label-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-amber-500" aria-hidden="true">
                  auto_awesome
                </span>
                <span>Destaque nas salas</span>
              </div>
              <span
                className={`px-3 py-1 rounded-full font-label text-[11.5px] shrink-0 ${
                  rewards.roomHighlight && myLevel >= 4
                    ? 'bg-amber-500 text-white'
                    : 'bg-black/[0.07] dark:bg-white/[0.1] text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {myLevel < 4 ? 'Nív. 4' : rewards.roomHighlight ? 'Ativo' : 'Ativar'}
              </span>
            </button>
          </section>

          {/* 5. Como ganhar Kupido Points (Anti-spam) */}
          <section className="flex flex-col gap-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <h3 className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Como ganhar Kupido Points
            </h3>
            <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.08] rounded-2xl bg-light-surface-container-low dark:bg-white/[0.04] px-3.5">
              {KUPIDO_POINT_RULES.map((rule) => (
                <div key={rule.action} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-[18px] text-kupido-pink shrink-0" aria-hidden="true">
                      {rule.icon}
                    </span>
                    <span className="font-label text-[13px] text-light-on-surface dark:text-dark-on-surface truncate">
                      {rule.label}
                    </span>
                  </div>
                  <span className="font-mono text-[12.5px] font-bold text-kupido-pink tabular-nums shrink-0">
                    +{rule.points} pts
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {KUPIDO_LEVELS.map((lvl) => {
                const reached = rewards.points >= lvl.minPoints;
                return (
                  <div
                    key={lvl.level}
                    title={lvl.unlockSummary}
                    className={`rounded-xl p-2 text-center ${
                      reached
                        ? 'bg-kupido-pink/12 text-kupido-pink'
                        : 'bg-black/[0.04] dark:bg-white/[0.04] text-light-outline dark:text-dark-outline'
                    }`}
                  >
                    <div className="font-label text-[11px] font-bold">Nív. {lvl.level}</div>
                    <div className="font-mono text-[10.5px] tabular-nums">{lvl.minPoints}p</div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
