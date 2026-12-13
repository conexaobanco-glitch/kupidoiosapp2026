import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  BlockedProfileSummary,
  changePasswordDirectly,
  deleteMyAccount,
  fetchBlockedProfilesList,
  getChatMessagePreviewText,
  unblockRemoteUser,
} from '../../services/kupidoService';
import {
  ChatMessage,
  DiscoverProfile,
  InterestedInOption,
  LookingForOption,
  RegistrationData,
} from '../../types/kupido';
import {
  ADMIN_MESSAGE_TYPE_META,
  AdminBroadcastItem,
  formatBroadcastTimestamp,
} from '../../services/adminBroadcastService';
import { KupidoLogo } from '../KupidoLogo';
import { DiscoveryMode } from './DiscoverTab';
import { ProfileAvatar } from './ProfileAvatar';

const LOOKING_FOR_OPTIONS: LookingForOption[] = [
  'Namoro sério',
  'Relacionamento casual',
  'Amizade',
  'Conhecer pessoas novas',
  'Casamento',
];

const INTERESTED_IN_OPTIONS: InterestedInOption[] = ['Homens', 'Mulheres', 'Ambos'];

interface PreferencesModalProps {
  user: RegistrationData;
  discoveryMode?: DiscoveryMode;
  onChangeMode?: (mode: DiscoveryMode) => void;
  applyStrictFilters: boolean;
  onToggleStrictFilters: (val: boolean) => void;
  preferOnline?: boolean;
  onTogglePreferOnline?: (val: boolean) => void;
  onSave: (next: RegistrationData) => Promise<void>;
  onClose: () => void;
}

