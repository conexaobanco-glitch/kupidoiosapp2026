import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ADMIN_AUDIENCE_LABELS,
  ADMIN_MESSAGE_TYPE_META,
  AdminBroadcastItem,
  AdminMessageType,
  formatBroadcastTimestamp,
} from '../../services/adminBroadcastService';
import { KupidoLogo } from '../KupidoLogo';

interface AdminBroadcastModalProps {
  broadcasts: AdminBroadcastItem[];
  initialBroadcastId?: string | null;
  onMarkRead: (broadcastId: string) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
}

type FilterOption = 'all' | 'unread' | AdminMessageType;

export function AdminBroadcastModal({
  broadcasts,
  initialBroadcastId,
  onMarkRead,
  onMarkAllRead,
  onClose,
}: AdminBroadcastModalProps) {
  const [filter, setFilter] = useState<FilterOption>('all');
  const highlightedRef = useRef<HTMLElement | null>(null);

  const unreadCount = useMemo(
    () => broadcasts.filter((b) => !b.isRead).length,
    [broadcasts]
  );

  // If opened directly onto a specific broadcast, scroll it into view & mark it read
  useEffect(() => {
    if (!initialBroadcastId) return;
    const target = broadcasts.find((b) => b.id === initialBroadcastId);
    if (target && !target.isRead) {
      onMarkRead(target.id);
    }
    const timer = window.setTimeout(() => {
      highlightedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [initialBroadcastId, broadcasts, onMarkRead]);

  const availableTypeFilters = useMemo(() => {
    const present = new Set<AdminMessageType>();
    broadcasts.forEach((b) => present.add(b.messageType));
    return (Object.keys(ADMIN_MESSAGE_TYPE_META) as AdminMessageType[]).filter((t) =>
      present.has(t)
    );
  }, [broadcasts]);

  const filteredBroadcasts = useMemo(() => {
    if (filter === 'all') return broadcasts;
    if (filter === 'unread') return broadcasts.filter((b) => !b.isRead);
    return broadcasts.filter((b) => b.messageType === filter);
  }, [broadcasts, filter]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mensagens da Equipa Kupido"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#18151D] text-light-on-surface dark:text-dark-on-surface rounded-t-[28px] sm:rounded-[28px] shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden border border-black/[0.04] dark:border-white/[0.08]">
        {/* Header */}
        <header className="px-5 sm:px-6 pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <KupidoLogo className="w-10 h-10 rounded-[12px] shadow-xs" />
              <span
                className="absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full bg-[#0284C7] text-white flex items-center justify-center ring-2 ring-white dark:ring-[#18151D]"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined material-symbols-filled text-[11px]">
                  verified
                </span>
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="font-headline text-[19px] font-bold text-light-on-surface dark:text-dark-on-surface truncate">
                Equipa Kupido
              </h2>
              {unreadCount > 0 && (
                <p className="font-body text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                  {unreadCount} {unreadCount === 1 ? 'mensagem por ler' : 'mensagens por ler'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="px-3 py-2 min-h-[38px] rounded-full bg-light-surface-container-low dark:bg-white/[0.08] text-kupido-pink font-label text-[11.5px] hover:bg-light-surface-container dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Marcar todas
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar mensagens da Equipa Kupido"
              className="w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-white/[0.08] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-white/[0.14] cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </header>

        {/* Interactive Filter Strip */}
        {broadcasts.length > 0 && (
          <div className="px-5 sm:px-6 py-2.5 border-b border-black/[0.05] dark:border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-[#FAFAFB] dark:bg-[#141118]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 min-h-[34px] rounded-full font-label text-[12px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === 'all'
                  ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                  : 'bg-white dark:bg-white/[0.06] text-light-on-surface-variant dark:text-dark-on-surface-variant ring-1 ring-black/[0.06] dark:ring-white/[0.08]'
              }`}
            >
              Todas ({broadcasts.length})
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`px-3 py-1.5 min-h-[34px] rounded-full font-label text-[12px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === 'unread'
                    ? 'bg-kupido-pink text-white'
                    : 'bg-white dark:bg-white/[0.06] text-kupido-pink ring-1 ring-kupido-pink/25'
                }`}
              >
                Por ler ({unreadCount})
              </button>
            )}
            {availableTypeFilters.map((typeKey) => {
              const meta = ADMIN_MESSAGE_TYPE_META[typeKey];
              const active = filter === typeKey;
              return (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => setFilter(typeKey)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-full font-label text-[12px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink'
                      : 'bg-white dark:bg-white/[0.06] text-light-on-surface-variant dark:text-dark-on-surface-variant ring-1 ring-black/[0.06] dark:ring-white/[0.08]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {meta.icon}
                  </span>
                  <span>{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-5 sm:p-6 flex flex-col gap-3.5 bg-[#F7F6F9] dark:bg-[#121016]">
          {filteredBroadcasts.length === 0 ? (
            <div className="my-auto py-12 text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white dark:bg-white/[0.07] text-light-outline dark:text-dark-outline flex items-center justify-center shadow-xs">
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                  mark_email_read
                </span>
              </div>
              <p className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface max-w-xs">
                {broadcasts.length === 0
                  ? 'Sem comunicados neste momento'
                  : 'Nenhuma mensagem neste filtro'}
              </p>
            </div>
          ) : (
            filteredBroadcasts.map((item) => {
              const meta = ADMIN_MESSAGE_TYPE_META[item.messageType];
              const isHighlighted = item.id === initialBroadcastId;
              const isDirect = item.audience === 'user';

              return (
                <article
                  key={item.id}
                  ref={isHighlighted ? highlightedRef : undefined}
                  className={`rounded-[22px] bg-white dark:bg-[#1C1922] p-4 sm:p-5 flex flex-col gap-3 transition-shadow ${
                    !item.isRead
                      ? 'ring-2 ring-kupido-pink/35 shadow-[0_6px_22px_-6px_rgba(225,29,72,0.16)]'
                      : 'ring-1 ring-black/[0.05] dark:ring-white/[0.08] shadow-xs'
                  }`}
                >
                  {/* Top Meta Line */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${meta.iconContainerClass}`}
                      >
                        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                          {meta.icon}
                        </span>
                      </div>
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md font-label text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          {isDirect && (
                            <span className="font-label text-[11px] text-kupido-pink font-semibold">
                              · Direta para ti
                            </span>
                          )}
                        </div>
                        <p className="font-body text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                          {formatBroadcastTimestamp(item.createdAt)}
                          <span aria-hidden="true"> · </span>
                          <span>{ADMIN_AUDIENCE_LABELS[item.audience]}</span>
                        </p>
                      </div>
                    </div>

                    {!item.isRead ? (
                      <span className="font-label text-[11px] font-bold text-kupido-pink whitespace-nowrap shrink-0">
                        Nova
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-label text-[11px] text-light-outline dark:text-dark-outline whitespace-nowrap shrink-0">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          done_all
                        </span>
                        <span>Lida</span>
                      </span>
                    )}
                  </div>

                  {/* Body */}
                  <div className="flex flex-col gap-1.5">
                    <h3 className="font-headline text-[16.5px] font-bold text-light-on-surface dark:text-dark-on-surface leading-snug text-balance">
                      {item.title}
                    </h3>
                    <p className="font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed whitespace-pre-wrap break-words">
                      {item.content}
                    </p>
                  </div>

                  {/* Footer */}
                  <div className="pt-2.5 border-t border-black/[0.05] dark:border-white/[0.07] flex items-center justify-between gap-3">
                    <span className="font-body text-[11.5px] text-light-outline dark:text-dark-outline truncate">
                      Enviado por {item.sentByUsername === 'admin' ? 'Administração Kupido' : item.sentByUsername}
                    </span>

                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-full bg-kupido-ink dark:bg-white text-white dark:text-kupido-ink font-label text-[11.5px] hover:opacity-90 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          check
                        </span>
                        <span>Marcar como lida</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
