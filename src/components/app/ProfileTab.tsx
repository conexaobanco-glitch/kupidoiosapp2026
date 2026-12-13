import { useState } from 'react';
import {
  UNLOCKABLE_FEATURES,
  getBadgeMeta,
  getFrameMeta,
  getLevelForPoints,
} from '../../data/roomsAndRewardsData';
import { UserRewardsState } from '../../services/roomsService';
import { RegistrationData, calculateAge } from '../../types/kupido';
import {
  ACCENT_COLOR_PRESETS,
  AccentColorId,
  AppSettings,
  PROFILE_BANNER_PRESETS,
  ProfileBannerId,
  ThemeMode,
} from '../../utils/appSettings';
import { ProfileAvatar } from './ProfileAvatar';

interface ProfileTabProps {
  user: RegistrationData;
  settings: AppSettings;
  matchesCount: number;
  likesCount: number;
  rewards?: UserRewardsState;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onEditProfile: () => void;
  onPreviewSelf: () => void;
  onOpenPreferences: () => void;
  onOpenSecurity: () => void;
  onOpenBlockedUsers: () => void;
  onOpenDeleteAccount: () => void;
  onOpenRewardsModal?: () => void;
  onOpenLikes?: () => void;
  unreadAdminCount?: number;
  onOpenAdminBroadcasts?: () => void;
  onToggleAllowChatImages?: () => void;
  onLogout: () => void;
}

const EDUCATION_LABELS: Record<string, string> = {
  secundario: 'Ensino Secundário / Médio',
  tecnico: 'Curso Técnico / Profissional',
  licenciatura: 'Licenciatura / Graduação',
  mestrado: 'Mestrado',
  doutoramento: 'Doutoramento',
};

const COUNTRY_LABELS: Record<string, string> = {
  MZ: 'Moçambique',
  AO: 'Angola',
  CV: 'Cabo Verde',
  PT: 'Portugal',
  BR: 'Brasil',
};

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: string }[] = [
  { id: 'light', label: 'Claro', icon: 'light_mode' },
  { id: 'dark', label: 'Escuro', icon: 'dark_mode' },
  { id: 'system', label: 'Auto', icon: 'contrast' },
];

function computeProfileCompletion(user: RegistrationData): number {
  const checks = [
    Boolean(user.fullName.trim()),
    Boolean(user.displayName.trim()),
    Boolean(user.city.trim()),
    Boolean(user.phone.trim()),
    Boolean(user.profilePhoto),
    Boolean(user.bio.trim()),
    Boolean(user.profession.trim()),
    Boolean(user.education.trim()),
    user.interests.length > 0,
    Boolean(user.lookingFor),
  ];
  const score = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  return Math.max(40, Math.min(100, score));
}

interface SettingToggleRowProps {
  icon: string;
  title: string;
  checked: boolean;
  onToggle: () => void;
}