export function PreferencesModal({
  user,
  discoveryMode = 'for_you',
  onChangeMode,
  applyStrictFilters,
  onToggleStrictFilters,
  preferOnline = false,
  onTogglePreferOnline,
  onSave,
  onClose,
}: PreferencesModalProps) {
  const [interestedIn, setInterestedIn] = useState<InterestedInOption>(user.interestedIn);
  const [lookingFor, setLookingFor] = useState<LookingForOption>(user.lookingFor);
  const [minAge, setMinAge] = useState(user.minAge);
  const [maxAge, setMaxAge] = useState(user.maxAge);
  const [maxDistanceKm, setMaxDistanceKm] = useState(user.maxDistanceKm);
  const [modeState, setModeState] = useState<DiscoveryMode>(discoveryMode);
  const [strict, setStrict] = useState(applyStrictFilters);
  const [preferOnlineState, setPreferOnlineState] = useState(preferOnline);
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorText(null);
    try {
      onChangeMode?.(modeState);
      onToggleStrictFilters(strict);
      onTogglePreferOnline?.(preferOnlineState);
      await onSave({
        ...user,
        interestedIn,
        lookingFor,
        minAge,
        maxAge,
        maxDistanceKm,
      });
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível guardar as preferências.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preferências de descoberta"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl p-6 flex flex-col gap-5 max-h-[90vh] overflow-y-auto no-scrollbar border border-black/[0.04] dark:border-white/[0.08]"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Preferências de descoberta
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar preferências"
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {onChangeMode && (
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Ordenação dos perfis
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'for_you', label: 'Para si' },
                  { id: 'nearby', label: 'Perto' },
                  { id: 'trending', label: 'Em alta' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModeState(opt.id)}
                  className={`py-2.5 px-3 min-h-[42px] rounded-xl font-label text-label-md transition-all cursor-pointer ${
                    modeState === opt.id
                      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                      : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.12]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            Quem deseja conhecer?
          </span>
          <div className="grid grid-cols-3 gap-2">
            {INTERESTED_IN_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setInterestedIn(opt)}
                className={`py-2.5 px-3 min-h-[42px] rounded-xl font-label text-label-md transition-all cursor-pointer ${
                  interestedIn === opt
                    ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                    : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.12]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            O que procura?
          </span>
          <div className="flex flex-wrap gap-2">
            {LOOKING_FOR_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setLookingFor(opt)}
                className={`px-3.5 py-2 min-h-[38px] rounded-full font-label text-label-sm transition-all cursor-pointer ${
                  lookingFor === opt
                    ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink shadow-xs'
                    : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.12]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Idade mínima
            </span>
            <input
              type="number"
              min={18}
              max={99}
              value={minAge}
              onChange={(e) => {
                const v = Math.max(18, Math.min(99, Number(e.target.value) || 18));
                setMinAge(v);
                setMaxAge((curr) => Math.max(v, curr));
              }}
              className="rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface px-3.5 py-2.5 font-mono text-mono-md tabular-nums focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Idade máxima
            </span>
            <input
              type="number"
              min={18}
              max={99}
              value={maxAge}
              onChange={(e) => {
                const v = Math.max(18, Math.min(99, Number(e.target.value) || 18));
                setMaxAge(v);
                setMinAge((curr) => Math.min(curr, v));
              }}
              className="rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface px-3.5 py-2.5 font-mono text-mono-md tabular-nums focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Distância máxima
            </span>
            <span className="font-mono text-mono-md text-kupido-pink tabular-nums">
              {maxDistanceKm} km
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={150}
            value={maxDistanceKm}
            onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
            className="w-full accent-kupido-pink cursor-pointer"
          />
        </div>

        <div className="flex flex-col border-t border-black/[0.06] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {onTogglePreferOnline && (
            <label className="flex items-center justify-between gap-3 py-3 cursor-pointer">
              <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                Dar preferência a pessoas online agora
              </span>
              <input
                type="checkbox"
                checked={preferOnlineState}
                onChange={(e) => setPreferOnlineState(e.target.checked)}
                className="w-5 h-5 accent-emerald-500 cursor-pointer shrink-0"
              />
            </label>
          )}

          <label className="flex items-center justify-between gap-3 py-3 cursor-pointer">
            <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
              Filtrar também por faixa etária e distância máxima
            </span>
            <input
              type="checkbox"
              checked={strict}
              onChange={(e) => setStrict(e.target.checked)}
              className="w-5 h-5 accent-kupido-pink cursor-pointer shrink-0"
            />
          </label>
        </div>

        {errorText && (
          <p
            role="alert"
            className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3.5 py-2.5 font-body text-body-sm"
          >
            {errorText}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3.5 min-h-[48px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70"
        >
          {saving ? 'A guardar...' : 'Aplicar preferências'}
        </button>
      </form>
    </div>
  );
}

interface SecurityModalProps {
  user: RegistrationData;
  onOpenDeleteAccount?: () => void;
  onPasswordChanged?: () => void;
  onClose: () => void;
}

export function SecurityModal({
  user,
  onOpenDeleteAccount,
  onPasswordChanged,
  onClose,
}: SecurityModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!currentPassword) {
      setErrorMessage('Introduza a sua palavra-passe atual.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage('A nova palavra-passe deve ter no mínimo 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('A confirmação da nova palavra-passe não coincide.');
      return;
    }

    setSavingPassword(true);
    try {
      await changePasswordDirectly(user.email, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage('Palavra-passe atualizada com sucesso!');
      if (onPasswordChanged) onPasswordChanged();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Não foi possível atualizar a palavra-passe.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Palavra-passe e segurança"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl p-6 flex flex-col gap-5 max-h-[92dvh] overflow-y-auto no-scrollbar border border-black/[0.04] dark:border-white/[0.08]">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Palavra-passe e segurança
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar segurança"
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-white/[0.14] shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex flex-col gap-2.5 rounded-2xl bg-light-surface-container-low dark:bg-white/[0.05] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
              E-mail associado
            </span>
            <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface font-medium truncate">
              {user.email || 'Não definido'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
              Telefone
            </span>
            <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface font-medium">
              {user.phone || 'Moçambique (+258)'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
              Estado
            </span>
            <span className="font-label text-label-sm text-light-tertiary dark:text-dark-tertiary">
              Conta autenticada
            </span>
          </div>
        </div>

        <form onSubmit={(e) => void handleChangePassword(e)} className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Trocar palavra-passe
            </h3>
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="font-label text-label-sm text-kupido-pink hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {showPasswords ? 'visibility_off' : 'visibility'}
              </span>
              <span>{showPasswords ? 'Ocultar' : 'Mostrar'}</span>
            </button>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Palavra-passe atual
            </span>
            <input
              type={showPasswords ? 'text' : 'password'}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Introduza a palavra-passe atual"
              className="rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface px-3.5 py-2.5 font-body text-body-md focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Nova palavra-passe (mín. 6 caracteres)
            </span>
            <input
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nova palavra-passe"
              className="rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface px-3.5 py-2.5 font-body text-body-md focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Confirmar nova palavra-passe
            </span>
            <input
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repita a nova palavra-passe"
              className="rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface px-3.5 py-2.5 font-body text-body-md focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
            />
          </label>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3.5 py-2.5 font-body text-body-sm"
            >
              {errorMessage}
            </p>
          )}

          {successMessage && (
            <p
              role="status"
              className="rounded-xl bg-light-tertiary-container dark:bg-dark-tertiary-container/30 text-light-on-tertiary-container dark:text-dark-tertiary px-3.5 py-2.5 font-body text-body-sm font-medium"
            >
              {successMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={savingPassword}
            className="w-full py-3.5 min-h-[48px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
          >
            {savingPassword ? 'A atualizar palavra-passe...' : 'Guardar nova palavra-passe'}
          </button>
        </form>

        {onOpenDeleteAccount && (
          <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Deseja encerrar a conta?
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDeleteAccount();
              }}
              className="font-label text-label-sm text-light-error dark:text-dark-error hover:underline cursor-pointer whitespace-nowrap"
            >
              Apagar conta
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface NotificationsModalProps {
  likesCount: number;
  canSeeAdmirers?: boolean;
  matches: DiscoverProfile[];
  chats: Record<string, ChatMessage[]>;
  unreadByMatchId: Record<string, number>;
  adminBroadcasts?: AdminBroadcastItem[];
  onGoToLikes: () => void;
  onOpenSecretAdmirers?: () => void;
  onOpenAdminBroadcast?: (broadcastId?: string) => void;
  onGoToMessages: (matchId?: string) => void;
  onClose: () => void;
}

export function NotificationsModal({
  likesCount,
  canSeeAdmirers = false,
  matches,
  chats,
  unreadByMatchId,
  adminBroadcasts = [],
  onGoToLikes,
  onOpenSecretAdmirers,
  onOpenAdminBroadcast,
  onGoToMessages,
  onClose,
}: NotificationsModalProps) {
  const unreadMatches = matches.filter((m) => (unreadByMatchId[m.id] || 0) > 0);
  const highlightedBroadcasts = [
    ...adminBroadcasts.filter((b) => !b.isRead),
    ...adminBroadcasts.filter((b) => b.isRead),
  ].slice(0, 3);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Notificações"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl p-6 flex flex-col gap-4 max-h-[85vh] overflow-y-auto no-scrollbar border border-black/[0.04] dark:border-white/[0.08]">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-[20px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Notificações
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar notificações"
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.08]">
          {highlightedBroadcasts.map((broadcast) => {
            const meta = ADMIN_MESSAGE_TYPE_META[broadcast.messageType];
            return (
              <button
                key={`admin-${broadcast.id}`}
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminBroadcast?.(broadcast.id);
                }}
                className="py-3 flex items-center gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-white/[0.05] rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${meta.iconContainerClass}`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {meta.icon}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-label text-[11px] font-bold text-kupido-pink uppercase tracking-wide shrink-0">
                      {meta.shortLabel}
                    </span>
                    <span className="text-[11px] text-light-outline dark:text-dark-outline truncate tabular-nums">
                      · {formatBroadcastTimestamp(broadcast.createdAt)}
                    </span>
                  </div>
                  <div className="font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {broadcast.title}
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {broadcast.content}
                  </div>
                </div>
                {!broadcast.isRead ? (
                  <span className="px-2 py-0.5 rounded-full bg-kupido-pink text-white font-label text-[10.5px] font-semibold shrink-0">
                    Nova
                  </span>
                ) : (
                  <span className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline shrink-0" aria-hidden="true">
                    chevron_right
                  </span>
                )}
              </button>
            );
          })}

          {likesCount > 0 && onOpenSecretAdmirers && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSecretAdmirers();
              }}
              className="py-3 flex items-center gap-3 text-left hover:bg-rose-50/70 dark:hover:bg-rose-950/25 rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#E11D48] to-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-xs">
                <span className="material-symbols-outlined material-symbols-filled text-[20px]" aria-hidden="true">
                  mystery
                </span>
              </div>
              <div className="flex-1 min-w-0 font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                Alguém no Kupido está interessado em ti!
              </div>
              <span className="px-2.5 py-1 rounded-full bg-kupido-pink text-white font-label text-[11px] font-semibold shrink-0">
                Adivinhar
              </span>
            </button>
          )}

          {unreadMatches.map((m) => {
            const count = unreadByMatchId[m.id] || 0;
            const thread = chats[m.id] || [];
            const lastMsg = thread[thread.length - 1];
            return (
              <button
                key={`unread-${m.id}`}
                type="button"
                onClick={() => {
                  onClose();
                  onGoToMessages(m.id);
                }}
                className="py-3 flex items-center gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-white/[0.05] rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
              >
                <ProfileAvatar src={m.photoUrl} name={m.name} className="w-10 h-10 rounded-full" />
                <div className="flex-1 min-w-0">
                  <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {m.name.split(' ')[0]} enviou uma mensagem
                  </div>
                  <div className="font-body text-body-sm text-kupido-pink truncate">
                    {getChatMessagePreviewText(lastMsg) || 'Toque para responder agora'}
                  </div>
                </div>
                <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-kupido-pink text-white font-label text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToLikes();
            }}
            className="py-3 flex items-center gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-white/[0.05] rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-light-surface-variant dark:bg-white/[0.08] text-kupido-pink flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined material-symbols-filled text-[20px]" aria-hidden="true">
                favorite
              </span>
            </div>
            <div className="flex-1 font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              {likesCount} {likesCount === 1 ? 'pessoa curtiu' : 'pessoas curtiram'} o seu perfil
            </div>
          </button>

          {matches
            .filter((m) => (unreadByMatchId[m.id] || 0) === 0)
            .slice(0, 2)
            .map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onClose();
                  onGoToMessages(m.id);
                }}
                className="py-3 flex items-center gap-3 text-left hover:bg-light-surface-container-low dark:hover:bg-white/[0.05] rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
              >
                <ProfileAvatar src={m.photoUrl} name={m.name} className="w-10 h-10 rounded-full" />
                <div className="flex-1 min-w-0 font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                  Match com {m.name.split(' ')[0]}
                </div>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

const DETAIL_EDUCATION_LABELS: Record<string, string> = {
  secundario: 'Ensino Secundário / Médio',
  tecnico: 'Curso Técnico / Profissional',
  licenciatura: 'Licenciatura / Graduação',
  mestrado: 'Mestrado',
  doutoramento: 'Doutoramento',
};

const DETAIL_COUNTRY_LABELS: Record<string, string> = {
  MZ: 'Moçambique',
  AO: 'Angola',
  CV: 'Cabo Verde',
  PT: 'Portugal',
  BR: 'Brasil',
};

interface ProfilePreviewModalProps {
  profile: DiscoverProfile;
  compatibility: number;
  isMatched?: boolean;
  isSelfPreview?: boolean;
  onLike: (profile: DiscoverProfile) => void;
  onSuperLike?: (profile: DiscoverProfile) => void;
  onPass?: (profile: DiscoverProfile) => void;
  onSendMessage?: (profile: DiscoverProfile) => void;
  onUnmatch?: (profile: DiscoverProfile) => void;
  onInspectCompatibility?: (profile: DiscoverProfile) => void;
  onClose: () => void;
}

export function ProfilePreviewModal({
  profile,
  compatibility,
  isMatched = false,
  isSelfPreview = false,
  onLike,
  onSuperLike,
  onPass,
  onSendMessage,
  onUnmatch,
  onInspectCompatibility,
  onClose,
}: ProfilePreviewModalProps) {
  const [photoIdx, setPhotoIdx] = useState(0);

  useEffect(() => {
    setPhotoIdx(0);
  }, [profile.id]);

  const photos =
    profile.photos.length > 0
      ? profile.photos
      : profile.photoUrl
        ? [profile.photoUrl]
        : [];
  const safeIdx = photos.length > 0 ? Math.min(photoIdx, photos.length - 1) : 0;
  const activePhoto = photos[safeIdx] || null;
  const hasMultiplePhotos = photos.length > 1;

  const countryLabel = profile.country
    ? DETAIL_COUNTRY_LABELS[profile.country] || profile.country
    : 'Moçambique';
  const educationLabel = profile.education
    ? DETAIL_EDUCATION_LABELS[profile.education] || profile.education
    : 'Não informado';
  const genderLabel = profile.rawGender || profile.gender;
  const firstName = profile.name.split(' ')[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Perfil completo de ${profile.name}`}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] overflow-hidden shadow-2xl max-h-[92dvh] flex flex-col border border-black/[0.04] dark:border-white/[0.08]">
        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar">
          {/* Hero Photo & Carousel */}
          <div className="p-2.5 pb-0">
            <div className="relative aspect-[4/3] sm:aspect-[16/11] rounded-[20px] overflow-hidden ring-1 ring-black/[0.05] dark:ring-white/[0.08] bg-light-surface-container-low dark:bg-[#231F2B] select-none">
            {activePhoto ? (
              <img
                src={activePhoto}
                alt={`Foto ${safeIdx + 1} de ${profile.name}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#FFE4EA] via-[#F4F3F6] to-[#EDE9FE] dark:from-[#3B1826] dark:via-[#1F1C26] dark:to-[#29203B] flex items-center justify-center">
                <span className="font-display text-display-lg text-kupido-pink">
                  {profile.name.charAt(0)}
                </span>
              </div>
            )}

            {hasMultiplePhotos && (
              <>
                <div className="absolute top-3 left-3.5 right-14 flex gap-1.5 z-20">
                  {photos.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Ver foto ${idx + 1} de ${photos.length}`}
                      onClick={() => setPhotoIdx(idx)}
                      className={`flex-1 h-[3px] rounded-full transition-opacity cursor-pointer ${
                        idx === safeIdx ? 'bg-white' : 'bg-white/40'
                      }`}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPhotoIdx((p) => (p - 1 + photos.length) % photos.length)}
                  aria-label="Foto anterior"
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/40 text-white backdrop-blur-md flex items-center justify-center hover:bg-black/60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((p) => (p + 1) % photos.length)}
                  aria-label="Próxima foto"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/40 text-white backdrop-blur-md flex items-center justify-center hover:bg-black/60 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </>
            )}

            <div className="absolute top-6 left-3.5 right-14 flex items-center gap-1.5 flex-wrap z-20 pointer-events-none">
              {hasMultiplePhotos && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-md text-white font-label text-[11px] tabular-nums">
                  {safeIdx + 1} / {photos.length}
                </span>
              )}
              {!isSelfPreview && profile.isOnline && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/90 backdrop-blur-md text-white font-label text-[11px] font-semibold shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
                  <span>Online agora</span>
                </span>
              )}
              {!isSelfPreview && (
                onInspectCompatibility ? (
                  <button
                    type="button"
                    onClick={() => onInspectCompatibility(profile)}
                    aria-label={`Ver detalhes de ${compatibility}% de afinidade`}
                    title="Ver afinidade detalhada"
                    className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#18151D]/95 backdrop-blur-md text-kupido-ink dark:text-white font-label text-[11px] font-semibold tabular-nums shadow-xs hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-kupido-pink" aria-hidden="true" />
                    <span>{compatibility}% afinidade</span>
                    <span className="material-symbols-outlined text-[13px] opacity-75" aria-hidden="true">
                      info
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 dark:bg-[#18151D]/90 backdrop-blur-md text-kupido-ink dark:text-white font-label text-[11px] font-semibold tabular-nums shadow-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-kupido-pink" aria-hidden="true" />
                    {compatibility}% afinidade
                  </span>
                )
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar perfil completo"
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/45 text-white backdrop-blur-md flex items-center justify-center hover:bg-black/65 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                close
              </span>
            </button>

            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent pt-14 pb-4 px-5">
              <div className="flex items-center gap-1.5">
                <h2 className="font-headline text-[24px] font-bold text-white tabular-nums">
                  {profile.name}
                  {profile.age > 0 ? `, ${profile.age}` : ''}
                </h2>
                <span
                  className="material-symbols-outlined material-symbols-filled text-[18px] text-[#38BDF8]"
                  aria-label="Perfil verificado"
                >
                  verified
                </span>
              </div>
              <p className="font-body text-[13px] text-white/85 flex items-center gap-1.5 flex-wrap">
                <span>{profile.profession}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {profile.city}, {countryLabel}
                </span>
                {!isSelfPreview && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">a {profile.distanceKm} km</span>
                  </>
                )}
              </p>
            </div>
          </div>
          </div>

          {/* Photo Thumbnail Grid */}
          {hasMultiplePhotos && (
            <div className="px-5 pt-3.5 grid grid-cols-6 gap-2">
              {photos.slice(0, 6).map((src, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPhotoIdx(idx)}
                  aria-label={`Selecionar foto ${idx + 1}`}
                  className={`aspect-square w-full rounded-xl overflow-hidden transition-all cursor-pointer ${
                    idx === safeIdx
                      ? 'ring-2 ring-kupido-pink ring-offset-1 dark:ring-offset-[#18151D] opacity-100'
                      : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={src}
                    alt={`Miniatura ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Clean Unboxed Editorial Details */}
          <div className="p-5 flex flex-col gap-5">
            <section className="flex flex-col gap-1.5">
              <h3 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Sobre mim
              </h3>
              <p className="font-body text-[14.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty leading-relaxed">
                {profile.bio || 'Sem biografia adicionada.'}
              </p>
            </section>

            <section className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-3">
              <h3 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Informações pessoais e carreira
              </h3>
              <div className="grid grid-cols-2 gap-3.5 text-body-sm">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Localização
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.city}, {countryLabel}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Género
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {genderLabel}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Profissão
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.profession || 'Não informado'}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Escolaridade
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {educationLabel}
                  </span>
                </div>
                <div className="col-span-2 flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Idiomas que fala
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.languages.length > 0 ? profile.languages.join(', ') : 'Português'}
                  </span>
                </div>
              </div>
            </section>

            <section className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-3">
              <h3 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Objetivos e preferências
              </h3>
              <div className="grid grid-cols-2 gap-3.5 text-body-sm">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    O que procura
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.lookingFor}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Interesse em
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.interestedIn || 'Todos'}
                  </span>
                </div>
                {(profile.minAge || profile.maxAge) && (
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                      Faixa etária
                    </span>
                    <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium tabular-nums">
                      {profile.minAge ?? 18} – {profile.maxAge ?? 45} anos
                    </span>
                  </div>
                )}
                {profile.maxDistanceKm && (
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                      Alcance máximo
                    </span>
                    <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium tabular-nums">
                      Até {profile.maxDistanceKm} km
                    </span>
                  </div>
                )}
              </div>
            </section>

            <section className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-3">
              <h3 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Personalidade e estilo de vida
              </h3>
              <div className="grid grid-cols-2 gap-3.5 text-body-sm">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Personalidade
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.personality}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Tem filhos
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.hasChildren || 'Não informado'}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Fuma
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.smokes || 'Não informado'}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-[11.5px] text-light-outline dark:text-dark-outline">
                    Consome álcool
                  </span>
                  <span className="font-body text-light-on-surface dark:text-dark-on-surface font-medium">
                    {profile.drinks || 'Não informado'}
                  </span>
                </div>
              </div>
            </section>

            {profile.interests.length > 0 && (
              <section className="pt-4 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-1.5">
                <h3 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface">
                  Interesses
                </h3>
                <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface font-medium">
                  {profile.interests.join(' · ')}
                </p>
              </section>
            )}
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="border-t border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#18151D] px-5 py-3.5 shrink-0">
          {isSelfPreview ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 min-h-[48px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md hover:opacity-90 cursor-pointer"
            >
              Fechar pré-visualização
            </button>
          ) : isMatched ? (
            <div className="flex items-center justify-center gap-3">
              {onUnmatch && (
                <button
                  type="button"
                  onClick={() => onUnmatch(profile)}
                  className="py-2.5 px-4 min-h-[46px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-light-error-container hover:text-light-on-error-container transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    heart_broken
                  </span>
                  <span>Desfazer match</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (onSendMessage) {
                    onSendMessage(profile);
                  } else {
                    onClose();
                  }
                }}
                className="flex-1 py-2.5 min-h-[46px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-label-md inline-flex items-center justify-center gap-1.5 shadow-sm hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  chat_bubble
                </span>
                <span>Conversar com {firstName}</span>
              </button>
            </div>
          ) : onPass && onSuperLike ? (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPass(profile);
                }}
                aria-label="Passar perfil"
                className="flex-1 py-2.5 min-h-[46px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
                <span>Passar</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSuperLike(profile);
                }}
                aria-label="Super Like"
                className="w-12 h-11 rounded-full bg-[#F5F3FF] dark:bg-[#2E1A47] text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center hover:bg-[#EDE9FE] shrink-0 cursor-pointer"
              >
                <span
                  className="material-symbols-outlined material-symbols-filled text-[20px]"
                  aria-hidden="true"
                >
                  star
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLike(profile);
                }}
                className="flex-1 py-2.5 min-h-[46px] rounded-full bg-kupido-pink text-white font-label text-label-md inline-flex items-center justify-center gap-1.5 shadow-sm hover:brightness-95 cursor-pointer"
              >
                <span
                  className="material-symbols-outlined material-symbols-filled text-[18px]"
                  aria-hidden="true"
                >
                  favorite
                </span>
                <span>Gostar</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLike(profile);
              }}
              className="w-full py-3 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md inline-flex items-center justify-center gap-2 hover:brightness-95 cursor-pointer"
            >
              <span
                className="material-symbols-outlined material-symbols-filled text-[20px]"
                aria-hidden="true"
              >
                favorite
              </span>
              <span>Gostar de {firstName}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface MatchModalProps {
  user: RegistrationData;
  profile: DiscoverProfile;
  compatibility: number;
  onSendMessage: () => void;
  onKeepDiscovering: () => void;
}

const MATCH_PARTICLES = [
  { left: '12%', top: '62%', delay: '0.1s', icon: 'favorite', color: 'text-kupido-pink', size: 'text-[18px]' },
  { left: '84%', top: '58%', delay: '0.35s', icon: 'favorite', color: 'text-[#FB7185]', size: 'text-[16px]' },
  { left: '22%', top: '40%', delay: '0.6s', icon: 'auto_awesome', color: 'text-[#FDA4AF]', size: 'text-[18px]' },
  { left: '76%', top: '34%', delay: '0.2s', icon: 'auto_awesome', color: 'text-[#FECDD3]', size: 'text-[20px]' },
  { left: '48%', top: '26%', delay: '0.8s', icon: 'favorite', color: 'text-[#FB7185]', size: 'text-[14px]' },
  { left: '18%', top: '76%', delay: '1.1s', icon: 'auto_awesome', color: 'text-white/80', size: 'text-[14px]' },
  { left: '80%', top: '74%', delay: '0.95s', icon: 'favorite', color: 'text-kupido-pink', size: 'text-[15px]' },
  { left: '34%', top: '66%', delay: '1.4s', icon: 'auto_awesome', color: 'text-[#FDA4AF]', size: 'text-[16px]' },
  { left: '66%', top: '64%', delay: '1.6s', icon: 'favorite', color: 'text-[#FECDD3]', size: 'text-[15px]' },
] as const;

export function MatchModal({
  user,
  profile,
  compatibility,
  onSendMessage,
  onKeepDiscovering,
}: MatchModalProps) {
  const userName = (user.displayName || user.fullName || 'Você').trim().split(' ')[0];
  const partnerFirstName = profile.name.trim().split(' ')[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Novo match"
      className="fixed inset-0 z-50 bg-[#100E13]/92 backdrop-blur-xl flex items-center justify-center p-4 overflow-hidden animate-match-backdrop"
    >
      {/* Ambient Crimson Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[360px] h-[360px] rounded-full bg-gradient-to-tr from-kupido-pink/35 via-[#FB7185]/20 to-transparent blur-3xl animate-match-glow"
      />

      {/* Floating Celebration Hearts */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {MATCH_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            style={{ left: p.left, top: p.top, animationDelay: p.delay }}
            className={`material-symbols-outlined material-symbols-filled absolute ${p.color} ${p.size} animate-match-particle`}
          >
            {p.icon}
          </span>
        ))}
      </div>

      {/* Main Match Celebration Stage */}
      <div className="relative z-10 max-w-sm w-full flex flex-col items-center text-center gap-6 px-2">
        {/* Clean Brand Header */}
        <div className="inline-flex items-center gap-2 text-white/85 animate-match-fade-up-1">
          <KupidoLogo className="w-5 h-5 rounded-[6px]" />
          <span className="font-label text-[12px] tracking-wide tabular-nums">
            Kupido Match · {compatibility}% afinidade
          </span>
        </div>

        {/* Colliding Dual Portrait Cards + Pulsing Center Heart */}
        <div className="relative flex items-center justify-center py-2">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute w-24 h-24 rounded-full border-2 border-kupido-pink/80 animate-match-ring"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute w-24 h-24 rounded-full border-2 border-[#FB7185]/60 animate-match-ring-delayed"
          />

          <div className="relative w-28 h-36 sm:w-32 sm:h-40 rounded-[22px] overflow-hidden border-[3px] border-white shadow-2xl bg-dark-surface-container -mr-3 animate-match-card-left">
            <ProfileAvatar
              src={user.profilePhoto}
              name={userName}
              className="w-full h-full rounded-none"
              textClassName="text-headline-lg"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent pt-6 pb-2 px-2.5 text-left">
              <span className="font-label text-label-sm text-white truncate block">
                {userName}
              </span>
            </div>
          </div>

          <div className="relative w-28 h-36 sm:w-32 sm:h-40 rounded-[22px] overflow-hidden border-[3px] border-white shadow-2xl bg-dark-surface-container -ml-3 animate-match-card-right">
            <ProfileAvatar
              src={profile.photoUrl}
              name={profile.name}
              className="w-full h-full rounded-none"
              textClassName="text-headline-lg"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent pt-6 pb-2 px-2.5 text-right">
              <span className="font-label text-label-sm text-white truncate block">
                {partnerFirstName}
              </span>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="absolute z-20 w-14 h-14 rounded-full bg-kupido-pink border-4 border-[#100E13] shadow-xl flex items-center justify-center animate-match-heart"
          >
            <span className="material-symbols-outlined material-symbols-filled text-[26px] text-white">
              favorite
            </span>
          </div>
        </div>

        {/* Celebration Headline */}
        <div className="flex flex-col gap-1.5 animate-match-fade-up-1">
          <h2 className="font-display text-display-lg-mobile sm:text-headline-lg text-white">
            É um Match!
          </h2>
          <p className="font-body text-body-md text-white/80 text-pretty max-w-xs mx-auto">
            Você e <span className="font-semibold text-white">{partnerFirstName}</span> gostaram um
            do outro. Que tal quebrar o gelo agora?
          </p>
        </div>

        {/* Actions */}
        <div className="w-full flex flex-col gap-2.5 pt-1 animate-match-fade-up-2">
          <button
            type="button"
            onClick={onSendMessage}
            className="w-full py-3.5 min-h-[48px] rounded-full bg-kupido-pink text-white font-label text-label-md shadow-lg inline-flex items-center justify-center gap-2 hover:bg-[#BE123C] active:scale-[0.98] transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined material-symbols-filled text-[20px]" aria-hidden="true">
              chat_bubble
            </span>
            <span>Enviar mensagem para {partnerFirstName}</span>
          </button>
          <button
            type="button"
            onClick={onKeepDiscovering}
            className="w-full py-3 min-h-[44px] rounded-full bg-white/10 text-white font-label text-label-md hover:bg-white/20 active:scale-[0.98] transition-all cursor-pointer"
          >
            Continuar a descobrir
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConfirmActionModalProps {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  icon?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionModal({
  title,
  description,
  confirmLabel,
  destructive = false,
  icon = 'warning',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-sm bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl p-6 flex flex-col gap-5 border border-black/[0.04] dark:border-white/[0.08]">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              destructive
                ? 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                : 'bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-ink dark:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              {icon}
            </span>
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <h2 className="font-headline text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface leading-snug">
              {title}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="flex-1 py-3 px-4 min-h-[46px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors cursor-pointer disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`flex-1 py-3 px-4 min-h-[46px] rounded-full font-label text-label-md transition-all cursor-pointer disabled:opacity-60 ${
              destructive
                ? 'bg-kupido-pink text-white hover:brightness-95'
                : 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink hover:opacity-90'
            }`}
          >
            {busy ? 'A processar...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

const REPORT_REASONS = [
  'Perfil falso ou spam',
  'Mensagens ofensivas ou assédio',
  'Comportamento inadequado',
  'Fotos impróprias',
  'Outro motivo',
] as const;

interface ReportUserModalProps {
  profile: DiscoverProfile;
  onSubmit: (reason: string, details: string, alsoBlock: boolean) => Promise<void>;
  onClose: () => void;
}

export function ReportUserModal({ profile, onSubmit, onClose }: ReportUserModalProps) {
  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const firstName = profile.name.split(' ')[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorText(null);
    try {
      await onSubmit(reason, details, alsoBlock);
      onClose();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível enviar a denúncia.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Denunciar ${firstName}`}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl p-6 flex flex-col gap-4 max-h-[90dvh] overflow-y-auto no-scrollbar border border-black/[0.04] dark:border-white/[0.08]"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-[19px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Denunciar {firstName}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar denúncia"
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-white/[0.14] shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            Motivo
          </span>
          <div className="flex flex-col gap-1.5">
            {REPORT_REASONS.map((item) => {
              const active = reason === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setReason(item)}
                  className={`w-full px-3.5 py-2.5 min-h-[44px] rounded-xl text-left font-body text-body-md flex items-center justify-between transition-colors cursor-pointer ${
                    active
                      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-medium'
                      : 'bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-white/[0.12]'
                  }`}
                >
                  <span>{item}</span>
                  {active && (
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      check
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            Detalhes adicionais (opcional)
          </span>
          <textarea
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Descreva brevemente o que aconteceu..."
            className="w-full resize-none rounded-2xl bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface px-3.5 py-2.5 font-body text-body-md placeholder:text-light-outline dark:placeholder:text-dark-outline focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
          />
        </label>

        <label className="flex items-center justify-between gap-3 py-2 border-t border-black/[0.06] dark:border-white/[0.08] cursor-pointer">
          <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
            Bloquear {firstName} e remover conversa
          </span>
          <input
            type="checkbox"
            checked={alsoBlock}
            onChange={(e) => setAlsoBlock(e.target.checked)}
            className="w-5 h-5 accent-kupido-pink cursor-pointer"
          />
        </label>

        {errorText && (
          <p
            role="alert"
            className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3.5 py-2.5 font-body text-body-sm"
          >
            {errorText}
          </p>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="flex-1 py-3 min-h-[46px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 py-3 min-h-[46px] rounded-full bg-kupido-pink text-white font-label text-label-md hover:brightness-95 cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'A enviar...' : 'Enviar denúncia'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface BlockedUsersModalProps {
  userId: string;
  onUnblocked: (unblockedUserId: string) => void;
  onClose: () => void;
}

export function BlockedUsersModal({ userId, onUnblocked, onClose }: BlockedUsersModalProps) {
  const [items, setItems] = useState<BlockedProfileSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setErrorText(null);
    try {
      const list = await fetchBlockedProfilesList(userId);
      setItems(list);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível carregar os utilizadores bloqueados.'
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleUnblock = async (target: BlockedProfileSummary) => {
    setUnblockingId(target.id);
    setErrorText(null);
    try {
      await unblockRemoteUser(userId, target.id);
      setItems((prev) => prev.filter((item) => item.id !== target.id));
      onUnblocked(target.id);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível desbloquear este utilizador.'
      );
    } finally {
      setUnblockingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Utilizadores bloqueados"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl p-6 flex flex-col gap-4 max-h-[85dvh] overflow-y-auto no-scrollbar border border-black/[0.04] dark:border-white/[0.08]">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-[19px] font-bold text-light-on-surface dark:text-dark-on-surface">
            Utilizadores bloqueados
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar lista de bloqueados"
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-white/[0.14] shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {errorText && (
          <p
            role="alert"
            className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3.5 py-2.5 font-body text-body-sm"
          >
            {errorText}
          </p>
        )}

        {loading ? (
          <div className="py-10 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            A carregar lista...
          </div>
        ) : items.length === 0 ? (
          <div className="py-10 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[28px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              verified_user
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Não tem nenhum utilizador bloqueado neste momento.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.08]">
            {items.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ProfileAvatar
                    src={item.photoUrl}
                    name={item.name}
                    className="w-11 h-11 rounded-full shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {item.name}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {item.city}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={unblockingId === item.id}
                  onClick={() => void handleUnblock(item)}
                  className="px-3.5 py-2 min-h-[40px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {unblockingId === item.id ? 'A remover...' : 'Desbloquear'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface DeleteAccountModalProps {
  userId: string;
  email: string;
  onDeleted: () => void;
  onClose: () => void;
}

export function DeleteAccountModal({
  userId,
  email,
  onDeleted,
  onClose,
}: DeleteAccountModalProps) {
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleDelete = async (e: FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    if (!confirmed) {
      setErrorText('Confirme que compreende que esta ação é permanente.');
      return;
    }
    if (email.trim() && !password) {
      setErrorText('Introduza a sua palavra-passe atual para confirmar.');
      return;
    }

    setDeleting(true);
    try {
      await deleteMyAccount(userId, email, password);
      onDeleted();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Não foi possível apagar a conta neste momento.'
      );
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Apagar conta permanentemente"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleDelete(e)}
        className="w-full max-w-md bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl p-6 flex flex-col gap-4 border border-black/[0.04] dark:border-white/[0.08]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                delete_forever
              </span>
            </div>
            <div>
              <h2 className="font-headline text-[19px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Apagar conta permanentemente
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                O seu perfil, fotos, likes, matches e mensagens serão eliminados para sempre.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            aria-label="Fechar"
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {email.trim() && (
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Confirme com a sua palavra-passe atual
            </span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua palavra-passe"
              className="rounded-xl bg-light-surface-container-low dark:bg-white/[0.07] text-light-on-surface dark:text-dark-on-surface px-3.5 py-2.5 font-body text-body-md focus:bg-white dark:focus:bg-[#231F2B] focus:ring-2 focus:ring-kupido-pink/25 focus:outline-none"
            />
          </label>
        )}

        <label className="flex items-start gap-3 py-2 border-t border-black/[0.06] dark:border-white/[0.08] cursor-pointer">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 w-5 h-5 accent-kupido-pink cursor-pointer shrink-0"
          />
          <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            Compreendo que os meus dados, conversas e matches serão apagados de forma irreversível.
          </span>
        </label>

        {errorText && (
          <p
            role="alert"
            className="rounded-xl bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3.5 py-2.5 font-body text-body-sm"
          >
            {errorText}
          </p>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="flex-1 py-3 min-h-[46px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer"
          >
            Manter conta
          </button>
          <button
            type="submit"
            disabled={deleting}
            className="flex-1 py-3 min-h-[46px] rounded-full bg-light-error text-white font-label text-label-md hover:brightness-95 cursor-pointer disabled:opacity-60"
          >
            {deleting ? 'A apagar conta...' : 'Apagar conta'}
          </button>
        </div>
      </form>
    </div>
  );
}