function SettingToggleRow({
  icon,
  title,
  checked,
  onToggle,
}: SettingToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="w-full px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-4 text-left hover:bg-light-surface-container-low dark:hover:bg-white/[0.04] transition-colors duration-state-change cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
          aria-hidden="true"
        >
          {icon}
        </span>
        <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
          {title}
        </span>
      </div>

      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-state-change ${
          checked
            ? 'bg-kupido-pink'
            : 'bg-black/[0.14] dark:bg-white/[0.18]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform duration-state-change ${
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
          }`}
        />
      </span>
    </button>
  );
}

export function ProfileTab({
  user,
  settings,
  matchesCount,
  likesCount,
  rewards,
  onUpdateSettings,
  onEditProfile,
  onPreviewSelf,
  onOpenPreferences,
  onOpenSecurity,
  onOpenBlockedUsers,
  onOpenDeleteAccount,
  onOpenRewardsModal,
  onOpenLikes,
  unreadAdminCount = 0,
  onOpenAdminBroadcasts,
  onToggleAllowChatImages,
  onLogout,
}: ProfileTabProps) {
  const [showFullDetails, setShowFullDetails] = useState(false);
  const userAge = calculateAge(user.dob);
  const completionPct = computeProfileCompletion(user);
  const galleryPhotos = user.galleryPhotos.filter((p): p is string => Boolean(p));

  const points = rewards?.points ?? 0;
  const levelInfo = getLevelForPoints(points);
  const myLevel = levelInfo.current.level;
  const activeFrame = getFrameMeta(rewards?.equippedFrame);
  const activeBadge = getBadgeMeta(rewards?.equippedBadge);
  const activeTitle = rewards?.equippedTitle || 'Novo por aqui';
  const activeBanner =
    PROFILE_BANNER_PRESETS.find((b) => b.id === settings.profileBanner && myLevel >= b.minLevel) ||
    PROFILE_BANNER_PRESETS[0];
  const cardGlowActive = myLevel >= 5 && settings.cardGlowEnabled;
  const vipBadgeActive = myLevel >= 6 && settings.showVipStatus;
  const unlockedFeaturesCount = UNLOCKABLE_FEATURES.filter((f) => myLevel >= f.minLevel).length;

  const handleAccentSelect = (accentId: AccentColorId) => {
    const preset = ACCENT_COLOR_PRESETS.find((c) => c.id === accentId);
    if (preset?.minLevel && myLevel < preset.minLevel) {
      onOpenRewardsModal?.();
      return;
    }
    onUpdateSettings({ accentColor: accentId });
  };

  const handleBannerSelect = (bannerId: ProfileBannerId) => {
    const preset = PROFILE_BANNER_PRESETS.find((b) => b.id === bannerId);
    if (preset && myLevel < preset.minLevel) {
      onOpenRewardsModal?.();
      return;
    }
    onUpdateSettings({ profileBanner: bannerId });
  };

  return (
    <div className="max-w-md lg:max-w-5xl mx-auto w-full flex flex-col lg:grid lg:grid-cols-12 gap-5 lg:gap-7 lg:items-start">
      {/* Left Column: Identity, Photos & Bio */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        <section
          className={`surface-card rounded-[28px] overflow-hidden flex flex-col items-center text-center transition-shadow ${
            cardGlowActive
              ? 'ring-2 ring-kupido-pink/35 shadow-[0_14px_40px_-10px_rgba(225,29,72,0.24)]'
              : ''
          }`}
        >
          {activeBanner.id !== 'none' && (
            <div
              className={`w-full h-20 shrink-0 ${activeBanner.gradientClass}`}
              aria-hidden="true"
            />
          )}

          <div
            className={`w-full px-6 pb-6 flex flex-col items-center gap-4 ${
              activeBanner.id !== 'none' ? '-mt-11' : 'pt-6'
            }`}
          >
            <button
              type="button"
              onClick={onEditProfile}
              aria-label="Alterar foto de perfil"
              className="relative group cursor-pointer"
            >
              <div
                className={`p-[3px] rounded-full ${
                  activeFrame.id === 'none' ? 'bg-kupido-pink shadow-sm' : activeFrame.ringClass
                }`}
              >
                <ProfileAvatar
                  src={user.profilePhoto}
                  name={user.displayName || user.fullName || 'K'}
                  className="w-24 h-24 rounded-full border-[3px] border-white dark:border-[#18151D]"
                  textClassName="text-headline-lg"
                />
              </div>
              <span className="absolute bottom-0.5 right-0.5 w-8 h-8 rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink flex items-center justify-center shadow-md ring-2 ring-white dark:ring-[#18151D] group-hover:scale-105 transition-transform">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  edit
                </span>
              </span>
            </button>

            <div className="flex flex-col gap-1 items-center">
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <h1 className="font-headline text-[24px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {user.displayName || user.fullName || 'Membro'}
                  {settings.showAge ? `, ${userAge}` : ''}
                </h1>
                <span
                  className="material-symbols-outlined material-symbols-filled text-[20px] text-[#38BDF8]"
                  aria-hidden="true"
                >
                  verified
                </span>
                {vipBadgeActive && (
                  <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 text-white font-label text-[10.5px] font-bold tracking-wide shadow-xs">
                    VIP
                  </span>
                )}
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {user.profession || 'Membro Kupido'} · {user.city || 'Maputo'},{' '}
                {COUNTRY_LABELS[user.country] || user.country}
              </p>
              {onOpenRewardsModal && (
                <button
                  type="button"
                  onClick={onOpenRewardsModal}
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-[12px] hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
                >
                  <span aria-hidden="true">{activeBadge.emoji}</span>
                  <span>{activeTitle}</span>
                  <span className="text-kupido-pink font-mono font-bold tabular-nums">
                    · Nív. {myLevel} ({points} pts)
                  </span>
                </button>
              )}
            </div>

          {/* Unboxed Stat Strip */}
          <div className="w-full grid grid-cols-3 divide-x divide-black/[0.06] dark:divide-white/[0.08] py-2 border-y border-black/[0.06] dark:border-white/[0.08]">
            <div className="px-2 flex flex-col">
              <span className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {matchesCount}
              </span>
              <span className="font-body text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Matches
              </span>
            </div>
            <div className="px-2 flex flex-col">
              <span className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {likesCount}
              </span>
              <span className="font-body text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Curtidas
              </span>
            </div>
            <div className="px-2 flex flex-col">
              <span className="font-headline text-[18px] font-bold text-kupido-pink tabular-nums">
                {completionPct}%
              </span>
              <span className="font-body text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Perfil
              </span>
            </div>
          </div>

          {/* Profile Completion Bar */}
          <div className="w-full flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Força do perfil
              </span>
              <span className="font-mono font-semibold text-kupido-pink tabular-nums">
                {completionPct}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-light-surface-container dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-kupido-pink transition-all duration-step-transition"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>

          <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onEditProfile}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md shadow-sm hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                edit
              </span>
              <span>Editar perfil</span>
            </button>
            <button
              type="button"
              onClick={onPreviewSelf}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 min-h-[46px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                visibility
              </span>
              <span>Pré-visualizar</span>
            </button>
          </div>
          </div>
        </section>

        {/* Galeria de Fotos */}
        {galleryPhotos.length > 0 && (
          <section className="surface-card rounded-[24px] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Minhas fotos
              </h2>
              <button
                type="button"
                onClick={onEditProfile}
                className="font-label text-label-sm text-kupido-pink hover:underline cursor-pointer"
              >
                Gerir ({galleryPhotos.length}/5)
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {galleryPhotos.map((url, idx) => (
                <div
                  key={idx}
                  className="aspect-square rounded-2xl overflow-hidden bg-light-surface-container-low dark:bg-white/[0.06] ring-1 ring-black/[0.04] dark:ring-white/[0.08]"
                >
                  <img
                    src={url}
                    alt={`Foto ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Sobre mim & Detalhes pessoais (retractable for clean density) */}
        <section className="surface-card rounded-[24px] p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Sobre mim
            </h2>
            <button
              type="button"
              onClick={() => setShowFullDetails((v) => !v)}
              className="font-label text-label-sm text-kupido-pink hover:underline cursor-pointer"
            >
              {showFullDetails ? 'Ver menos' : 'Ver ficha completa'}
            </button>
          </div>

          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty leading-relaxed">
            {user.bio.trim() ||
              'Adicione uma breve apresentação em Editar perfil para destacar o seu perfil.'}
          </p>

          {user.interests.length > 0 && (
            <div className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface font-medium">
              {user.interests.join(' · ')}
            </div>
          )}

          {showFullDetails && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3.5 border-t border-black/[0.06] dark:border-white/[0.08] text-body-sm">
              <div>
                <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline block">
                  Nome completo
                </span>
                <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                  {user.fullName || '—'}
                </span>
              </div>
              <div>
                <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline block">
                  Género · Escolaridade
                </span>
                <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                  {user.gender} · {EDUCATION_LABELS[user.education] || 'Não informado'}
                </span>
              </div>
              <div>
                <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline block">
                  Procura & Interesse
                </span>
                <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                  {user.lookingFor} · {user.interestedIn} ({user.minAge}–{user.maxAge} anos,{' '}
                  {user.maxDistanceKm} km)
                </span>
              </div>
              <div>
                <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline block">
                  Personalidade e hábitos
                </span>
                <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                  {user.personality} · Filhos: {user.hasChildren} · Fuma: {user.smokes} · Álcool:{' '}
                  {user.drinks}
                </span>
              </div>
              <div>
                <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline block">
                  Idiomas
                </span>
                <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                  {user.languages.join(', ') || 'Português'}
                </span>
              </div>
              <div>
                <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline block">
                  Contacto
                </span>
                <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium break-all">
                  {user.phone || 'Sem telefone'} · {user.email}
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Complete Interactive Settings & Customization */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        {/* 1. Aparência e Personalização */}
        <section
          aria-label="Aparência e cores"
          className="surface-card rounded-[24px] p-5 flex flex-col gap-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Aparência e personalização
            </h2>
          </div>

          {/* Theme Mode Segmented Control */}
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Modo de exibição
            </span>
            <div
              role="radiogroup"
              aria-label="Modo de exibição"
              className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06]"
            >
              {THEME_OPTIONS.map((opt) => {
                const active = settings.themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onUpdateSettings({ themeMode: opt.id })}
                    className={`py-2.5 px-3 min-h-[42px] rounded-xl font-label text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#2A2633] text-light-on-surface dark:text-white shadow-xs'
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

          {/* Accent Color Swatches (12 cores: 6 base + 6 desbloqueáveis por nível) */}
          <div className="flex flex-col gap-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Cor de destaque
              </span>
              <span className="font-body text-body-sm text-kupido-pink font-medium">
                {ACCENT_COLOR_PRESETS.find((c) => c.id === settings.accentColor)?.label || 'Carmesim'}
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
              {ACCENT_COLOR_PRESETS.map((preset) => {
                const reqLvl = preset.minLevel || 1;
                const unlocked = myLevel >= reqLvl;
                const selected = settings.accentColor === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-disabled={!unlocked}
                    title={
                      unlocked
                        ? preset.label
                        : `${preset.label} (desbloqueia no Nível ${reqLvl})`
                    }
                    aria-label={`Cor ${preset.label}`}
                    aria-pressed={selected}
                    onClick={() => handleAccentSelect(preset.id)}
                    className={`h-11 rounded-2xl flex items-center justify-center gap-1 transition-transform cursor-pointer ${
                      !unlocked
                        ? 'opacity-45 hover:opacity-70'
                        : selected
                          ? 'ring-2 ring-offset-2 ring-kupido-ink dark:ring-white dark:ring-offset-[#18151D] scale-[1.03]'
                          : 'hover:scale-105 opacity-90 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected ? (
                      <span
                        className="material-symbols-outlined text-[19px] text-white"
                        aria-hidden="true"
                      >
                        check
                      </span>
                    ) : !unlocked ? (
                      <span className="inline-flex items-center gap-0.5 text-white font-label text-[10px] font-bold">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          lock
                        </span>
                        <span>N{reqLvl}</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Profile Card Banners (unlocked from Level 3) */}
          <div className="flex flex-col gap-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Capa do cartão de perfil
              </span>
              <span className="font-body text-body-sm text-kupido-pink font-medium">
                {activeBanner.label}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {PROFILE_BANNER_PRESETS.map((banner) => {
                const unlocked = myLevel >= banner.minLevel;
                const selected = activeBanner.id === banner.id;
                return (
                  <button
                    key={banner.id}
                    type="button"
                    aria-disabled={!unlocked}
                    title={
                      unlocked
                        ? banner.label
                        : `${banner.label} (desbloqueia no Nível ${banner.minLevel})`
                    }
                    onClick={() => handleBannerSelect(banner.id)}
                    className={`h-10 rounded-xl flex items-center justify-center transition-transform cursor-pointer ${
                      !unlocked
                        ? 'opacity-45 hover:opacity-70'
                        : selected
                          ? 'ring-2 ring-offset-2 ring-kupido-ink dark:ring-white dark:ring-offset-[#18151D] scale-[1.03]'
                          : 'hover:scale-105'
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
          </div>
        </section>

        {/* 1B. Funções Desbloqueáveis pelo Nível */}
        <section
          aria-label="Funções desbloqueáveis"
          className="surface-card rounded-[24px] divide-y divide-black/[0.05] dark:divide-white/[0.08] overflow-hidden"
        >
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Funções desbloqueáveis
            </h2>
            <span className="px-2.5 py-1 rounded-full bg-kupido-pink/12 text-kupido-pink font-label text-[11.5px] font-bold tabular-nums shrink-0">
              {unlockedFeaturesCount}/{UNLOCKABLE_FEATURES.length} ativas
            </span>
          </div>

          {UNLOCKABLE_FEATURES.map((feat) => {
            const unlocked = myLevel >= feat.minLevel;
            const isToggleable =
              feat.id === 'high_compat_filter' ||
              feat.id === 'card_glow' ||
              feat.id === 'vip_status_badge';
            const toggleChecked =
              feat.id === 'high_compat_filter'
                ? settings.highCompatOnly
                : feat.id === 'card_glow'
                  ? settings.cardGlowEnabled
                  : settings.showVipStatus;

            const handleToggleFeature = () => {
              if (!unlocked) {
                onOpenRewardsModal?.();
                return;
              }
              if (feat.id === 'high_compat_filter') {
                onUpdateSettings({ highCompatOnly: !settings.highCompatOnly });
              } else if (feat.id === 'card_glow') {
                onUpdateSettings({ cardGlowEnabled: !settings.cardGlowEnabled });
              } else if (feat.id === 'vip_status_badge') {
                onUpdateSettings({ showVipStatus: !settings.showVipStatus });
              } else if (feat.id === 'room_highlight') {
                onOpenRewardsModal?.();
              }
            };

            return (
              <div
                key={feat.id}
                className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                  unlocked ? '' : 'opacity-75'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      unlocked
                        ? 'bg-kupido-pink/12 text-kupido-pink'
                        : 'bg-black/[0.05] dark:bg-white/[0.06] text-light-outline dark:text-dark-outline'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                      {feat.icon}
                    </span>
                  </div>
                  <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      {feat.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {feat.areaLabel}
                    </span>
                  </div>
                </div>

                {!unlocked ? (
                  <button
                    type="button"
                    onClick={() => onOpenRewardsModal?.()}
                    className="px-2.5 py-1.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[11px] inline-flex items-center gap-1 shrink-0 hover:bg-black/[0.1] dark:hover:bg-white/[0.12] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      lock
                    </span>
                    <span>Nív. {feat.minLevel}</span>
                  </button>
                ) : isToggleable ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={toggleChecked}
                    aria-label={feat.title}
                    onClick={handleToggleFeature}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      toggleChecked ? 'bg-kupido-pink' : 'bg-black/[0.14] dark:bg-white/[0.18]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                        toggleChecked ? 'translate-x-[22px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                ) : feat.id === 'room_highlight' ? (
                  <button
                    type="button"
                    onClick={() => onOpenRewardsModal?.()}
                    className={`px-2.5 py-1 rounded-full font-label text-[11px] shrink-0 cursor-pointer ${
                      rewards?.roomHighlight
                        ? 'bg-amber-500 text-white'
                        : 'bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {rewards?.roomHighlight ? 'Ativo' : 'Configurar'}
                  </button>
                ) : feat.id === 'see_admirers' && onOpenLikes ? (
                  <button
                    type="button"
                    onClick={onOpenLikes}
                    className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-label text-[11px] font-semibold shrink-0 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    Ver Likes
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-label text-[11px] font-semibold shrink-0">
                    Liberada
                  </span>
                )}
              </div>
            );
          })}
        </section>

        {/* 2. Privacidade, Visibilidade e Notificações */}
        <section
          aria-label="Privacidade e notificações"
          className="surface-card rounded-[24px] divide-y divide-black/[0.05] dark:divide-white/[0.08] overflow-hidden"
        >
          <div className="px-5 py-3.5">
            <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Privacidade e experiência
            </h2>
          </div>

          <SettingToggleRow
            icon="wifi_tethering"
            title="Priorizar pessoas online"
            checked={settings.preferOnline}
            onToggle={() => onUpdateSettings({ preferOnline: !settings.preferOnline })}
          />

          <SettingToggleRow
            icon="visibility_off"
            title="Pausar descoberta"
            checked={settings.discoveryPaused}
            onToggle={() => onUpdateSettings({ discoveryPaused: !settings.discoveryPaused })}
          />

          <SettingToggleRow
            icon="location_on"
            title="Mostrar distância aproximada"
            checked={settings.showDistance}
            onToggle={() => onUpdateSettings({ showDistance: !settings.showDistance })}
          />

          <SettingToggleRow
            icon="cake"
            title="Mostrar minha idade"
            checked={settings.showAge}
            onToggle={() => onUpdateSettings({ showAge: !settings.showAge })}
          />

          <SettingToggleRow
            icon="volume_up"
            title="Sons de mensagens"
            checked={settings.soundEnabled}
            onToggle={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
          />

          <SettingToggleRow
            icon="notifications_active"
            title="Avisos flutuantes no topo"
            checked={settings.messageToastsEnabled}
            onToggle={() =>
              onUpdateSettings({ messageToastsEnabled: !settings.messageToastsEnabled })
            }
          />

          {onToggleAllowChatImages && (
            <SettingToggleRow
              icon="add_photo_alternate"
              title="Receber fotos nas mensagens"
              checked={Boolean(user.allowChatImages)}
              onToggle={onToggleAllowChatImages}
            />
          )}
        </section>

        {/* 3. Definições da Conta & Segurança */}
        <section
          aria-label="Definições da conta"
          className="surface-card rounded-[24px] divide-y divide-black/[0.05] dark:divide-white/[0.08] overflow-hidden"
        >
          <div className="px-5 py-3.5">
            <h2 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Conta e segurança
            </h2>
          </div>

          {onOpenAdminBroadcasts && (
            <button
              type="button"
              onClick={onOpenAdminBroadcasts}
              className="w-full px-5 py-4 min-h-[58px] flex items-center justify-between gap-3 hover:bg-light-surface-container-low dark:hover:bg-white/[0.04] transition-colors duration-state-change cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="material-symbols-outlined text-[20px] text-[#0284C7]" aria-hidden="true">
                  support_agent
                </span>
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                  Mensagens da Equipa Kupido
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {unreadAdminCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-kupido-pink text-white font-label text-[11px] font-bold tabular-nums">
                    {unreadAdminCount} {unreadAdminCount === 1 ? 'nova' : 'novas'}
                  </span>
                )}
                <span className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline" aria-hidden="true">
                  chevron_right
                </span>
              </div>
            </button>
          )}

          {onOpenRewardsModal && (
            <button
              type="button"
              onClick={onOpenRewardsModal}
              className="w-full px-5 py-4 min-h-[58px] flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-white/[0.04] transition-colors duration-state-change cursor-pointer text-left"
            >
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[20px] text-kupido-pink" aria-hidden="true">
                  workspace_premium
                </span>
                <div>
                  <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Kupido Points e recompensas
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Nível {myLevel} ({levelInfo.current.name}) · {points} pts
                  </div>
                </div>
              </div>
              <span className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline" aria-hidden="true">
                chevron_right
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPreferences}
            className="w-full px-5 py-4 min-h-[58px] flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-white/[0.04] transition-colors duration-state-change cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-light-on-surface dark:text-dark-on-surface" aria-hidden="true">
                tune
              </span>
              <div>
                <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Preferências de descoberta
                </div>
                <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {user.interestedIn} · {user.minAge}–{user.maxAge} anos · {user.maxDistanceKm} km
                </div>
              </div>
            </div>
            <span className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenBlockedUsers}
            className="w-full px-5 py-4 min-h-[54px] flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-white/[0.04] transition-colors duration-state-change cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-light-on-surface dark:text-dark-on-surface" aria-hidden="true">
                person_off
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Utilizadores bloqueados
              </span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSecurity}
            className="w-full px-5 py-4 min-h-[54px] flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-white/[0.04] transition-colors duration-state-change cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-light-on-surface dark:text-dark-on-surface" aria-hidden="true">
                lock_reset
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Palavra-passe e segurança
              </span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="w-full px-5 py-4 min-h-[56px] flex items-center justify-between hover:bg-light-surface-container-low dark:hover:bg-white/[0.04] transition-colors duration-state-change cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-light-on-surface dark:text-dark-on-surface" aria-hidden="true">
                logout
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Terminar sessão
              </span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenDeleteAccount}
            className="w-full px-5 py-4 min-h-[54px] flex items-center justify-between hover:bg-light-error-container/50 dark:hover:bg-dark-error-container/25 transition-colors duration-state-change cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-[20px] text-light-error dark:text-dark-error" aria-hidden="true">
                delete_forever
              </span>
              <span className="font-label text-label-md text-light-error dark:text-dark-error">
                Apagar conta permanentemente
              </span>
            </div>
            <span className="material-symbols-outlined text-[20px] text-light-error/70 dark:text-dark-error/70" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </section>
      </div>
    </div>
  );
}
